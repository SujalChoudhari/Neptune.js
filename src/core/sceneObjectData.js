const objectLayers = new Set(["object_layer", "main", "parallax"]);
const list = value => Array.isArray(value) ? value : [];

/** Walk the serialized object trees loaded by the runtime, including nested inactive entities. */
export function* walkSceneObjects(scene) {
    const roots = list(scene?.layers).flatMap(layer => objectLayers.has(layer?.type) ? list(layer.entities) : []);
    const stack = [{ entities: list(scene?.entities).concat(roots), index: 0, active: true }];
    while (stack.length) {
        const frame = stack[stack.length - 1];
        if (frame.index >= frame.entities.length) {
            stack.pop();
            continue;
        }
        const entity = frame.entities[frame.index++];
        if (!entity || typeof entity !== "object" || Array.isArray(entity)) continue;
        const active = frame.active && entity.active !== false;
        yield { entity, active, components: list(entity.components) };
        if (Array.isArray(entity.children) && entity.children.length) {
            stack.push({ entities: entity.children, index: 0, active });
        }
    }
}

/** Find authored entry IDs with the same activation and transform rules used for scene travel. */
export function inspectDestinationMarkers(scene) {
    const markers = new Map();
    for (const { entity, active, components } of walkSceneObjects(scene)) {
        const hasTransform = Boolean(entity.transform) || components.some(component => component?.type === "Transform");
        for (const component of components) {
            if (component?.type !== "SpawnPoint") continue;
            const id = component.props?.spawnId === undefined ? "start" : component.props.spawnId;
            if (typeof id !== "string" || !id) continue;
            const record = markers.get(id) ?? { id, names: [], inactive: 0, withoutTransform: 0 };
            if (!active) record.inactive++;
            else if (!hasTransform) record.withoutTransform++;
            else record.names.push(String(entity.name || entity.id || "Spawn Point"));
            markers.set(id, record);
        }
    }
    return [...markers.values()].sort((a, b) => a.id.localeCompare(b.id));
}
