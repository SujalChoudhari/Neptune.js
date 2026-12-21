import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const helperPath = new URL("../src/ui/authoredUi.js", import.meta.url);
const sceneUi = { version: 1, elements: [
    { id: "middle", type: "panel", anchor: { x: "center", y: "center" }, x: 0, y: 0, width: 200, height: 80, background: "#25313b", zIndex: 2 },
    { id: "title", type: "text", anchor: { x: "center", y: "top" }, x: 0, y: 12, width: 120, height: 72, text: "LongUnbrokenQuestLabelThatMustWrap", zIndex: 3 },
    { id: "hidden", type: "panel", visible: false, width: 10, height: 10 },
    { id: "energy", type: "progress", text: "Energy", value: 3, max: 8, x: 8, y: 52 },
    { id: "objectives", type: "list", text: "Objectives", items: ["Find the lantern", "AnUnbrokenObjectiveThatMustWrap", "<b>Return</b>"], x: 8, y: 88, width: 130, height: 100 },
    { id: "empty", type: "list", text: "Completed", items: [], x: 8, y: 194 },
    { id: "action", type: "button", action: "start", text: "Start", x: 8, y: 8, width: 90, height: 30, zIndex: 4 }
] };

test("runtime authored UI and Scene View preview share anchor, stacking, visibility and capture behavior", async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
        await page.setContent("<!doctype html><html><body style='margin:0'><canvas></canvas></body></html>");
        let source = await fs.readFile(helperPath, "utf8");
        source = source.replace(/^export const /gm, "const ").replace(/^export function /gm, "function ");
        await page.addScriptTag({ content: `${source}\nwindow.authoredUI = { mountAuthoredUI, validateAuthoredUI };` });
        const sceneLayout = await page.evaluate(data => {
            window.uiMount = window.authoredUI.mountAuthoredUI(document.body, data, { mode: "scene-preview" });
            const panel = document.querySelector('[data-neptune-ui-id="middle"]');
            const title = document.querySelector('[data-neptune-ui-id="title"]');
            const button = document.querySelector('[data-neptune-ui-id="action"]');
            return {
                panel: panel.getBoundingClientRect().toJSON(), title: title.getBoundingClientRect().toJSON(),
                hidden: document.querySelector('[data-neptune-ui-id="hidden"]') === null,
                zIndex: getComputedStyle(title).zIndex,
                buttonDisabled: button.disabled,
                rootPointerEvents: getComputedStyle(document.querySelector('[data-neptune-authored-ui]')).pointerEvents
            };
        }, sceneUi);
        assert.equal(sceneLayout.panel.x, 350);
        assert.equal(sceneLayout.panel.y, 260);
        assert.equal(sceneLayout.title.x, 390);
        assert.equal(sceneLayout.title.y, 12);
        assert.equal(sceneLayout.hidden, true);
        assert.equal(sceneLayout.zIndex, "3");
        assert.equal(sceneLayout.buttonDisabled, true);
        assert.equal(sceneLayout.rootPointerEvents, "none");
        const longLabel = page.locator('[data-neptune-ui-id="title"]');
        assert.equal(await longLabel.evaluate(node => node.scrollWidth <= node.clientWidth), true, "unbroken text stays within its widget");
        const previewList = page.locator('[data-mode="scene-preview"]').getByRole("list", { name: "Objectives" });
        assert.deepEqual(await previewList.getByRole("listitem").allTextContents(), ["Find the lantern", "AnUnbrokenObjectiveThatMustWrap", "<b>Return</b>"]);
        assert.equal(await previewList.locator("b").count(), 0);
        const wrapped = previewList.getByRole("listitem").nth(1);
        assert.equal(await wrapped.evaluate(node => node.scrollWidth <= node.clientWidth &&
            node.getBoundingClientRect().height > node.previousElementSibling.getBoundingClientRect().height), true);
        assert.equal(await page.getByRole("list", { name: "Completed" }).getByRole("listitem").count(), 0);
        await page.setViewportSize({ width: 320, height: 240 });
        const bounds = await longLabel.boundingBox();
        assert.equal(bounds.x, 100);
        assert.equal(await longLabel.locator("span").evaluate(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return new Set(Array.from(range.getClientRects(), rect => rect.y)).size > 1;
        }), true, "long labels visibly wrap in a narrow preview");
        const previewBar = page.locator('[data-mode="scene-preview"]').getByRole('progressbar', { name: 'Energy' });
        assert.deepEqual(await previewBar.evaluate(node => [node.value, node.max]), [3, 8]);
        assert.equal(await page.evaluate(() => window.uiMount.setProgress('energy', 5)), false);

        await page.setViewportSize({ width: 1200, height: 800 });
        const resized = await page.locator('[data-neptune-ui-id="middle"]').boundingBox();
        assert.equal(resized.x, 500);
        assert.equal(resized.y, 360);

        const gameLayout = await page.evaluate(data => {
            window.gameUi = window.authoredUI.mountAuthoredUI(document.body, data, { mode: "game" });
            const panel = document.querySelector('[data-neptune-ui-id="middle"]');
            return { x: panel.getBoundingClientRect().x, y: panel.getBoundingClientRect().y,
                rootPointerEvents: getComputedStyle(document.querySelectorAll('[data-neptune-authored-ui]')[1]).pointerEvents,
                buttonPointerEvents: getComputedStyle(document.querySelectorAll('button')[1]).pointerEvents };
        }, sceneUi);
        assert.deepEqual(await page.locator('[data-mode="game"]').getByRole("list", { name: "Objectives" }).getByRole("listitem").allTextContents(),
            await previewList.getByRole("listitem").allTextContents());
        assert.equal(gameLayout.x, resized.x);
        assert.equal(gameLayout.y, resized.y);
        assert.equal(gameLayout.rootPointerEvents, "none");
        assert.equal(gameLayout.buttonPointerEvents, "auto");
        await page.evaluate(() => {
            window.uiActions = [];
            document.body.addEventListener('neptune:ui-action', event => window.uiActions.push(event.detail.action));
        });
        await page.locator('[data-neptune-authored-ui][data-mode="game"] button').click();
        assert.deepEqual(await page.evaluate(() => window.uiActions), ['start']);
        await page.evaluate(() => {
            window.gameUi.setCapture(true);
            window.gameUi.setCapture(false);
            document.body.tabIndex = -1;
            document.body.focus();
        });
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('[data-neptune-authored-ui][data-mode="game"] button').evaluate(node => node === document.activeElement), true);
        await page.keyboard.press('Enter');
        assert.deepEqual(await page.evaluate(() => window.uiActions), ['start', 'start']);
        const gameBar = page.locator('[data-mode="game"]').getByRole('progressbar', { name: 'Energy' });
        assert.deepEqual(await page.evaluate(() => [
            window.gameUi.setProgress('energy', 5),
            window.gameUi.setProgress('energy', 9),
            window.gameUi.setProgress('action', 1)
        ]), [true, false, false]);
        assert.deepEqual(await gameBar.evaluate(node => [node.value, node.max]), [5, 8]);
        assert.equal(await previewBar.evaluate(node => node.value), 3);

        assert.equal(await page.evaluate(() => { window.uiMount.setCapture(true); return window.uiMount.captureInput; }), true);
        assert.equal(await page.locator('[data-neptune-authored-ui]').first().evaluate(node => getComputedStyle(node).pointerEvents), "auto");
        await page.evaluate(() => { window.gameUi.dispose(); window.uiMount.dispose(); });
        assert.equal(await page.locator('[data-neptune-authored-ui]').count(), 0);
        assert.equal(await page.evaluate(() => window.gameUi.setProgress("energy", 2)), false);
        const captureAfterOutOfOrderDisposal = await page.evaluate(data => {
            const first = window.authoredUI.mountAuthoredUI(document.body, data, { captureInput: true });
            const second = window.authoredUI.mountAuthoredUI(document.body, data);
            first.dispose();
            const third = window.authoredUI.mountAuthoredUI(document.body, data, { captureInput: true });
            second.dispose();
            const active = document.body.dataset.neptuneUiCapture;
            third.dispose();
            return { active, final: document.body.dataset.neptuneUiCapture };
        }, sceneUi);
        assert.deepEqual(captureAfterOutOfOrderDisposal, { active: 'captured', final: 'off' });
    } finally {
        await browser.close();
    }
});

