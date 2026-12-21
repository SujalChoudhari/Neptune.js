import { useEffect, useRef, useState } from "react"
import { ThemedMenuButton } from "@/components/library"
import { useFileSystem } from "@/context/FileSystemContext"

type Result = { error: string } | { scenes: number }

export function BrowserExportCheck() {
    const { rootPath } = useFileSystem()
    return rootPath ? <ProjectCheck key={rootPath} /> : <p>Open a project to run this check.</p>
}

function ProjectCheck() {
    const { readProject, readScene, readFile, scanSavedFiles } = useFileSystem()
    const run = useRef<AbortController | null>(null)
    const [checking, setChecking] = useState(false)
    const [result, setResult] = useState<Result | null>(null)

    useEffect(() => () => {
        run.current?.abort()
        run.current = null
    }, [])

    const check = async () => {
        if (run.current) return
        const controller = new AbortController()
        run.current = controller
        const { signal } = controller
        setChecking(true)
        setResult(null)
        try {
            const { isRuntimeExportFile, preflightBrowserExport } = await import("../../../../scripts/project-export-preflight.mjs")
            signal.throwIfAborted()
            const project = await readProject()
            signal.throwIfAborted()
            const files = await scanSavedFiles()
            signal.throwIfAborted()
            const included = new Set(Object.values(files)
                .filter(node => node.type !== "folder" && isRuntimeExportFile(node.id))
                .map(node => node.id))
            const scenes = await preflightBrowserExport(project.mainScene, included, path => {
                signal.throwIfAborted()
                return readScene(path)
            }, path => {
                signal.throwIfAborted()
                return readFile(path)
            })
            if (!signal.aborted) setResult({ scenes })
        } catch (error) {
            if (!signal.aborted) setResult({ error: error instanceof Error ? error.message : String(error) })
        } finally {
            if (!signal.aborted) {
                run.current = null
                setChecking(false)
            }
        }
    }

    return (
        <div className="space-y-3">
            <p>Checks the saved Main Scene, connected doors, local tilemaps and their tileset images, local sprite images, and compiled scripts. Save your changes before running the check. No files are written.</p>
            <ThemedMenuButton disabled={checking} onClick={() => void check()}>
                {checking ? "Checking…" : "Run check"}
            </ThemedMenuButton>
            {result && ("error" in result
                ? <p role="alert" className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-red-400">{result.error}</p>
                : <p role="status">Checked {result.scenes} reachable {result.scenes === 1 ? "scene" : "scenes"}. Run the CLI to create the export.</p>)}
        </div>
    )
}
