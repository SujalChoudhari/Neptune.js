import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Storage } from '../src/core/storage.js';

const engineRoot = fileURLToPath(new URL('../', import.meta.url));
const runtimeLayout = {
    scenes: /\.(scene|scn|map|json)$/i,
    maps: /\.(map|json)$/i,
    assets: /\.(png|jpe?g|webp|svg|wav|mp3|ogg|json)$/i,
    scripts: /\.js$/,
    data: /\.json$/i
};

const launchPage = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Neptune Game</title>
<style>
  body { background:#16202b; color:#f3f6fa; font:1rem system-ui,sans-serif; }
  #launch-status { position:absolute; top:62%; width:100%; margin:0; text-align:center; }
</style>
<body>
  <div id="neptune-gamepage">
    <button id="neptune-play" type="button">Play Game</button>
    <p id="launch-status" role="status"></p>
  </div>
  <script type="module" src="./game.js"></script>
</body>
</html>
`;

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
    const { mainScene } = Storage.DeserializeProject(JSON.parse(manifestBytes.toString('utf8')));
    if (typeof mainScene !== 'string' || /[:\\\\?#%\x00-\x1f]/.test(mainScene) ||
        !/^scenes\/.+\.(scene|scn)$/i.test(mainScene) || mainScene.split('/').some(part => !part || part.startsWith('.'))) {
        throw new Error('Set mainScene to a project-relative .scene or .scn file under scenes/');
    }
    const collected = new Set();
    for (const [folder, suffixes] of Object.entries(runtimeLayout)) {
        await collectFiles(source, folder, suffixes, collected);
    }
    if (!collected.has(mainScene)) throw new Error(`Main scene not found: ${mainScene} (check spelling and case)`);

    const result = await build({
        absWorkingDir: engineRoot,
        entryPoints: ['scripts/project-browser-entry.js'],
        outfile: path.join(destination, 'game.js'),
        bundle: true,
        keepNames: true,
        format: 'esm',
        platform: 'browser',
        target: 'es2022',
        write: false
    });
    await mkdir(destination);
    try {
        for (const relative of collected) {
            const target = path.join(destination, relative);
            await mkdir(path.dirname(target), { recursive: true });
            await copyFile(path.join(source, relative), target);
        }
        await copyFile(path.join(engineRoot, 'LICENSE'), path.join(destination, 'LICENSE'));
        await writeFile(path.join(destination, 'project.npt'), manifestBytes, { flag: 'wx' });
        await writeFile(path.join(destination, 'index.html'), launchPage, { flag: 'wx' });
        await writeFile(path.join(destination, 'game.js'), result.outputFiles[0].contents, { flag: 'wx' });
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
