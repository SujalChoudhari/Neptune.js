export function isSafeSceneAssetPath(path) {
    if (typeof path !== 'string' || !path || path !== path.trim()) return false;
    if (path.startsWith('/') || path.includes('\\') || path.includes(':')) return false;
    if (path.split('/').some(segment => !segment || segment === '.' || segment === '..')) return false;
    return path.toLowerCase().endsWith('.scene');
}

/** Enumerate exactly the authored object trees from which a runtime entry can be found. */
export function inspectDestinationMarkers(scene) {
    const markers = new Map();
    const list = value => Array.isArray(value) ? value : [];
    const visit = (entities, active = true) => {
        for (const entity of list(entities)) {
            if (!entity || typeof entity !== 'object') continue;
            const entityActive = active && entity.active !== false;
            const components = list(entity.components);
            const hasTransform = Boolean(entity.transform) || components.some(component => component?.type === "Transform");
            for (const component of components) {
                if (component?.type?.toLowerCase?.() !== 'spawnpoint') continue;
                const id = component.props?.spawnId === undefined ? 'start' : component.props.spawnId;
                if (typeof id !== 'string' || !id) continue;
                const record = markers.get(id) ?? { id, names: [], inactive: 0, withoutTransform: 0 };
                if (!entityActive) record.inactive++;
                else if (!hasTransform) record.withoutTransform++;
                else record.names.push(String(entity.name || entity.id || 'Spawn Point'));
                markers.set(id, record);
            }
            visit(entity.children, entityActive);
        }
    };
    for (const layer of list(scene?.layers)) {
        if (['object_layer', 'main', 'parallax'].includes(layer?.type)) visit(layer.entities);
    }
    visit(scene?.entities);
    return [...markers.values()].sort((a, b) => a.id.localeCompare(b.id));
}
