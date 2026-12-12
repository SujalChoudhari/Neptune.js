export function isRuntimeExportFile(relative: string): boolean;
export function preflightBrowserExport(
    mainScene: unknown,
    collected: ReadonlySet<string>,
    readSavedScene: (relative: string) => Promise<unknown>,
): Promise<number>;
