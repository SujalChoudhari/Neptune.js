import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { test } from "node:test"
import vm from "node:vm"
import { buildSync } from "esbuild"
import { Entity } from "../../src/core/entity.js"
import { Scene } from "../../src/core/scene.js"
import { SceneManager } from "../../src/core/sceneManager.js"
import { Sprite } from "../../src/rendering/sprite.js"
import { Transform } from "../../src/components/transform.js"
import { Vector2 } from "../../src/math/vec2.js"
import { getPlayAction, readRuntimeState, runRuntimeControl, runtimeControlBridgeScript } from "../src/lib/runtimeControlBridge.mjs"
import { runtimeSelectionBridgeScript } from "../src/lib/runtimeSelectionBridge.mjs"
import { runtimeComponentBridgeScript } from "../src/lib/runtimeComponentBridge.mjs"
import { runtimeEntityBridgeScript } from "../src/lib/runtimeEntityBridge.mjs"
import { installProjectResourceBridge } from "../src/lib/projectResourceBridge.mjs"
import { runtimeConsoleBridgeScript } from "../src/lib/runtimeConsoleBridge.mjs"

test("Play resumes paused playback without starting a new session", () => {
    assert.deepEqual(getPlayAction(false, false), {
        type: "editor:play", payload: null, startsNewSession: true
    })
    assert.deepEqual(getPlayAction(true, true), {
        type: "editor:pause", payload: { paused: false }, startsNewSession: false
    })
})

test("invalid pause commands cannot pause or resume the running Game View", () => {
    const states = [];
    const game = {
        isRunning: true,
        isPaused: false,
        pause() { this.isPaused = true; },
        resume() { this.isPaused = false; }
    };
    const pause = payload => runRuntimeControl(game, "editor:pause", payload, state => states.push(state));
    assert.equal(pause({ paused: "false" }), false);
    assert.equal(game.isPaused, false);
    assert.deepEqual(states, []);
    assert.equal(pause({ paused: true }), true);
    assert.equal(game.isPaused, true);
    for (const payload of [null, {}, { paused: 0 }]) {
        assert.equal(pause(payload), false);
        assert.equal(game.isPaused, true);
    }
    assert.deepEqual(states, [{ isPlaying: true, isPaused: true }]);
    assert.equal(pause({ paused: false }), true);
    assert.equal(game.isPaused, false);
});

test("a delayed pause command cannot leave a stopped game paused on next Play", async () => {
    const previous = { document: globalThis.document, window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame }
    const elements = new Map()
    globalThis.document = {
        body: { appendChild(element) { elements.set(element.attributes.id, element) } },
        head: { appendChild() {} },
        getElementById(id) { return elements.get(id) || null },
        createElement
    }
    globalThis.window = { innerWidth: 640, innerHeight: 480, outerWidth: 640, outerHeight: 480, addEventListener() {}, removeEventListener() {} }
    globalThis.requestAnimationFrame = () => 1
    try {
        const { Application } = await import("../../src/core/application.js")
        const game = new Application()
        const states = []
        const control = (type, payload) => runRuntimeControl(game, type, payload, state => states.push(state))
        control("editor:play")
        control("editor:stop")
        assert.equal(control("editor:pause", { paused: true }), false)
        assert.equal(game.isPaused, false)
        control("editor:play")
        assert.deepEqual(states.at(-1), { isPlaying: true, isPaused: false })
    } finally {
        globalThis.document = previous.document
        globalThis.window = previous.window
        globalThis.requestAnimationFrame = previous.requestAnimationFrame
    }
})

