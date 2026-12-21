export function isSafeSceneAssetPath(path: unknown): path is string;
export interface DestinationMarker {
    id: string;
    names: string[];
    inactive: number;
    withoutTransform: number;
}
export function inspectDestinationMarkers(scene: unknown): DestinationMarker[];