test("opt-in HUD widths fit the host while anchors and legacy widths stay put", async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
        await page.setContent("<body style='margin:0'><div id='hud' style='position:relative;width:100%;height:100%'></div></body>");
        const source = (await fs.readFile(helperPath, "utf8")).replace(/^export (const|function) /gm, "$1 ");
        await page.addScriptTag({ content: source + "\nwindow.mountHUD = mountAuthoredUI; window.validateHUD = validateAuthoredUI;" });
        await page.evaluate(() => {
            const data = { version: 1, elements: [
                { id: "left", type: "list", text: "Objectives", items: ["A long objective that needs room"], width: 400, x: 12, fitWidth: true },
                { id: "right", type: "text", text: "Right", width: 400, x: 12, anchor: { x: "right", y: "top" }, fitWidth: true },
                { id: "center", type: "button", text: "Center", width: 400, x: -30, anchor: { x: "center", y: "top" }, fitWidth: true },
                { id: "legacy", type: "panel", width: 400, x: 12 }
            ] };
            window.preview = window.mountHUD(document.querySelector("#hud"), data, { mode: "scene-preview" });
            window.hudData = data;
        });
        const loc = id => page.locator(`[data-neptune-ui-id="${id}"]`);
        const extent = async id => {
            const {x, width} = await loc(id).boundingBox();
            return [x, width];
        };
        assert.deepEqual(await extent("left"), [12, 308]);
        assert.deepEqual(await extent("right"), [0, 308]);
        assert.deepEqual(await extent("center"), [0, 260]);
        assert.deepEqual(await extent("legacy"), [12, 400]);
        await page.setViewportSize({ width: 900, height: 240 });
        assert.deepEqual(await extent("left"), [12, 400]);
        assert.deepEqual(await extent("right"), [488, 400]);
        assert.deepEqual(await extent("center"), [220, 400]);
        assert.equal(await page.evaluate(() => window.validateHUD(hudData).elements[0].fitWidth), true);
        await assert.rejects(page.evaluate(() => window.validateHUD({ version: 1, elements: [{ id: "bad", type: "panel", fitWidth: "yes" }] })), /fitWidth/);
        const capture = await page.evaluate(() => {
            const before = preview.captureInput;
            preview.setCapture(true);
            const during = preview.captureInput;
            preview.setCapture(false);
            return [before, during, preview.captureInput];
        });
        assert.deepEqual(capture, [false, true, false]);
    } finally {
        await browser.close();
    }
});
