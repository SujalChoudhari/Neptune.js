import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildProjectLauncher } from './project-export-launcher.mjs';
import { Storage } from '../src/core/storage.js';
import { SceneLoader } from '../src/core/sceneLoader.js';
import { validateProjectModulePath } from '../src/scripts/projectBehaviour.js';

const runtimeLayout = {
    scenes: /\.(scene|scn|map|json)$/i,
    maps: /\.(map|json)$/i,
    assets: /\.(png|jpe?g|webp|svg|wav|mp3|ogg|json)$/i,
    scripts: /\.js$/,
    data: /\.json$/i
};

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

function validateStartupModules(entities, collected, scenePath) {
    if (!Array.isArray(entities)) return;
    for (const entity of entities) {
        const components = Array.isArray(entity?.components) ? entity.components : [];
        for (const component of components) {
            if (component?.type !== 'ProjectBehaviour') continue;
            const module = component.props?.module;
            if (module === undefined || module === '') continue;
            const location = `${scenePath}: entity "${entity.name || 'Entity'}"`;
            let target;
            try {
                target = validateProjectModulePath(module);
            } catch (error) {
                throw new Error(`${location}: ${error.message}. Point it to compiled JavaScript under scripts/.`, { cause: error });
            }
            if (!collected.has(target)) {
                throw new Error(`${location}: ProjectBehaviour module ${target} is not included in the export. Compile it under scripts/ and check spelling and case.`);
            }
        }
        validateStartupModules(entity?.children, collected, scenePath);
    }
}

async function validateMainScene(source, mainScene, collected) {
    let scene;
    try {
        scene = SceneLoader.validate(JSON.parse(await readFile(path.join(source, mainScene), 'utf8')));
    } catch (error) {
        throw new Error(`Invalid Main Scene ${mainScene}: ${error.message}`, { cause: error });
    }
    validateStartupModules(scene.entities, collected, mainScene);
    if (Array.isArray(scene.layers)) {
        for (const layer of scene.layers) {
            if (['object_layer', 'main', 'parallax'].includes(layer?.type)) {
                validateStartupModules(layer.entities, collected, mainScene);
            }
        }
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
    if (typeof mainScene !== 'string' || /[:\\\\?#%\x00-\x1f]/.test(mainScene) ||
        !/^scenes\/.+\.(scene|scn)$/i.test(mainScene) || mainScene.split('/').some(part => !part || part.startsWith('.'))) {
        throw new Error('Set mainScene to a project-relative .scene or .scn file under scenes/');
    }
    const collected = new Set();
    for (const [folder, suffixes] of Object.entries(runtimeLayout)) {
        await collectFiles(source, folder, suffixes, collected);
    }
    if (!collected.has(mainScene)) throw new Error(`Main scene not found: ${mainScene} (check spelling and case)`);

    await validateMainScene(source, mainScene, collected);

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
