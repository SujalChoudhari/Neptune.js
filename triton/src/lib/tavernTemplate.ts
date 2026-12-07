export const TAVERN_TEMPLATE_SOURCE = 'triton:tavern@1';

export function createTavernTemplate(
    entityId: () => string,
    componentId: () => string,
) {
    const transform = (x = 0, y = 0) => ({ pos: { x, y }, rot: 0, scale: { x: 1, y: 1 } });
    const component = (type: string, props: Record<string, unknown>) => ({ id: componentId(), type, props });
    const rectangle = (width: number, height: number, r: number, g: number, b: number) =>
        component('Shape', { geometry: 1, param: { width, height, fill: true, color: { r, g, b, a: 1 } } });
    const rootId = entityId();
    const entryId = entityId();
    const child = (id: string, name: string, type: string, x: number, y: number, components: ReturnType<typeof component>[] = []) =>
        ({ id, parentId: rootId, name, type, active: true, transform: transform(x, y), components, children: [] });

    return {
        id: rootId, name: 'Tavern', type: 'group', active: true, templateSource: TAVERN_TEMPLATE_SOURCE,
        transform: transform(4, 4),
        components: [rectangle(6, 5, 106, 71, 52)],
        children: [
            child(entryId, 'Door Arrival', 'spawn-point', 0, 1.75,
                [component('SpawnPoint', { spawnId: entryId, facing: 'up' })]),
            child(entityId(), 'Exit Door', 'scene-transition', 0, 2.35,
                [rectangle(1, 0.32, 166, 117, 72), component('SceneTransition', { targetScene: '', spawnPoint: '', trigger: 'enter' }),
                    component('TriggerCollider', { width: 1, height: 0.32, offsetX: -0.5, offsetY: -0.16 })]),
            child(entityId(), 'Counter', 'entity', -1.7, -1.3, [rectangle(1.65, 0.55, 163, 106, 61)]),
            child(entityId(), 'Hearth', 'entity', 1.85, -1.35, [rectangle(0.9, 0.7, 211, 124, 64)]),
            child(entityId(), 'Common Table', 'entity', 1, 0.45, [rectangle(1.15, 0.7, 158, 99, 58)]),
        ],
    };
}
