import { getResourceReferenceTarget, getSerializedSpriteReference } from '../src/core/scene.js';
import { SceneLoader } from '../src/core/sceneLoader.js';
import { inspectDestinationMarkers, walkSceneObjects } from '../src/core/sceneObjectData.js';
import { validateProjectModulePath } from '../src/scripts/projectBehaviour.js';

export const runtimeLayout = Object.freeze({
    scenes: /\.(scene|scn|map|json)$/i,
    maps: /\.(map|json)$/i,
    assets: /\.(png|jpe?g|webp|svg|wav|mp3|ogg|json)$/i,
    scripts: /\.js$/,
    data: /\.json$/i
});

/** Match only the files copied by the CLI layout, using exact directory names. */
export function isRuntimeExportFile(relative) {
    const [root, ...parts] = relative.split('/');
    return Object.hasOwn(runtimeLayout, root) && parts.length > 0 &&
        parts.every(part => part && !part.startsWith('.') && part.toLowerCase() !== 'node_modules') &&
        runtimeLayout[root].test(parts.at(-1));
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const rootsWithEntities = new Set(['main', 'object_layer', 'parallax']);

/** Catch malformed authored objects that the real scene loader cannot construct. */
function assertAuthoredObjects(scene) {
    const batches = [];
    if (Array.isArray(scene.entities)) batches.push({ entities: scene.entities, location: 'entities' });
    if (Array.isArray(scene.layers)) {
        scene.layers.forEach((layer, i) => {
            const location = `layers[${i}]`;
            if (!record(layer)) throw new Error(`Invalid layer at ${location}`);
            if (rootsWithEntities.has(layer.type) && Array.isArray(layer.entities)) {
                batches.push({ entities: layer.entities, location: location + '.entities' });
            }
        });
    }
    while (batches.length) {
        const { entities, location } = batches.pop();
        entities.forEach((entity, i) => {
            const entityLocation = `${location}[${i}]`;
            if (!record(entity)) throw new Error(`Invalid entity at ${entityLocation}`);
            if (Array.isArray(entity.components)) {
                entity.components.forEach((component, index) => {
                    if (!record(component) || typeof component.type !== 'string') {
                        throw new Error(`Invalid component on "${entity.name || entity.id || 'Entity'}" at ${entityLocation}.components[${index}]`);
                    }
                });
            }
            if (Array.isArray(entity.children)) {
                batches.push({ entities: entity.children, location: entityLocation + '.children' });
            }
        });
    }
}

const MAX_REACHABLE_SCENES = 256;
const MAX_REACHABLE_MAPS = 256;
export const MAX_EXPORT_MAP_BYTES = 8 * 1024 * 1024;
const exportBase = new URL('https://export.invalid/game/');
const MAX_ASSET_DIAGNOSTICS = 20;
const imageExtensions = /\.(png|jpe?g|webp|svg)$/i;

function findExportReference(target, root, kind, location, collected, report) {
    if (!(root === 'maps' ? /^(?:\.\/)*maps\//i : /^(?:\.\/)*assets\//i).test(target)) return null;
    let relative;
    try {
        const pathname = decodeURIComponent(new URL(target, exportBase).pathname);
        relative = pathname.startsWith(exportBase.pathname) ? pathname.slice(exportBase.pathname.length) : '';
    } catch {
        report(`${location}: invalid ${kind} path "${target}"`);
        return null;
    }
    if (!relative.startsWith(root + '/') ||
        (root === 'assets' && !imageExtensions.test(relative)) ||
        !collected.has(relative)) {
        report(`${location}: ${kind} "${target}" is not included in the export. Check file type, spelling and case.`);
        return null;
    }
    return relative;
}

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

/** Inspect the saved scene graph using caller-provided exact-case inventory and readers. */
export async function preflightBrowserExport(mainScene, collected, readSavedScene, readSavedMap) {
    const checkedMaps = new Set();
    const assetDiagnostics = [];
    let assetIssueCount = 0;
    const reportAssetIssue = message => {
        assetIssueCount++;
        if (assetDiagnostics.length < MAX_ASSET_DIAGNOSTICS) assetDiagnostics.push(message);
    };

    async function checkTilemapLayers(scene, scenePath) {
        for (const [index, layer] of (Array.isArray(scene.layers) ? scene.layers : []).entries()) {
            if (layer.type !== 'tilemap') continue;
            const location = `${scenePath}: layers[${index}]${layer.name ? ` "${layer.name}"` : ''}`;
            const target = getResourceReferenceTarget(layer.src, 'tilemap', `${location}.src`);
            const mapPath = findExportReference(target, 'maps', 'tilemap', location, collected, reportAssetIssue);
            if (!mapPath || checkedMaps.has(mapPath)) continue;
            if (checkedMaps.size >= MAX_REACHABLE_MAPS) {
                throw new Error(`${location}: cannot preflight more than ${MAX_REACHABLE_MAPS} distinct local tilemaps`);
            }

            const mapLocation = `${location} → ${mapPath}`;
            let map;
            try {
                const text = await readSavedMap(mapPath);
                if (typeof text !== 'string') throw new Error('could not read the saved map');
                if (text.length > MAX_EXPORT_MAP_BYTES || new TextEncoder().encode(text).length > MAX_EXPORT_MAP_BYTES) {
                    throw new Error('saved map exceeds the 8 MiB preflight limit');
                }
                map = JSON.parse(text);
                if (!record(map)) throw new Error('expected a JSON object');
            } catch (error) {
                throw new Error(`${mapLocation}: ${error.message}`, { cause: error });
            }
            const image = getResourceReferenceTarget(map.tileset, 'tileset', `${mapLocation}.tileset`);
            findExportReference(image, 'assets', 'tileset', mapLocation, collected, reportAssetIssue);
            checkedMaps.add(mapPath);
        }
    }

    if (!isScenePath(mainScene)) {
        throw new Error('Set mainScene to a project-relative .scene or .scn file under scenes/');
    }
    if (!collected.has(mainScene)) throw new Error(`Main scene not found: ${mainScene} (check spelling and case)`);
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
            scene = SceneLoader.validate(await readSavedScene(scenePath));
            assertAuthoredObjects(scene);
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
        await checkTilemapLayers(scene, scenePath);
        for (const { entity, active, components } of walkSceneObjects(scene)) {
            const location = `${scenePath}: entity "${entity.name || entity.id || 'Entity'}"`;
            for (const component of components) {
                if (component?.type === 'ProjectBehaviour') validateModule(component, collected, location);
                if (component?.type === 'Sprite') {
                    const image = getResourceReferenceTarget(getSerializedSpriteReference(component.props), 'sprite', location);
                    findExportReference(image, 'assets', 'sprite image', location, collected, reportAssetIssue);
                }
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
    if (assetIssueCount) {
        const omitted = assetIssueCount - assetDiagnostics.length;
        if (omitted) assetDiagnostics.push(`… and ${omitted} more asset ${omitted === 1 ? 'issue' : 'issues'}.`);
        throw new Error([`Browser export has ${assetIssueCount} asset ${assetIssueCount === 1 ? 'issue' : 'issues'}:`, ...assetDiagnostics].join('\n'));
    }
    return entries.size;
}
