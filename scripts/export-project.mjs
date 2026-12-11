import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildProjectLauncher } from './project-export-launcher.mjs';
import { Storage } from '../src/core/storage.js';
import { SceneLoader } from '../src/core/sceneLoader.js';
import { inspectDestinationMarkers, walkSceneObjects } from '../src/core/sceneObjectData.js';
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

const MAX_REACHABLE_SCENES = 256;

function isScenePath(value) {
    return typeof value === 'string' && value === value.trim() && !/[:\\?#%\x00-\x1f]/.test(value) &&
        /^scenes\/.+\.(scene|scn)$/i.test(value) && value.split('/').every(part => part && !part.startsWith('.'));
}

function validateModule(component, collected, location) {
    const module = component.props?.module;
    if (module === undefined || module === '') return;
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

async function preflightScenes(source, mainScene, collected) {
    const entries = new Map();
    const identities = new Map();
    const pending = [];
    const label = scene => scene === mainScene ? 'Main Scene' : 'linked scene';

    async function readScene(scenePath, linkFrom = null) {
        if (entries.has(scenePath)) return entries.get(scenePath);
        if (entries.size >= MAX_REACHABLE_SCENES) {
            throw new Error(`${linkFrom}: more than ${MAX_REACHABLE_SCENES} scenes are reachable from Main Scene; cannot preflight ${scenePath}`);
        }
        let scene;
        try {
            scene = SceneLoader.validate(JSON.parse(await readFile(path.join(source, scenePath), 'utf8')));
        } catch (error) {
            throw new Error(`${linkFrom ? linkFrom + ' → ' : ''}Invalid ${label(scenePath)} ${scenePath}: ${error.message}`, { cause: error });
        }
        const stableId = (typeof scene.id === 'string' && Boolean(scene.id.trim())) || Number.isFinite(scene.id);
        if (stableId) {
            const previous = identities.get(scene.id);
            if (previous !== undefined) {
                throw new Error(`${scenePath}: duplicate scene ID "${scene.id}" also used by ${previous}. Save distinct scene IDs before export.`);
            }
            identities.set(scene.id, scenePath);
        }
        const entry = { scene, scenePath, stableId, markers: null };
        entries.set(scenePath, entry);
        pending.push(entry);
        return entry;
    }

    await readScene(mainScene);
    for (let i = 0; i < pending.length; i++) {
        const { scene, scenePath, stableId } = pending[i];
        for (const { entity, active, components } of walkSceneObjects(scene)) {
            const location = `${scenePath}: entity "${entity.name || entity.id || 'Entity'}"`;
            for (const component of components) {
                if (component?.type === 'ProjectBehaviour') validateModule(component, collected, location);
                if (!active || component?.type !== 'SceneTransition') continue;
                const { targetScene = '', spawnPoint = '' } = component.props ?? {};
                if (targetScene === '') continue; // An unconfigured door is not an edge.
                if (!isScenePath(targetScene)) {
                    throw new Error(`${location}: use an exact-case project-relative .scene or .scn link under scenes/`);
                }
                if (targetScene === scenePath) {
                    throw new Error(`${location}: a scene link cannot target its own scene ${targetScene}`);
                }
                if (!collected.has(targetScene)) {
                    throw new Error(`${location}: linked scene ${targetScene} is not included in the export. Check spelling and case.`);
                }
                if (!stableId) {
                    throw new Error(`${location}: save a stable scene ID before linking to ${targetScene}`);
                }
                const target = await readScene(targetScene, location);
                if (!target.stableId) {
                    throw new Error(`${location}: linked scene ${targetScene} needs a saved scene ID`);
                }
                if (spawnPoint === '') continue; // Runtime keeps the actor's existing position.
                if (typeof spawnPoint !== 'string') {
                    throw new Error(`${location}: the entry marker ID in ${targetScene} must be text or blank`);
                }
                target.markers ??= new Map(inspectDestinationMarkers(target.scene).map(marker => [marker.id, marker]));
                const marker = target.markers.get(spawnPoint);
                const reference = `${location}: entry marker "${spawnPoint}" in ${targetScene}`;
                if (!marker) throw new Error(`${reference} is missing`);
                if (marker.names.length + marker.withoutTransform > 1) throw new Error(`${reference} is ambiguous`);
                if (marker.withoutTransform) throw new Error(`${reference} has no Transform`);
                if (!marker.names.length) throw new Error(`${reference} is inactive`);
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
    if (!isScenePath(mainScene)) {
        throw new Error('Set mainScene to a project-relative .scene or .scn file under scenes/');
    }
    const collected = new Set();
    for (const [folder, suffixes] of Object.entries(runtimeLayout)) {
        await collectFiles(source, folder, suffixes, collected);
    }
    if (!collected.has(mainScene)) throw new Error(`Main scene not found: ${mainScene} (check spelling and case)`);

    await preflightScenes(source, mainScene, collected);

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
