# Triton editor API: project files and scene data

Triton is Neptune's Tauri editor. Its React `FileSystemProvider` exposes project browsing and persistence through `useFileSystem()`. Native commands in `triton/src-tauri/src/lib.rs` scope filesystem operations to the selected project root; renderer code should pass project-relative paths, never arbitrary host paths.

## Select and scan a project

The editor initializes a selected project root with the native `initialize_project` command, then loads its file tree with `loadProject`. `initialize_project` creates a versioned `project.npt` marker when one is absent, validates an existing marker before selecting the root, and returns whether initialization succeeded.

```tsx
import { FileSystemProvider, useFileSystem } from "./context/FileSystemContext";
import { invoke } from "@tauri-apps/api/core";

function ProjectBrowser() {
  const { nodes, rootPath, isLoading, loadProject, refresh, getChildren } = useFileSystem();

  async function openProject(absolutePath: string) {
    await invoke("initialize_project", { path: absolutePath });
    await loadProject(absolutePath);
  }

  // Render getChildren("root") and the current loading/project state.
  return null;
}

function App() {
  return <FileSystemProvider><ProjectBrowser /></FileSystemProvider>;
}
```

`loadProject(path, preserveNavigation?)` scans the already-selected root using the relative root path `.`. `refresh()` repeats that scan and preserves the current folder. `navigateTo(folderId)` and `navigateUp()` change the browser location; `getChildren(id)` returns folders first, then alphabetically sorted files. File node IDs are project-relative paths, with `root` representing the root node.

## Filesystem context methods

`useFileSystem()` must be called below `FileSystemProvider`. Its context includes:

- `createFolder(parentId, name)` and `createAsset(parentId, name, type)` create entries and refresh the tree; return the created relative path or `null` on failure. Asset types include folder, image, script, scene, material, audio, prefab, model, and file. New scripts/scenes get simple starter content.
- `moveNodes(nodeIds, targetFolderId)` moves nodes to a project-relative folder; `moveNode` is its single-node convenience wrapper. `renameNode(nodeId, newName)`, `duplicateNode(nodeId)`, and `deleteNode(nodeId)` refresh after the operation. These wrappers log native failures rather than throwing to the caller.
- `readFile(path)` returns text or `null` on failure; `writeFile(path, content)` returns `true` or `false`.
- `readProject()` / `writeProject(project)` read or write the versioned `project.npt` payload. `readScene(path)` / `writeScene(path, scene)` operate on a scene file at a project-relative path. Project/scene read and write errors are thrown with contextual messages.

For operations that need reliable error handling, wrap calls in `try/catch` and check boolean/null results rather than assuming a logged error rejects the promise.

## Native command boundary and data validation

The Tauri command API includes `initialize_project`, `scan_project`, `create_directory`, `create_asset`, `move_fs_node`, `rename_fs_node`, `duplicate_fs_node`, `delete_fs_node`, `read_file`, `write_file`, `read_project`, `write_project`, `read_scene`, `write_scene`, and `sync_neptune_lib`. Command arguments use camelCase in the renderer (for example `invoke("move_fs_node", { source, target })`).

Filesystem commands resolve paths beneath the selected project root and reject absolute paths, traversal, and symlink escapes. `rename_fs_node` accepts a single sibling name. File duplication creates a unique sibling copy; directory duplication is not supported. `write_project` and `write_scene` parse and normalize versioned JSON and validate resource references before overwriting files. Invalid JSON, unsupported schema versions, and missing/invalid resource references are errors, not silently repaired content. Project and scene payloads use schema version 1; consult Neptune's [runtime save/load guide](../../docs/tutorials/save-load.md) for game-owned save slots, which are a separate format.

The editor persistence bridge has native tests for selected-root containment, project/scene round trips, and rejection before overwriting existing data. See `triton/tests/persistence-bridge.test.js` and the Rust unit tests in `triton/src-tauri/src/lib.rs` when extending this boundary.

## Build a TypeScript ProjectBehaviour

From the Neptune repository after `npm ci`, compile a project entry before pressing Play:

```sh
npm run build:project-module -- examples/my-project scripts/player.ts scripts/player.js
```

The first argument is your project folder. Both script paths are relative to it; create the output folder before building. The entry exports `create(context)` just like a JavaScript behaviour. The build strips TypeScript syntax and bundles local relative imports into one browser JavaScript module; it does not run a type checker or resolve package imports. Use `context.engine` for the engine API.

In the scene, set `ProjectBehaviour.module` to `scripts/player.js`, not `scripts/player.ts`. Rebuild after editing the source, then Stop and Play to load the result. A failed compile or missing named `create` export reports an error and leaves the previous bundle in place. Automatic builds in Triton and standalone export integration are separate work.

### Place a tavern starter

Open an editable scene. In the Hierarchy, open **Add GameObject** and choose **Place Tavern Template**. It places an original blockout with an arrival marker, an unlinked exit, and named Counter, Hearth, and Common Table entities. A placement is one scene edit, so Undo removes the whole branch and Redo brings it back.

Each placement has its own entity, component, and arrival IDs. Rename or edit the instance with the normal hierarchy and Inspector, then save and reopen the scene. The saved branch records `triton:tavern@1` as its source. This is an independent copy; it does not synchronize with other placements or a shared asset. The activity markers are named building blocks, not prewired NPC schedules. The exit has no destination when placed. New placements include a trigger and default to **Enter**; existing saved exits keep their settings.

### Link two walk-through doors

Save the destination scene with its arrival marker. In the source scene, select **Exit Door** and choose the destination in **targetScene** (for example, `scenes/annex.scene`). In **spawnPoint**, choose the arrival by its ID and entity name. The Inspector lists unique, active entries from the saved destination and flags a broken saved link without changing its ID. **Keep position (no marker)** clears the arrival ID but keeps the destination scene. Repeat in the other scene for the return link. Save both scenes, reopen the starting scene, and walk through both doors in Game View.

Walking into an **Enter** door uses the character's existing Nereid **TopDownController** with automatic scene colliders and the door's TriggerCollider; the links need no per-door script. **Interact** doors still require the project's own interaction handler. Keep arrival markers clear of overlapping door triggers and leave room for the character collider to move. Moving the tavern parent moves its trigger and arrival together; the marker's Facing remains a compass direction in the destination. Walk-through trigger sizes are axis-aligned world units. Linked asset overrides, schedules and native Windows verification are separate.


### Check a saved project before browser export

Save your changes, stop Play mode, and choose **Check browser export** in Triton's toolbar. Choose **Run check**. The check starts at the saved Main Scene and follows active, configured doors. If a linked scene, arrival marker, compiled script, project-local map under `maps/`, or local tileset or sprite image under `assets/` is missing, the result names the saved source scene and the relevant entity or tilemap layer. Fix the reference, save and run the check again.

This only reads the project. Passes do not write a browser build, include unsaved edits, verify every asset or certify native packaging. Use the [browser export CLI](../../README.md#export-a-saved-project-to-the-browser) to create the output and rerun the filesystem checks.


### Attach a saved tilemap

With Play stopped, open the **Tilemap** panel, select a saved map with a tileset, and click **Add to Scene**. The new layer appears in the Hierarchy. Undo removes the layer from the scene and Redo restores its original ID and map reference. Neither action deletes or repaints the map file. Save the scene to keep the layer.
