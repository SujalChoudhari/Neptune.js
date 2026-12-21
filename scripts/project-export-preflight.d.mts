export const MAX_EXPORT_MAP_BYTES: number;
export function isRuntimeExportFile(relative: string): boolean;
export function preflightBrowserExport(
    mainScene: unknown,
    collected: ReadonlySet<string>,
    readSavedScene: (relative: string) => Promise<unknown>,
    readSavedMap: (relative: string) => Promise<string | null>,
): Promise<number>;
