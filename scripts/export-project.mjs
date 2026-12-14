import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { buildProjectLauncher } from './project-export-launcher.mjs';
import { Storage } from '../src/core/storage.js';
import { runtimeLayout, preflightBrowserExport, MAX_EXPORT_MAP_BYTES } from './project-export-preflight.mjs';

function within(root, target) {
    const rel = path.relative(root, target);
    return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

async function collectFiles(root, folder, pattern, collected) {
    const location = path.join(root, folder);
    const stats = await lstat(location).catch(error => {
        if (error.code === 'ENOENT') return null;
        throw error;
    });
    if (!stats) return;
    if (!stats.isDirectory()) throw new Error(`Export requires a real directory at ${folder}`);
    for (const entry of await readdir(location, { withFileTypes: true })) {
        const name = entry.name;
        if (name.startsWith('.') || name.toLowerCase() === 'node_modules') continue;
        const relative = `${folder}/${name}`;
        if (entry.isSymbolicLink()) throw new Error(`Cannot export symbolic link: ${relative}`);
        if (entry.isDirectory()) await collectFiles(root, relative, pattern, collected);
        if (entry.isFile() && pattern.test(name)) collected.add(relative);
    }
}

async function exportProject(manifestArgument, destinationArgument) {
    const manifestPath = path.resolve(manifestArgument);
    if (!/\.npt$/i.test(manifestPath) || !(await lstat(manifestPath)).isFile()) {
        throw new Error('Export requires a saved .npt file');
    }
    const source = await realpath(path.dirname(manifestPath));
    const absolute = path.resolve(destinationArgument);
    const outputParent = await realpath(path.dirname(absolute));
    const destination = path.join(outputParent, path.basename(absolute));
    if (within(source, destination)) throw new Error('Export to a new directory outside the source project');

    const manifestBytes = await readFile(path.join(source, path.basename(manifestPath)));
    let project;
    try {
        project = Storage.DeserializeProject(JSON.parse(manifestBytes.toString('utf8')));
    } catch (error) {
        throw new Error(`Invalid project manifest ${path.basename(manifestPath)}: ${error.message}`, { cause: error });
    }
    const { mainScene } = project;
    const collected = new Set();
    for (const [folder, suffixes] of Object.entries(runtimeLayout)) {
        await collectFiles(source, folder, suffixes, collected);
    }
    await preflightBrowserExport(mainScene, collected,
        async relative => JSON.parse(await readFile(path.join(source, relative), 'utf8')),
        async relative => {
            const chunks = [];
            const stream = createReadStream(path.join(source, relative), { end: MAX_EXPORT_MAP_BYTES });
            for await (const chunk of stream) chunks.push(chunk);
            const bytes = Buffer.concat(chunks);
            if (bytes.length > MAX_EXPORT_MAP_BYTES) throw new Error('saved map exceeds the 8 MiB preflight limit');
            return bytes.toString('utf8');
        });

    const launcher = await buildProjectLauncher();
    await mkdir(destination);
    try {
        for (const relative of collected) {
            const target = path.join(destination, relative);
            await mkdir(path.dirname(target), { recursive: true });
            await copyFile(path.join(source, relative), target);
        }
        await writeFile(path.join(destination, 'project.npt'), manifestBytes, { flag: 'wx' });
        for (const [name, contents] of Object.entries(launcher)) {
            await writeFile(path.join(destination, name), contents, { flag: 'wx' });
        }
        return destination;
    } catch (error) {
        await rm(destination, { recursive: true, force: true });
        throw error;
    }
}

try {
    if (process.argv.length !== 4) {
        throw new Error('Usage: npm run export:project -- <saved-project.npt> <new-output-folder>');
    }
    console.log('Exported Neptune project to ' + await exportProject(process.argv[2], process.argv[3]));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
