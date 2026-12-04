export function buildProjectLauncher(): Promise<{
    'index.html': string;
    'game.js': Uint8Array;
    'LICENSE': Uint8Array;
}>;
