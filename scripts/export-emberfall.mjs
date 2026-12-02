import { cp, lstat, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'examples', 'emberfall');
const entries = ['main.js', 'adventure.js'];
const runtimeFiles = ['index.html', 'adventure.html', 'adventure.css', 'project.npt', 'scenes', 'scripts', 'assets'];

async function exportSample(argument) {
    const absolute = path.resolve(argument);
    const destination = path.join(await realpath(path.dirname(absolute)), path.basename(absolute));
    const relative = path.relative(await realpath(source), destination);
    if (!relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) {
        throw new Error('Export to a new folder outside the Emberfall source');
    }

    const { outputFiles } = await build({
        absWorkingDir: source,
        entryPoints: entries.map(entry => './' + entry),
        outdir: destination,
        bundle: true,
        keepNames: true,
        format: 'esm',
        platform: 'browser',
        target: 'es2022',
        write: false
    });
    if (outputFiles.length !== entries.length ||
        !entries.every(entry => outputFiles.some(file => path.relative(destination, file.path) === entry))) {
        throw new Error('The export must produce both browser entry bundles');
    }

    // Reserving the exact folder first means an existing export is never replaced.
    await mkdir(destination);
    try {
        for (const file of runtimeFiles) {
            await cp(path.join(source, file), path.join(destination, file), {
                recursive: true,
                filter: async from => {
                    if ((await lstat(from)).isSymbolicLink()) throw new Error('Symbolic links are not supported in sample exports');
                    return !path.basename(from).startsWith('.');
                }
            });
        }
        await cp(path.join(root, 'LICENSE'), path.join(destination, 'LICENSE'));
        for (const file of outputFiles) await writeFile(file.path, file.contents, { flag: 'wx' });
        return destination;
    } catch (error) {
        await rm(destination, { recursive: true, force: true });
        throw error;
    }
}

try {
    if (process.argv.length !== 3) throw new Error('Usage: npm run export:emberfall -- <new-output-folder>');
    console.log('Exported Emberfall to ' + await exportSample(process.argv[2]));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
