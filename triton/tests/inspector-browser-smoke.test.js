import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";
import { test } from "node:test";
import { chromium } from "playwright";

const scene = {
    type: "scene", version: "1.0.0", schemaVersion: 1, id: "browser-smoke-scene", name: "Browser Smoke Scene",
    entities: [
        { id: "player", name: "Player", active: true, transform: { pos: { x: 4, y: 8 }, rot: 0, scale: { x: 1, y: 1 } }, components: [
            { type: "Shape", props: { geometry: 1, param: { width: 1, height: 1, thickness: 0.02, fill: true, color: { r: 72, g: 168, b: 255, a: 1 } } } },
            { type: "ProjectBehaviour", props: { module: "scripts/walker.js" } }
        ] },
        { id: "companion", name: "Companion", active: true, components: [] }
    ]
};
const project = { type: "project", version: "1.0.0", schemaVersion: 1, name: "Inspector Smoke", mainScene: "scenes/main.scene", scenes: [] };

const annex = {
    type: "scene", schemaVersion: 1, id: "annex", name: "Annex",
    entities: [
        { id: "annex-entry", name: "Annex Arrival", transform: { pos: { x: 3, y: 3 } }, components: [
            { type: "SpawnPoint", props: { spawnId: "annex-entry", facing: "right" } }
        ] },
        { id: "annex-return", transform: { pos: { x: 4, y: 3 } }, components: [
            { type: "TriggerCollider", props: { width: 0.5, height: 1, offsetY: -0.5 } },
            { type: "SceneTransition", props: { targetScene: "scenes/main.scene", spawnPoint: "foxglove-door", trigger: "enter" } }
        ] }
    ]
};

const walker = `export function create({ entity, engine }) {
    const { Nereid, KeyboardInput: input } = engine;
    const mover = new Nereid.TopDownController({ speed: 3 });
    entity.AddComponent(mover);
    const pressed = key => Number(input.IsKeyDown(key));
    return { update(dt) {
        mover.move({ x: pressed(39) - pressed(37), y: pressed(40) - pressed(38) }, dt);
    } };
}`;

