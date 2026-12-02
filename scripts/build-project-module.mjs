import { lstat, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

function projectPath(value, extension) {
    if (typeof value !== 'string' || value.trim() !== value || !value.endsWith(extension)
        || /[:\\?#%\0]/.test(value) || value.split('/').some(part => !part || part === '.' || part === '..')) {
        throw new Error(`Expected a project-relative ${extension} path`);
    }
    return value;
}

function assertInside(root, filename) {
    const relative = path.relative(root, filename);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error('Module inputs and output must stay inside the project folder');
    }
}

async function compile(rootArgument, sourceArgument, outputArgument) {
    const root = await realpath(rootArgument);
    const inputPath = path.resolve(root, projectPath(sourceArgument, '.ts'));
    const requestedOutput = path.resolve(root, projectPath(outputArgument, '.js'));
    const folder = await realpath(path.dirname(requestedOutput));
    const output = path.join(folder, path.basename(requestedOutput));
    assertInside(root, await realpath(inputPath));
    assertInside(root, output);
    const existing = await lstat(output).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return null;
    });
    if (existing && !existing.isFile()) throw new Error('Module output must be a regular file');

    const result = await build({
        absWorkingDir: root,
        entryPoints: [inputPath],
        outfile: output,
        platform: 'browser',
        format: 'esm',
        target: 'es2022',
        bundle: true,
        write: false,
        metafile: true,
        logLevel: 'silent',
        tsconfigRaw: {},
        plugins: [{
            name: 'project-local-module',
            setup(context) {
                context.onResolve({ filter: /.*/ }, args => {
                    if (args.kind !== 'entry-point' && !/^\.\.?\//.test(args.path)) {
                        return { errors: [{ text: 'Only relative project imports are supported' }] };
                    }
                });
                context.onLoad({ filter: /.*/, namespace: 'file' }, async args => {
                    const input = await realpath(args.path);
                    assertInside(root, input);
                    if (path.relative(output, input) === '') {
                        return { errors: [{ text: 'The generated module cannot also be a build input' }] };
                    }
                });
            }
        }]
    });

    if (result.outputFiles.length !== 1 || result.outputFiles[0].path !== output) {
        throw new Error('A project module build must produce exactly one JavaScript file');
    }
    const [moduleMetadata] = Object.values(result.metafile.outputs);
    if (!moduleMetadata?.exports.includes('create')) {
        throw new Error(`${sourceArgument} must export create(context)`);
    }
    const staging = await mkdtemp(path.join(folder, '.neptune-module-'));
    try {
        const temporary = path.join(staging, 'module.js');
        await writeFile(temporary, result.outputFiles[0].contents);
        await rename(temporary, output);
    } finally {
        await rm(staging, { recursive: true, force: true });
    }
}

const args = process.argv.slice(2);
if (args.length !== 3) {
    console.error('Usage: npm run build:project-module -- <project-folder> <entry.ts> <output.js>');
    process.exitCode = 1;
} else {
    try {
        await compile(...args);
        console.log(`Built ${args[2]}`);
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