test("GameContext Play resumes a paused game without clearing the console or restarting the layout", () => {
    const source = fs.readFileSync(path.resolve("triton/src/context/GameContext.tsx"), "utf8")
    const playSource = source.match(/    const play = \(\) => \{[\s\S]*?\n    \};(?=\n\n    const pause)/)?.[0]
    assert.ok(playSource, "exercise the actual GameContext play handler")
    const events = []
    const activities = []
    const messages = []
    const state = { isPlaying: true, isPaused: true }
    const play = vm.runInNewContext(`${playSource}; play`, {
        ...state,
        getPlayAction,
        setIsPlaying: value => { state.isPlaying = value },
        setIsPaused: value => { state.isPaused = value },
        notifyGame: (type, payload) => messages.push({ type, payload }),
        window: { dispatchEvent: event => events.push(event.type) },
        reportActivity: (message, type = 'info') => activities.push({ message, type }),
        Event: class { constructor(type) { this.type = type } }
    })
    play()
    assert.deepEqual(messages, [{ type: "editor:pause", payload: { paused: false } }])
    assert.deepEqual(events, [])
    assert.equal(state.isPaused, false)
    assert.deepEqual(activities, [], 'resuming a paused game is not a new play session')
    const startEvents = []
    const startActivities = []
    const startMessages = []
    const startState = { isPlaying: false, isPaused: false }
    const start = vm.runInNewContext(`${playSource}; play`, {
        ...startState,
        getPlayAction,
        setIsPlaying: value => { startState.isPlaying = value },
        setIsPaused: value => { startState.isPaused = value },
        notifyGame: (type, payload) => startMessages.push({ type, payload }),
        window: { dispatchEvent: event => startEvents.push(event.type) },
        reportActivity: (message, type = 'info') => startActivities.push({ message, type }),
        Event: class { constructor(type) { this.type = type } }
    })
    start()
    assert.deepEqual(startMessages, [{ type: "editor:play", payload: null }])
    assert.deepEqual(startEvents, ["editor:play"])
    assert.deepEqual(startActivities, [{ message: 'Play mode started', type: 'info' }])
    assert.equal(startState.isPlaying, true)
})

test("GameContext ignores malformed playback reports and Scene View cannot control the toolbar", () => {
    const source = fs.readFileSync("triton/src/context/GameContext.tsx", "utf8")
    const branch = source.match(/case 'game:state-update':[\s\S]*?break;/)?.[0]
    assert.ok(branch)
    const gameWindow = {}, sceneWindow = {}
    const state = { isPlaying: false, isPaused: false }
    const handle = (payload, source = gameWindow, projectSession = 2) => vm.runInNewContext(`switch ('game:state-update') { ${branch} }`, {
        payload, event: { source, data: { projectSession } }, readRuntimeState,
        projectSequence: { current: 2 },
        frames: [{ title: 'Game View', contentWindow: gameWindow }, { title: 'Scene View', contentWindow: sceneWindow }],
        document: { querySelector: () => ({ contentWindow: gameWindow }) },
        setIsPlaying: value => { state.isPlaying = value },
        setIsPaused: value => { state.isPaused = value }
    })
    for (const payload of [null, {}, { isPlaying: 'yes', isPaused: false }]) {
        assert.doesNotThrow(() => handle(payload))
        assert.deepEqual(state, { isPlaying: false, isPaused: false })
    }
    handle({ isPlaying: true, isPaused: true }, sceneWindow)
    assert.deepEqual(state, { isPlaying: false, isPaused: false })
    handle({ isPlaying: true, isPaused: true }, gameWindow, 1)
    assert.deepEqual(state, { isPlaying: false, isPaused: false }, 'old-project acknowledgements cannot restart the toolbar')
    handle({ isPlaying: true, isPaused: true })
    assert.deepEqual(state, { isPlaying: true, isPaused: true })
})

const context = {
    clearRect() {},
    fillRect() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {}
}

function createElement(tag) {
    return {
        tagName: tag,
        style: {},
        attributes: {},
        listeners: [],
        setAttribute(name, value) { this.attributes[name] = value },
        addEventListener(name) { this.listeners.push(name) },
        removeEventListener() {},
        appendChild() {},
        focus() {},
        remove() {},
        getContext() { return context }
    }
}

