import { useEffect, useState } from "react"
import { useFileSystem } from "@/context/FileSystemContext"
import { useGameContext } from "@/context/GameContext"
import { EditorGameRunner } from "@/lib/editorGameRunner"
import { inspectDestinationMarkers, isSafeSceneAssetPath, type DestinationMarker } from "@/lib/sceneTransitionAuthoring.mjs"
import { ThemedSelect } from "@/components/library"
import { PropertyRow } from "../shared/PropertyRow"

type ReadResult = { root: string | null; path: string; markers: DestinationMarker[] | null }

export function DestinationMarkerField({ target, value, onChange }: {
    target: unknown
    value: string
    onChange: (value: string) => void
}) {
    const { readScene, rootPath } = useFileSystem()
    const { currentScenePath } = useGameContext()
    const path = isSafeSceneAssetPath(target) ? target : ""
    const isCurrent = path !== "" && path === currentScenePath
    const [result, setResult] = useState<ReadResult | null>(null)

    useEffect(() => {
        setResult(null)
        if (!rootPath || !path || isCurrent) return
        let cancelled = false
        readScene(path).then(scene => {
            if (cancelled) return
            const validated = EditorGameRunner.validateScene(scene)
            setResult({ root: rootPath, path, markers: inspectDestinationMarkers(validated) })
        }).catch(() => {
            if (!cancelled) setResult({ root: rootPath, path, markers: null })
        })
        return () => { cancelled = true }
    }, [rootPath, path, isCurrent, readScene])

    const currentResult = result?.root === rootPath && result?.path === path ? result : null
    const markers = isCurrent ? undefined : currentResult?.markers
    const selected = markers?.find(marker => marker.id === value)
    const isSelectable = (marker: DestinationMarker) => marker.names.length === 1 && !marker.withoutTransform
    const options = [
        { value: "", label: "Keep position (no marker)" },
        ...(markers ?? []).filter(isSelectable)
            .map(marker => ({ value: marker.id, label: `${marker.id} · ${marker.names[0]}` })),
    ]
    if (value && !options.some(option => option.value === value)) {
        options.push({ value, label: `Saved: ${value}` })
    }

    const problem = isCurrent ? "Choose another scene. A scene transition cannot target its own scene."
        : path && currentResult?.markers === null
        ? "Could not read the destination scene."
        : markers && value && (!selected || !isSelectable(selected))
            ? selected && selected.names.length + selected.withoutTransform > 1
                ? `More than one active marker uses “${value}”. Give them unique IDs.`
                : selected?.withoutTransform
                    ? `Entry marker “${value}” needs a Transform in the destination scene.`
                    : selected?.inactive
                        ? `Entry marker “${value}” is inactive in the destination scene.`
                        : `Entry marker “${value}” is missing from the destination scene.`
            : null
    const hint = !path ? "Choose a destination scene first."
        : !markers && !problem ? "Reading destination markers…"
        : markers && !markers.some(isSelectable) && !problem
            ? "No unique active entry markers in this scene." : null

    return (
        <PropertyRow label="spawnPoint">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <ThemedSelect value={value} options={options} onChange={onChange} />
                {problem && <span role="alert" className="text-[10px] text-red-400">{problem}</span>}
                {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
            </div>
        </PropertyRow>
    )
}