test("editor scene edits persist and Game View playback and diagnostics use the live runtime", async t => {
    const probe = createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const { port } = probe.address();
    await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
    const server = spawn(process.execPath, [fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url)), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
        cwd: new URL("..", import.meta.url), stdio: "ignore"
    });
    t.after(() => server.kill());
    let ready = false;
    let readinessError = '';
    for (let attempt = 0; attempt < 80; attempt++) {
        if (server.exitCode !== null) throw new Error(`Vite exited with ${server.exitCode}`);
        try { if ((await fetch(`http://127.0.0.1:${port}`)).ok) { ready = true; break; } } catch (error) { readinessError = String(error); }
        await delay(100);
    }
    assert.ok(ready, `Vite should become ready (${readinessError})`);
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.addInitScript(({ initialScene, initialProject, initialAnnex, movementModule }) => {
        window.__files = JSON.parse(localStorage.getItem("inspector_smoke_files") || "null") ||
            { "scenes/main.scene": structuredClone(initialScene), "project.npt": structuredClone(initialProject),
                "scenes/annex.scene": structuredClone(initialAnnex), "scripts/walker.js": movementModule,
                "maps/Annex.map": { width: 1, height: 1, tileSize: 16, columns: 1, tileset: "assets/Floor.png", data: [0] },
                "scenes/other.scene": { type: "scene", schemaVersion: 1, id: "other", name: "Other",
                    entities: [{ id: "other-entry", name: "Other Arrival", transform: { pos: { x: 2, y: 1 } },
                        components: [{ type: "SpawnPoint", props: { spawnId: "other-entry" } }] }] } };
        window.__nativeCalls = [];
        window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: "main" } }, transformCallback: () => 1, invoke: async (command, args = {}) => {
            window.__nativeCalls.push({ command, args });
            if (command === "open_existing_project") return true;
            if (command === "scan_project") return {
                root: { id: "root", parentId: null, name: "Inspector Smoke", type: "folder", children: window.__files["maps/Annex.map"] ? ["scene-folder", "scripts", "maps"] : ["scene-folder", "scripts"] },
                "scene-folder": { id: "scene-folder", parentId: "root", name: "scenes", type: "folder", children: ["scenes/main.scene", "scenes/annex.scene"] },
                "scenes/main.scene": { id: "scenes/main.scene", parentId: "scene-folder", name: "main.scene", type: "scene", children: [] },
                "scenes/annex.scene": { id: "scenes/annex.scene", parentId: "scene-folder", name: "annex.scene", type: "scene", children: [] },
                scripts: { id: "scripts", parentId: "root", name: "scripts", type: "folder", children: ["scripts/walker.js"] },
                "scripts/walker.js": { id: "scripts/walker.js", parentId: "scripts", name: "walker.js", type: "script", children: [] },
                ...(window.__files["maps/Annex.map"] ? {
                    maps: { id: "maps", parentId: "root", name: "maps", type: "folder", children: ["maps/Annex.map"] },
                    "maps/Annex.map": { id: "maps/Annex.map", parentId: "maps", name: "Annex.map", type: "file", children: [] },
                    "assets/Floor.png": { id: "assets/Floor.png", parentId: "assets", name: "Floor.png", type: "image", children: [] }
                } : {})
            };
            if (command === "read_project") return JSON.stringify(window.__files["project.npt"]);
            if (command === "read_scene") {
                if (args.path === "scenes/annex.scene" && window.__holdAnnexRead) {
                    window.__holdAnnexRead = false;
                    await new Promise(resolve => { window.__releaseAnnexRead = resolve; });
                }
                return JSON.stringify(window.__files[args.path]);
            }
            if (command === "write_scene") {
                window.__files[args.path] = JSON.parse(args.content);
                localStorage.setItem("inspector_smoke_files", JSON.stringify(window.__files));
                return true;
            }
            if (command === "write_project" || command === "sync_neptune_lib") return true;
            if (command === "read_file") {
                const content = window.__files[args.path];
                return content && typeof content === "object" ? JSON.stringify(content) : content ?? null;
            }
            if (command === "write_file") { window.__files[args.path] = args.content; return true; }
            return null;
        }};
    }, { initialScene: scene, initialProject: project, initialAnnex: annex, movementModule: walker });
    const page = await context.newPage();
    // Cold dependency optimization on Windows can exceed Playwright's 30s navigation default.
    page.setDefaultNavigationTimeout(120_000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}`);
    await page.evaluate(() => localStorage.setItem("triton_recent_projects", JSON.stringify([
        { name: "Inspector Smoke", path: "/tmp/neptune-inspector-smoke", lastOpened: Date.now() }
    ])));
    await page.reload();
    await page.getByText("Inspector Smoke", { exact: true }).dblclick();
    await page.waitForFunction(() => window.__nativeCalls.some(call => call.command === "scan_project"));
    await page.getByText("Project", { exact: true }).click();
    await page.getByRole("treeitem", { name: "scenes, folder" }).click();
    await page.getByRole("gridcell", { name: "main.scene" }).dblclick();
    await page.getByText("Tilemap", { exact: true }).click();
    await page.getByRole("combobox", { name: "Tilemap file" }).selectOption("maps/Annex.map");
    const attachMap = page.getByRole("button", { name: "Add tilemap to active scene" });
    await attachMap.click();
    const saveMapScene = async () => {
        await page.locator("[data-hierarchy-panel]").getByText("Player", { exact: true }).click();
        await page.getByRole("button", { name: "Save scene" }).click();
    };
    const mapLayer = page.getByText("Annex", { exact: true });
    await mapLayer.waitFor();
    assert.equal(await page.getByRole("button", { name: "Undo scene edit" }).isEnabled(), true, "attaching a map must create a scene edit");
    await saveMapScene();
    await page.waitForFunction(() => window.__files["scenes/main.scene"].layers?.some(layer => layer.src === "maps/Annex.map"));
    const firstLayer = await page.evaluate(() => window.__files["scenes/main.scene"].layers[0]);
    await page.getByRole("button", { name: "Undo scene edit" }).click();
    await mapLayer.waitFor({ state: "detached" });
    await saveMapScene();
    await page.waitForFunction(() => !window.__files["scenes/main.scene"].layers?.length);
    await page.getByRole("button", { name: "Redo scene edit" }).click();
    await mapLayer.waitFor();
    await saveMapScene();
    await page.waitForFunction(() => window.__files["scenes/main.scene"].layers?.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__files["scenes/main.scene"].layers[0]), firstLayer);
    await page.getByRole("button", { name: "Undo scene edit" }).click();
    await mapLayer.waitFor({ state: "detached" });
    await saveMapScene();
    await page.waitForFunction(() => !window.__files["scenes/main.scene"].layers?.length);
    await page.getByText("Player", { exact: true }).click();
    await page.getByText("Companion", { exact: true }).click({ modifiers: ["Control"] });
    await page.getByText("2 Selected", { exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('iframe[title="Scene View"]')?.contentWindow?.game?.scene?.children?.some(entity => entity.id === 'companion'));
    await page.evaluate(() => {
        const frame = document.querySelector('iframe[title="Scene View"]');
        frame.contentWindow.dispatchEvent(new frame.contentWindow.CustomEvent('neptune:selection-changed', { detail: { ids: ['companion'] } }));
    });
    await page.getByText("1 Selected", { exact: true }).waitFor();
    const companionRow = page.getByText("Companion", { exact: true }).locator("xpath=ancestor::div[@draggable]");
    await companionRow.evaluate(element => { if (!element.classList.contains('bg-primary/20')) throw new Error('Scene View selection did not reach the hierarchy'); });
    await page.evaluate(() => window.postMessage({ type: 'game:selection-changed', payload: { ids: ['player'] } }, '*'));
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
    await companionRow.evaluate(element => { if (!element.classList.contains('bg-primary/20')) throw new Error('Foreign selection replaced the live selection'); });
    await page.getByText("Player", { exact: true }).click();
    await page.getByRole("button", { name: "Add Component" }).click();
    await page.getByRole("option", { name: /Dialogue/ }).click();
    await page.getByRole("group", { name: "speaker" }).locator("input").fill("Mira");
    await page.getByText("text", { exact: true }).locator("xpath=..").locator("textarea").fill("The gate is open.");
    await page.getByText("Dialogue", { exact: true }).locator("xpath=ancestor::div[contains(@class,'group flex flex-col')]").locator("div.w-5.h-5").click({ button: "right" });
    await page.getByText("Remove", { exact: true }).click();
    await page.keyboard.press("Control+z");
    await page.getByRole("group", { name: "speaker" }).locator("input").waitFor();
    await page.getByText("Position", { exact: true }).locator("xpath=..").locator('input[type="number"]').first().fill("27");
    await page.waitForFunction(() => {
        const frame = document.querySelector('iframe[title="Scene View"]');
        const player = frame?.contentWindow?.game?.scene?.children?.find(entity => entity.id === 'player');
        return player?.components?.find(component => component.constructor.name === 'Transform')?.position?.x === 27;
    });
    await page.getByTitle("Disable entity").click();
    await page.getByTitle("Enable entity").waitFor();
    await page.waitForFunction(() => {
        const frame = document.querySelector('iframe[title="Scene View"]');
        return frame?.contentWindow?.game?.scene?.children?.find(entity => entity.id === 'player')?.active === false;
    });
    await page.getByRole("button", { name: "Save scene" }).click();
    await page.waitForFunction(() => window.__files["scenes/main.scene"].entities[0].active === false);
    assert.equal(await page.evaluate(() => window.__files["scenes/main.scene"].entities[0].active), false);
    assert.equal(await page.evaluate(() => window.__files["scenes/main.scene"].entities[0].transform.pos.x), 27);
    await page.getByText("Player", { exact: true }).click();
    await page.keyboard.press("F2");
    await page.locator('[data-hierarchy-panel] input[type="text"]:not([placeholder])').fill("Hero");
    await page.keyboard.press("Enter");
    await page.getByText("Hero", { exact: true }).waitFor();
    await page.getByText("Hero", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
    const deleteCompanionRow = page.getByText("Companion", { exact: true }).locator("xpath=ancestor::div[@draggable]");
    await deleteCompanionRow.hover();
    await deleteCompanionRow.getByRole("button", { name: "Delete Companion", exact: true }).click();
    await page.getByRole("button", { name: "Save scene" }).click();
    await page.waitForFunction(() => window.__files["scenes/main.scene"].entities.length === 2 && window.__files["scenes/main.scene"].entities[0].name === "Hero" && !window.__files["scenes/main.scene"].entities.some(entity => entity.id === "companion"));
    const saved = await page.evaluate(() => window.__files["scenes/main.scene"]);
    assert.equal(saved.entities[0].id, "player");
    assert.equal(saved.entities[0].name, "Hero");
    assert.equal(saved.entities[0].active, false);
    assert.deepEqual(saved.entities[0].components.find(component => component.type === "Dialogue").props, {
        speaker: "Mira", text: "The gate is open.", next: ""
    });
    assert.equal(saved.entities.length, 2);
    assert.notEqual(saved.entities[1].id, saved.entities[0].id);
    assert.equal(saved.entities[1].name, "Hero");
    await page.reload();
    await page.getByText("neptune-inspector-smoke", { exact: true }).dblclick();
    await page.waitForFunction(() => window.__nativeCalls.some(call => call.command === "scan_project"));
    await page.getByText("Project", { exact: true }).click();
    await page.getByRole("treeitem", { name: "scenes, folder" }).click();
    await page.getByRole("gridcell", { name: "main.scene" }).dblclick();
    assert.ok(await page.evaluate(() => window.__nativeCalls.filter(call => call.command === "read_scene").length >= 2));
    assert.equal(await page.evaluate(() => window.__files["scenes/main.scene"].entities[0].name), "Hero");
    assert.equal(await page.locator('[data-hierarchy-panel]').getByText("Hero", { exact: true }).count(), 2);
    await page.locator('[data-hierarchy-panel]').getByText("Hero", { exact: true }).first().click();
    await page.getByTitle("Enable entity").waitFor();
    assert.ok(await page.evaluate(() => window.__nativeCalls.some(call => call.command === "read_scene" && call.args.path === "scenes/main.scene")));
    await page.getByTitle("Enable entity").click();
    const position = page.getByText("Position", { exact: true }).locator("xpath=..").locator('input[type="number"]');
    await position.first().fill("2");
    await position.nth(1).fill("2");
    // Exercise the actual Game View iframe and toolbar, not a mocked control bridge.
    await page.getByText("Game View", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.scene?.children?.some(entity => entity.id === 'player'));
    await page.evaluate(() => {
        const frame = document.querySelector('iframe[title="Game View"]');
        const canvas = frame.contentWindow.document.getElementById('neptune-canvas');
        const rect = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new frame.contentWindow.PointerEvent('pointerdown', {
            bubbles: true, button: 0, clientX: rect.left + 128 * rect.width / canvas.width,
            clientY: rect.top + 128 * rect.height / canvas.height
        }));
    });
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.editorSelection?.includes('player'));
    await page.locator('[data-hierarchy-panel]').getByText("Hero", { exact: true }).first().locator("xpath=ancestor::div[@draggable]")
        .evaluate(element => { if (!element.classList.contains('bg-primary/20')) throw new Error('Game View Shape pick did not reach hierarchy'); });
    await page.getByTitle("Play", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.isRunning === true);
    await page.getByText("Tilemap", { exact: true }).click();
    await page.getByRole("combobox", { name: "Tilemap file" }).selectOption("maps/Annex.map");
    await page.getByRole("spinbutton", { name: "Atlas columns", exact: true }).waitFor();
    assert.equal(await attachMap.isEnabled(), false, "tilemap attachment must be disabled in Play");
    await page.getByTitle("Pause", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.isPaused === true);
    await page.getByTitle("Play", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.isPaused === false);
    await page.getByTitle("Stop", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.isRunning === false);
    assert.equal(await attachMap.isEnabled(), true, "stopping Play lets the creator attach the saved map");
    await page.getByTitle("Play", { exact: true }).click();
    await page.waitForFunction(() => document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.isRunning === true);
    await page.evaluate(() => document.querySelector('iframe[title="Game View"]').contentWindow.postMessage({
        type: 'editor:load-scene', payload: { path: 'scenes/broken.scene', data: { schemaVersion: 999, entities: [] } }
    }, '*'));
    await page.getByText("Console", { exact: true }).click();
    await page.getByText(/GAME_SCENE_LOAD_ERROR.*scenes\/broken.scene/).waitFor();
    await page.evaluate(() => document.querySelector('iframe[title="Game View"]').contentWindow.console.warn('playback smoke warning'));
    await page.getByText("playback smoke warning", { exact: true }).waitFor();
    await page.getByTitle("Stop", { exact: true }).click();
    await page.getByText("Scene View", { exact: true }).click();
    const hierarchy = page.locator("[data-hierarchy-panel]");
    const placeTavern = async () => {
        await hierarchy.getByTitle("Add GameObject").click();
        await page.getByRole("menuitem", { name: "Place Tavern Template" }).click();
    };
    await placeTavern();
    await hierarchy.getByText("Tavern", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Undo scene edit" }).click();
    await hierarchy.getByText("Tavern", { exact: true }).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Redo scene edit" }).click();
    await hierarchy.getByText("Tavern", { exact: true }).waitFor();
    await hierarchy.getByText("Tavern", { exact: true }).click();
    await page.keyboard.press("F2");
    await hierarchy.locator('input[type="text"]:not([placeholder])').fill("Foxglove Tavern");
    await page.keyboard.press("Enter");
    await placeTavern();
    await hierarchy.getByText("Tavern", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Save scene" }).click();
    await page.waitForFunction(() => window.__files["scenes/main.scene"].entities.filter(e => e.templateSource === "triton:tavern@1").length === 2);
    const taverns = await page.evaluate(() => window.__files["scenes/main.scene"].entities.filter(e => e.templateSource === "triton:tavern@1"));
    assert.deepEqual(taverns.map(node => node.name), ["Foxglove Tavern", "Tavern"]);
    const entityIds = taverns.flatMap(node => [node.id, ...node.children.map(child => child.id)]);
    assert.equal(new Set(entityIds).size, entityIds.length);
    for (const tavern of taverns) {
        assert.deepEqual(tavern.children.map(node => node.name), ["Door Arrival", "Exit Door", "Counter", "Hearth", "Common Table"]);
        const entry = tavern.children[0];
        assert.equal(entry.components[0].props.spawnId, entry.id);
        assert.equal(tavern.children[1].components.find(c => c.type === "SceneTransition").props.targetScene, "");
    }
    await page.reload();
    await page.getByText("neptune-inspector-smoke", { exact: true }).dblclick();
    await page.waitForFunction(() => window.__nativeCalls.some(call => call.command === "scan_project"));
    await page.getByText("Project", { exact: true }).click();
    await page.getByRole("treeitem", { name: "scenes, folder" }).click();
    await page.getByRole("gridcell", { name: "main.scene" }).dblclick();
    await hierarchy.getByText("Foxglove Tavern", { exact: true }).waitFor();
    await page.getByText("Game View", { exact: true }).click();
    await page.waitForFunction(({ id, entryId }) => {
        const scene = document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.scene;
        const tavern = scene?.children?.find(entity => entity.id === id);
        return tavern?.name === "Foxglove Tavern" && tavern.children.some(child => child.id === entryId &&
            child.components.some(component => component.constructor.name === "SpawnPoint" && component.properties.spawnId === entryId));
    }, { id: taverns[0].id, entryId: taverns[0].children[0].id });
    // Author the return link with the Inspector, relocate its parent, and reopen
    // from written scene data before walking the two links in Game View.
    await page.getByText("Scene View", { exact: true }).click();
    await hierarchy.getByText("Foxglove Tavern", { exact: true }).click();
    const tavernPosition = page.getByText("Position", { exact: true }).locator("xpath=..").locator('input[type="number"]');
    await tavernPosition.first().fill("8");
    await tavernPosition.nth(1).fill("4");
    const foxgloveRow = hierarchy.getByText("Foxglove Tavern", { exact: true }).locator("xpath=ancestor::div[@draggable]");
    const expand = foxgloveRow.locator(".lucide-chevron-right");
    if (!(await expand.evaluate(element => element.classList.contains("rotate-90")))) {
        await expand.click();
    }
    const tavernChild = label => hierarchy.getByText(label, { exact: true }).first();
    await tavernChild("Door Arrival").click();
    await page.getByRole("group", { name: "spawnId", exact: true }).locator("input").fill("foxglove-door");
    await tavernChild("Exit Door").click();
    await page.getByPlaceholder("Project-relative .scene path").fill("scenes/annex.scene");
    const arrival = page.getByRole("group", { name: "spawnPoint", exact: true });
    await arrival.getByRole("button", { name: "Keep position (no marker)" }).click();
    await page.getByRole("button", { name: "annex-entry · Annex Arrival", exact: true }).click();

    const destinationPath = page.getByPlaceholder("Project-relative .scene path");
    await destinationPath.fill("scenes/other.scene");
    await arrival.getByRole("alert").getByText("Entry marker “annex-entry” is missing from the destination scene.", { exact: true }).waitFor();
    await arrival.getByRole("button", { name: "Saved: annex-entry" }).click();
    await page.getByRole("button", { name: "other-entry · Other Arrival", exact: true }).waitFor();
    await destinationPath.click();
    await destinationPath.fill("scenes/missing.scene");
    await arrival.getByRole("alert").getByText("Could not read the destination scene.", { exact: true }).waitFor();
    await page.evaluate(() => { window.__holdAnnexRead = true; });
    await destinationPath.fill("scenes/annex.scene");
    await page.waitForFunction(() => Boolean(window.__releaseAnnexRead));
    await destinationPath.fill("scenes/main.scene");
    await page.evaluate(() => window.__releaseAnnexRead());
    await arrival.getByRole("alert").getByText("Choose another scene. A scene transition cannot target its own scene.", { exact: true }).waitFor();
    await arrival.getByRole("button", { name: "Saved: annex-entry" }).waitFor();
    await destinationPath.fill("scenes/annex.scene");
    await arrival.getByRole("button", { name: "annex-entry · Annex Arrival", exact: true }).waitFor();
    assert.equal(await arrival.getByRole("alert").count(), 0);
    await page.getByRole("button", { name: "Save scene" }).click();
    await page.waitForFunction(id => {
        const room = window.__files["scenes/main.scene"].entities.find(entity => entity.id === id);
        const link = room.children[1].components.find(component => component.type === "SceneTransition").props;
        return room.transform.pos.x === 8
            && room.children[0].components[0].props.spawnId === "foxglove-door"
            && link.targetScene === "scenes/annex.scene" && link.spawnPoint === "annex-entry";
    }, taverns[0].id);
    await page.reload();
    await page.getByText("neptune-inspector-smoke", { exact: true }).dblclick();
    await page.waitForFunction(() => window.__nativeCalls.some(call => call.command === "scan_project"));
    await page.getByText("Project", { exact: true }).click();
    await page.getByRole("treeitem", { name: "scenes, folder" }).click();
    await page.getByRole("gridcell", { name: "main.scene" }).dblclick();
    await page.getByText("Game View", { exact: true }).click();
    await page.getByTitle("Play", { exact: true }).click();
    const canvas = page.frameLocator('iframe[title="Game View"]').locator("#neptune-canvas");
    await canvas.click({ position: { x: 10, y: 10 } });
    const until = async (key, goal) => {
        await page.keyboard.down(key);
        try {
            await page.waitForFunction(({ axis, min, sceneId }) => {
                const current = document.querySelector('iframe[title="Game View"]')?.contentWindow?.game?.scene;
                if (sceneId) return current?.id === sceneId;
                const transform = current?.children?.find(entity => entity.id === "player")
                    ?.components?.find(component => component.constructor.name === "Transform");
                return transform?.position[axis] >= min;
            }, goal, { timeout: 12_000 });
        } finally {
            await page.keyboard.up(key);
        }
    };
    await until("ArrowRight", { axis: "x", min: 8 });
    await until("ArrowDown", { sceneId: "annex" });
    await until("ArrowRight", { sceneId: scene.id });
    const arrived = await page.evaluate(() => {
        const current = document.querySelector('iframe[title="Game View"]').contentWindow.game.scene;
        const transform = current.children.find(entity => entity.id === "player")
            .components.find(component => component.constructor.name === "Transform");
        return { x: transform.position.x, y: transform.position.y, rotation: transform.rotation };
    });
    assert.ok(Math.abs(arrived.x - 8) < 0.3, JSON.stringify(arrived));
    assert.equal(arrived.y, 5.75);
    assert.equal(arrived.rotation, -Math.PI / 2);
    assert.deepEqual(
        await page.evaluate(() => window.__nativeCalls.filter(call =>
            call.command === "read_file" && call.args.path.endsWith(".scene")).map(call => call.args.path)),
        ["scenes/annex.scene", "scenes/main.scene"]
    );
    await page.getByTitle("Stop", { exact: true }).click();
    // Change the saved return door externally. Preflight must read the saved graph, not Game View.
    const filesBeforeCheck = await page.evaluate(() => {
        const door = window.__files["scenes/annex.scene"].entities.find(entity => entity.id === "annex-return");
        door.components.find(component => component.type === "SceneTransition").props.targetScene = "scenes/Main.scene";
        return JSON.stringify(window.__files);
    });
    await page.getByRole("button", { name: "Check browser export" }).click();
    await page.getByRole("button", { name: "Run check" }).click();
    await page.getByRole("alert").filter({ hasText: /annex.scene.*annex-return.*Main.scene.*spelling and case/ }).waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(window.__files)), filesBeforeCheck);
    await page.evaluate(() => {
        const door = window.__files["scenes/annex.scene"].entities.find(entity => entity.id === "annex-return");
        door.components.find(component => component.type === "SceneTransition").props.targetScene = "scenes/main.scene";
        window.__files["scenes/annex.scene"].layers = [{ type: "tilemap", name: "Annex Floor", src: "maps/annex.map" }];
        window.__files["maps/Annex.map"] = { width: 1, height: 1, tileset: "assets/floor.png", data: [1] };
    });
    const beforeMapCheck = await page.evaluate(() => JSON.stringify(window.__files));
    await page.getByRole("button", { name: "Run check" }).click();
    await page.getByRole("alert").filter({ hasText: /annex\.scene.*Annex Floor.*maps\/annex\.map.*spelling and case/ }).waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(window.__files)), beforeMapCheck);
    await page.evaluate(() => {
        window.__files["scenes/annex.scene"].layers[0].src = "maps/Annex.map";
    });
    await page.getByRole("button", { name: "Run check" }).click();
    await page.getByRole("alert").filter({ hasText: /annex\.scene.*Annex Floor.*Annex\.map.*assets\/floor\.png.*spelling and case/ }).waitFor();
    await page.evaluate(() => {
        window.__files["scenes/annex.scene"].entities.push({
            id: "annex-sign", name: "Annex sign", transform: { pos: { x: 0, y: 0 } },
            components: [{ type: "Sprite", props: { path: "assets/floor.png" } }]
        });
    });
    await page.getByRole("button", { name: "Run check" }).click();
    await page.getByRole("alert").filter({ hasText: /annex\.scene.*Annex sign.*sprite image.*assets\/floor\.png.*spelling and case/ }).waitFor();
    const assetReport = await page.getByRole("alert").innerText();
    assert.match(assetReport, /2 asset issues:/);
    assert.match(assetReport, /Annex Floor[^\n]+tileset[^\n]+assets\/floor\.png[^\n]*\n[^\n]+Annex sign[^\n]+sprite image/);
    await page.evaluate(() => {
        window.__files["maps/Annex.map"].tileset = "assets/Floor.png";
        window.__files["scenes/main.scene"].layers = [{ type: "tilemap", src: "./maps/Annex.map" }];
        window.__files["scenes/annex.scene"].entities.at(-1).components[0].props.path = "assets/Floor.png";
        window.__nativeCalls.length = 0;
    });
    const afterMapRepair = await page.evaluate(() => JSON.stringify(window.__files));
    await page.getByRole("button", { name: "Run check" }).click();
    await page.getByRole("status").filter({ hasText: "Checked 2 reachable scenes" }).waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(window.__files)), afterMapRepair);
    const preflightCalls = await page.evaluate(() => window.__nativeCalls);
    assert.deepEqual(preflightCalls.filter(call => call.command === "read_scene").map(call => call.args.path), [
        "scenes/main.scene", "scenes/annex.scene"
    ]);
    assert.deepEqual(preflightCalls.filter(call => call.command === "read_file").map(call => call.args.path), [
        "maps/Annex.map"
    ], "shared map is read once per check");
    assert.ok(preflightCalls.every(call => !/write|export/.test(call.command)), JSON.stringify(preflightCalls));
    await page.getByRole("button", { name: "Close", exact: true }).click();
    assert.deepEqual(errors, [], `unexpected browser errors: ${errors.join("; ")}`);
});