test("Application playback controls pause, stop, and restart one frame loop", async () => {
    const previous = {
        document: globalThis.document,
        window: globalThis.window,
        requestAnimationFrame: globalThis.requestAnimationFrame
    }
    const elements = new Map()
    const document = {
        body: { appendChild(element) { elements.set(element.attributes.id, element) } },
        head: { appendChild() {} },
        getElementById(id) { return elements.get(id) || null },
        createElement
    }
    const frameQueue = []
    globalThis.document = document
    globalThis.window = {
        innerWidth: 640,
        innerHeight: 480,
        outerWidth: 640,
        outerHeight: 480,
        addEventListener() {},
        removeEventListener() {}
    }
    globalThis.requestAnimationFrame = callback => {
        frameQueue.push(callback)
        return frameQueue.length
    }

    try {
        const { Application } = await import("../../src/core/application.js")
        const app = new Application()
        const reportedStates = []
        const sendControl = (type, payload) => runRuntimeControl(app, type, payload, state => reportedStates.push(state))
        assert.equal(app.isRunning, false)
        assert.equal(sendControl("editor:play"), true)
        assert.equal(sendControl("editor:play"), true)
        assert.equal(app.isRunning, true)
        assert.equal(frameQueue.length, 1)
        assert.equal(sendControl("editor:pause", { paused: true }), true)
        assert.equal(app.isPaused, true)
        assert.equal(sendControl("editor:pause", { paused: false }), true)
        assert.equal(app.isPaused, false)

        assert.equal(sendControl("editor:stop"), true)
        assert.equal(app.isRunning, false)
        const staleFrame = frameQueue.shift()
        staleFrame(16)
        assert.equal(frameQueue.length, 0)

        assert.equal(sendControl("editor:play"), true)
        assert.equal(app.isRunning, true)
        assert.equal(frameQueue.length, 1)
        // A rapid Stop/Play can precede the browser's delivery of the old RAF.
        const previousSessionFrame = frameQueue.shift()
        sendControl("editor:stop")
        sendControl("editor:play")
        const freshQueueLength = frameQueue.length
        previousSessionFrame(32)
        assert.equal(frameQueue.length, freshQueueLength, "old session must not fork a second animation loop")
        assert.equal(sendControl("editor:stop"), true)
        assert.deepEqual(reportedStates, [
            { isPlaying: true, isPaused: false },
            { isPlaying: true, isPaused: false },
            { isPlaying: true, isPaused: true },
            { isPlaying: true, isPaused: false },
            { isPlaying: false, isPaused: false },
            { isPlaying: true, isPaused: false },
            { isPlaying: false, isPaused: false },
            { isPlaying: true, isPaused: false },
            { isPlaying: false, isPaused: false }
        ])
    } finally {
        globalThis.document = previous.document
        globalThis.window = previous.window
        globalThis.requestAnimationFrame = previous.requestAnimationFrame
    }
})

test("EditorToolbar Play, Pause, and Stop buttons control the runtime Application", async () => {
    const previous = {
        document: globalThis.document,
        window: globalThis.window,
        requestAnimationFrame: globalThis.requestAnimationFrame
    }
    const elements = new Map()
    globalThis.document = {
        body: { appendChild(element) { elements.set(element.attributes.id, element) } },
        head: { appendChild() {} },
        getElementById(id) { return elements.get(id) || null },
        createElement
    }
    globalThis.window = {
        innerWidth: 640,
        innerHeight: 480,
        outerWidth: 640,
        outerHeight: 480,
        addEventListener() {},
        removeEventListener() {}
    }
    globalThis.requestAnimationFrame = () => 1

    try {
        const { Application } = await import("../../src/core/application.js")
        const app = new Application()
        const runtimeState = { isPlaying: false, isPaused: false }
        const controlMessages = []
        const send = (type, payload) => {
            controlMessages.push({ type, payload: payload ?? null })
            return runRuntimeControl(app, type, payload, state => Object.assign(runtimeState, state))
        }
        const sourcefile = path.resolve("triton/src/components/layout/EditorToolbar.tsx")
        const bundle = buildSync({
            bundle: true,
            external: ["react", "react/jsx-runtime", "@/components/library", "lucide-react", "@/components/dialogs/SettingsDialog", "@/components/dialogs/BrowserExportCheck", "@/context/FileSystemContext", "@/context/GameContext", "@/lib/utils"],
            format: "cjs",
            platform: "node",
            write: false,
            stdin: { contents: fs.readFileSync(sourcefile, "utf8"), loader: "tsx", sourcefile, resolveDir: path.dirname(sourcefile) }
        }).outputFiles[0].text
        const react = { createElement: (type, props, ...children) => ({ type, props: { ...(props || {}), children: children.length > 1 ? children : children[0] } }) }
        const modules = {
            react,
            "react/jsx-runtime": { jsx: react.createElement, jsxs: react.createElement },
            "@/components/library": { ThemedIconButton: "ThemedIconButton", useModal: () => ({ showModal() {} }) },
            "lucide-react": new Proxy({}, { get: (_target, name) => String(name) }),
            "@/components/dialogs/SettingsDialog": { SettingsModalContent: "SettingsModalContent" },
            "@/components/dialogs/BrowserExportCheck": { BrowserExportCheck: "BrowserExportCheck" },
            "@/context/FileSystemContext": { useFileSystem: () => ({ rootPath: "/project" }) },
            "@/context/GameContext": { useGameContext: () => ({
                play: () => {
                    const action = getPlayAction(runtimeState.isPlaying, runtimeState.isPaused)
                    return send(action.type, action.payload)
                },
                pause: () => send("editor:pause", { paused: !runtimeState.isPaused }),
                stop: () => send("editor:stop"),
                ...runtimeState,
                currentSceneName: "Main",
                markAsMainScene() {},
                mainScenePath: "scenes/main.scene",
                currentScenePath: "scenes/main.scene"
            }) },
            "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") }
        }
        const componentModule = { exports: {} }
        vm.runInNewContext(bundle, {
            module: componentModule,
            exports: componentModule.exports,
            React: react,
            require: specifier => {
                if (!(specifier in modules)) throw new Error(`Unexpected EditorToolbar import: ${specifier}`)
                return modules[specifier]
            }
        })
        const render = () => componentModule.exports.EditorToolbar()
        const findButton = (tree, title) => {
            const visit = node => {
                if (Array.isArray(node)) return node.map(visit).find(Boolean) || null
                if (!node || typeof node !== "object") return null
                if (node.type === "ThemedIconButton" && node.props?.title === title) return node
                return visit(node.props?.children)
            }
            return visit(tree)
        }

        assert.equal(findButton(render(), "Pause").props.disabled, true)
        assert.equal(findButton(render(), "Stop").props.disabled, true)
        assert.equal(findButton(render(), "Check browser export").props.disabled, false)
        findButton(render(), "Play").props.onClick()
        assert.equal(app.isRunning, true)
        assert.equal(findButton(render(), "Play").props.disabled, true)
        assert.equal(findButton(render(), "Pause").props.disabled, false)
        assert.equal(findButton(render(), "Check browser export").props.disabled, true)

        findButton(render(), "Pause").props.onClick()
        assert.equal(app.isPaused, true)
        findButton(render(), "Play").props.onClick()
        assert.equal(app.isPaused, false)
        findButton(render(), "Stop").props.onClick()
        assert.equal(app.isRunning, false)
        assert.deepEqual(runtimeState, { isPlaying: false, isPaused: false })
        assert.deepEqual(controlMessages, [
            { type: "editor:play", payload: null },
            { type: "editor:pause", payload: { paused: true } },
            { type: "editor:pause", payload: { paused: false } },
            { type: "editor:stop", payload: null }
        ])
    } finally {
        globalThis.document = previous.document
        globalThis.window = previous.window
        globalThis.requestAnimationFrame = previous.requestAnimationFrame
    }
})

test("Game View message bridge controls the real Application and forwards console/errors", async () => {
    const previous = {
        document: globalThis.document,
        window: globalThis.window,
        requestAnimationFrame: globalThis.requestAnimationFrame,
        Image: globalThis.Image
    }
    const elements = new Map()
    const document = {
        body: { appendChild(element) { elements.set(element.attributes.id, element) } },
        head: { appendChild() {} },
        getElementById(id) { return elements.get(id) || null },
        createElement
    }
    const frameQueue = []
    const listeners = new Map()
    const parentMessages = []
    const parent = { postMessage(message) { parentMessages.push(message) } }
    const fakeWindow = {
        innerWidth: 640,
        innerHeight: 480,
        outerWidth: 640,
        outerHeight: 480,
        document,
        parent,
        addEventListener(type, handler) {
            const handlers = listeners.get(type) || []
            handlers.push(handler)
            listeners.set(type, handlers)
        },
        removeEventListener() {},
        dispatchEvent(event) {
            for (const handler of listeners.get(event.type) || []) handler(event)
        }
    }
    const runtimeConsole = { log() {}, info() {}, warn() {}, error() {} }
    globalThis.document = document
    globalThis.window = fakeWindow
    globalThis.requestAnimationFrame = callback => {
        frameQueue.push(callback)
        return frameQueue.length
    }
    globalThis.Image = class {}

    try {
        const sourcefile = path.resolve("triton/src/components/panels/GameViewPanel.tsx")
        const external = [
            "react", "@tauri-apps/api/core", "virtual:neptune-runtime-url", "@/lib/projectResourceBridge.mjs?url",
            "@/lib/runtimeSelectionBridge.mjs", "@/lib/runtimeComponentBridge.mjs", "@/lib/runtimeConsoleBridge.mjs", "@/lib/runtimeControlBridge.mjs", "@/lib/runtimeEntityBridge.mjs"
        ]
        const bundle = buildSync({
            bundle: true,
            external,
            format: "cjs",
            platform: "node",
            write: false,
            stdin: { contents: fs.readFileSync(sourcefile, "utf8"), loader: "tsx", sourcefile, resolveDir: path.dirname(sourcefile) }
        }).outputFiles[0].text
        const react = {
            createElement: (type, props, ...children) => ({
                type,
                props: { ...(props || {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) }
            }),
            useEffect() {},
            useRef: () => ({ current: null })
        }
        const modules = {
            react,
            "@tauri-apps/api/core": { invoke: async () => null },
            "virtual:neptune-runtime-url": "/assets/neptune.js",
            "@/lib/projectResourceBridge.mjs?url": "/assets/projectResourceBridge.mjs",
            "@/lib/runtimeSelectionBridge.mjs": { runtimeSelectionBridgeScript },
            "@/lib/runtimeComponentBridge.mjs": { runtimeComponentBridgeScript },
            "@/lib/runtimeConsoleBridge.mjs": { runtimeConsoleBridgeScript },
            "@/lib/runtimeControlBridge.mjs": { runtimeControlBridgeScript },
            "@/lib/runtimeEntityBridge.mjs": { runtimeEntityBridgeScript }
        }
        const componentModule = { exports: {} }
        vm.runInNewContext(bundle, {
            module: componentModule,
            exports: componentModule.exports,
            React: react,
            window: { location: { href: "http://localhost:5173/editor" } },
            URL,
            require: specifier => {
                if (!(specifier in modules)) throw new Error(`Unexpected GameViewPanel import: ${specifier}`)
                return modules[specifier]
            }
        })
        const tree = componentModule.exports.GameViewPanel()
        const find = node => {
            if (Array.isArray(node)) return node.map(find).find(Boolean) || null
            if (!node || typeof node !== "object") return null
            if (node.type === "iframe") return node
            return find(node.props?.children)
        }
        const iframe = find(tree)
        assert.ok(iframe)
        let script = iframe.props.srcDoc.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1]
        assert.ok(script)
        script = script.replace(/^\s*import\s+\{\s*installProjectResourceBridge\s*\}\s+from\s+["'][^"']+["'];/m,
            "const installProjectResourceBridge = () => { const bridge = installActualProjectResourceBridge(window); const set = bridge.setScenePath; bridge.setScenePath = path => { resourcePaths.push(path); set(path); }; return bridge; };")
        script = script.replace(/import\(["'][^"']+["']\)\.then\(engine => \{[^\n]+\}\)\.catch\(\(error\) => \{[\s\S]*?\n\s*\}\);/, "wait();")
        assert.ok(!script.includes("import("), "test must exercise the embedded bridge without leaving dynamic imports")

        const { Application } = await import("../../src/core/application.js")
        const app = new Application()
        fakeWindow.game = app
        const { ComponentRegistry } = await import("../../src/core/componentRegistry.js")
        ComponentRegistry.register('Transform', Transform)
        const { Sprite } = await import("../../src/rendering/sprite.js")
        ComponentRegistry.register('Sprite', Sprite)
        fakeWindow.__neptuneEngineModule = { Entity, Transform, Vector2, ComponentRegistry }
        const resourcePaths = []
        elements.set("neptune-canvas", {
            width: 640,
            height: 480,
            getBoundingClientRect: () => ({ left: 10, top: 20, width: 640, height: 480 })
        })
        SceneManager.removeAllScenes()
        const scene = new Scene("Pointer selection smoke")
        scene.activeCamera = { screenToWorld: (x, y) => ({ x, y }), apply() {} }
        const hero = new Entity("Hero")
        hero.AddComponent(new Transform(new Vector2(1, 1)))
        hero.AddComponent(new Sprite("hero.png", 1, 1))
        scene.AddChild(hero)
        SceneManager.LoadScene(scene.id)
        vm.runInNewContext(script, {
            window: fakeWindow,
            document,
            console: runtimeConsole,
            Event: class { constructor(type) { this.type = type } },
            CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail } },
            Promise,
            requestAnimationFrame: globalThis.requestAnimationFrame,
            resourcePaths,
            installActualProjectResourceBridge: installProjectResourceBridge
        })
        const send = (type, payload, projectSession = 7) => {
            for (const handler of listeners.get("message") || []) handler({ source: parent, data: { type, payload, projectSession } })
        }
        send("editor:load-scene", { path: "scenes/broken.scn", data: { schemaVersion: 999, entities: [] } })
        await new Promise(resolve => setImmediate(resolve))
        assert.deepEqual(resourcePaths, ['scenes/broken.scn'])
        assert.ok(parentMessages.some(message => message.type === "editor:diagnostic"
            && message.payload.code === "GAME_SCENE_LOAD_ERROR"
            && message.payload.message.includes("Unsupported scene schema version '999'")
            && message.payload.source === "scenes/broken.scn"), "real scene loader failures must appear in editor diagnostics")
        const pointerDown = (clientX, clientY) => {
            for (const handler of listeners.get("pointerdown") || []) handler({
                target: elements.get("neptune-canvas"),
                button: 0,
                clientX,
                clientY
            })
        }
        pointerDown(74, 84)
        pointerDown(200, 200)
        const selections = parentMessages.filter(message => message.type === "game:selection-changed")
        assert.deepEqual(selections.map(message => Array.from(message.payload.ids)), [[hero.id], []])
        send("editor:update-component", { id: hero.id, component: "transform", data: { position: { x: 4, y: 5 } } })
        const transform = hero.GetComponent(Transform)
        assert.equal(transform.position instanceof Vector2, true, "inspector edits must retain runtime vector methods")
        transform.Translate(new Vector2(1, 2))
        assert.deepEqual([transform.position.x, transform.position.y], [5, 7])
        send("editor:update-component", { id: hero.id, component: "transform", data: { scale: { x: 2, y: 3 } } })
        assert.equal(transform.scale instanceof Vector2, true)
        transform.Scale(new Vector2(2, 2))
        assert.deepEqual([transform.scale.x, transform.scale.y], [4, 6])
        send("editor:create-entity", { id: "created-live", name: "Created Live", parentId: "root", components: [] })
        assert.ok(app.scene.children.some(entity => entity.id === "created-live"), "Game View must create hierarchy entities without reloading")
        assert.equal(app.isRunning, false)
        send("editor:play")
        assert.equal(app.isRunning, true)
        assert.equal(frameQueue.length, 1)
        assert.equal(parentMessages.findLast(message => message.type === 'game:state-update').projectSession, 7)
        send("editor:pause", { paused: true })
        assert.equal(app.isPaused, true)
        send("editor:play")
        assert.equal(app.isPaused, false)
        assert.equal(frameQueue.length, 1)
        send("editor:pause", { paused: true })
        assert.equal(app.isPaused, true)
        send("editor:pause", { paused: false })
        assert.equal(app.isPaused, false)
        transform.position.x = 99
        send("editor:stop")
        assert.equal(app.isRunning, false)
        frameQueue.shift()(16)
        assert.equal(frameQueue.length, 0)
        await new Promise(resolve => setImmediate(resolve))
        const restoredHero = app.scene.children.find(entity => entity.id === hero.id)
        assert.ok(restoredHero && restoredHero !== hero, "Stop must reinstantiate the immutable authored scene");
        assert.deepEqual([restoredHero.GetComponent(Transform).position.x, restoredHero.GetComponent(Transform).position.y], [5, 7]);
        assert.equal(hero.GetComponent(Transform), undefined, "the prior play-session entity must be destroyed");
        send("editor:play")
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(app.isRunning, true)
        send("editor:stop")
        await new Promise(resolve => setImmediate(resolve))

        const states = parentMessages.filter(message => message.type === "game:state-update").map(message => ({
            isPlaying: message.payload.isPlaying,
            isPaused: message.payload.isPaused
        }))
        assert.deepEqual(states, [
            { isPlaying: true, isPaused: false },
            { isPlaying: true, isPaused: true },
            { isPlaying: true, isPaused: false },
            { isPlaying: true, isPaused: true },
            { isPlaying: true, isPaused: false },
            { isPlaying: false, isPaused: false },
            { isPlaying: true, isPaused: false },
            { isPlaying: false, isPaused: false }
        ])

        // A remounted frame may still be loading when Stop reaches it. Its
        // deferred restore must not resurrect that already-ended session.
        const originalLoadScene = app.loadScene
        let finishLoad
        app.loadScene = () => new Promise(resolve => { finishLoad = resolve })
        send("editor:load-scene", { path: "scenes/slow.scene", data: {} })
        send("editor:restore-playback", { paused: true })
        send("editor:stop")
        finishLoad()
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(app.isRunning, false)
        assert.equal(app.isPaused, false)
        app.loadScene = originalLoadScene

        send("editor:load-scene", { data: { id: 'duplicate-scene', entities: [{ id: 'duplicate-entity', name: 'Duplicate' }] } })
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(app.scene.id, 'duplicate-scene', "data-only duplicate reload must reach the real Game View loader")

        send("editor:reset-project")
        assert.equal(app.scene, undefined, "project-reset message must clear the real Game View runtime")
        assert.equal(app.isRunning, false)
        assert.equal(resourcePaths.at(-1), '')

        runtimeConsole.warn("runtime warning")
        runtimeConsole.error("runtime failure")
        for (const handler of listeners.get("error") || []) handler({ message: "uncaught", filename: "game.js", error: new Error("uncaught") })
        for (const handler of listeners.get("unhandledrejection") || []) handler({ reason: "rejected promise" })
        for (const handler of listeners.get("unhandledrejection") || []) handler({ reason: { message: "structured rejection failure" } })
        assert.ok(parentMessages.some(message => message.type === "editor:log" && message.detail.type === "warn" && message.detail.message === "runtime warning"))
        assert.ok(parentMessages.some(message => message.type === "editor:log" && message.detail.type === "error" && message.detail.message === "runtime failure"))
        assert.ok(parentMessages.some(message => message.type === "editor:diagnostic" && message.payload.code === "GAME_RUNTIME_ERROR"))
        assert.ok(parentMessages.some(message => message.type === "editor:diagnostic" && message.payload.code === "GAME_UNHANDLED_REJECTION"))
        assert.ok(parentMessages.some(message => message.type === "editor:diagnostic" && message.payload.code === "GAME_UNHANDLED_REJECTION" && message.payload.message === "structured rejection failure"))
    } finally {
        globalThis.document = previous.document
        globalThis.window = previous.window
        globalThis.requestAnimationFrame = previous.requestAnimationFrame
        globalThis.Image = previous.Image
    }
})
