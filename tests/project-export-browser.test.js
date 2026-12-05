import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createPreviewServer } from '../scripts/serve.js';

async function serve(t, root) {
    const server = await createPreviewServer(root);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    return `http://127.0.0.1:${server.address().port}`;
}

test('Application names the missing scene and HTTP status before attempting to parse', async t => {
    const origin = await serve(t, fileURLToPath(new URL('../', import.meta.url)));
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.route('**/scene-load-fixture.html', route => route.fulfill({
        contentType: 'text/html', body: '<!doctype html><title>Scene Loader</title>'
    }));
    await page.goto(origin + '/scene-load-fixture.html');
    const result = await page.evaluate(async () => {
        const { application } = await import('/src/neptune.js');
        await application.loadScene({ id: 'previous', name: 'Previous', entities: [] });
        try {
            await application.loadScene('scenes/Missing Scene.scene');
            return null;
        } catch (error) {
            return { error: error.message, active: application.scene.id };
        }
    });
    assert.deepEqual(result, {
        error: 'Could not load scene scenes/Missing Scene.scene (HTTP 404)',
        active: 'previous'
    });
});

test('SHIP-01: Play runs an authored project and its compiled module from a standalone static host', { timeout: 40_000 }, async t => {
    const workspace = await mkdtemp(join(tmpdir(), 'neptune-generic-export-'));
    t.after(() => rm(workspace, { recursive: true, force: true }));
    const source = join(workspace, 'New Village');
    const host = join(workspace, 'host');
    const parent = join(host, 'collection');
    const output = join(parent, 'New Village');
    const scenePath = 'scenes/Town Square.scene';
    const imagePath = 'assets/Local Art/tree.png';
    const modulePath = 'scripts/player.js';
    const manifest = join(source, 'Village.npt');
    for (const dir of [join(source, 'scenes'), join(source, 'assets', 'Local Art'), join(source, 'scripts'), parent]) {
        await mkdir(dir, { recursive: true });
    }
    const project = { type: 'project', schemaVersion: 1, name: 'New Village', mainScene: scenePath, scenes: [] };
    await writeFile(manifest, JSON.stringify(project));
    const authoredScene = {
        type: 'scene', schemaVersion: 1, id: 'town-square', name: 'Town Square',
        entities: [{ name: 'Player', transform: { position: { x: 1, y: 1 } }, components: [
            { type: 'Sprite', props: { path: imagePath, width: 1, height: 1 } },
            { type: 'ProjectBehaviour', props: { module: modulePath, settings: {} } }
        ] }],
        layers: [{ type: 'object_layer', entities: [{ name: 'Decor', children: [{
            name: 'Wind chime', components: [{ type: 'ProjectBehaviour', props: { module: 'scripts/chime.js' } }]
        }] }] }]
    };
    await writeFile(join(source, scenePath), JSON.stringify(authoredScene));
    await copyFile(new URL('./test.png', import.meta.url), join(source, imagePath));
    await writeFile(join(source, 'scripts', 'movement.ts'), 'export const step: number = 2;');
    await writeFile(join(source, 'scripts', 'player.ts'), `
        import { step } from './movement.ts';
        export function create({ entity, engine }) {
            const position = entity.GetComponent(engine.Transform).position;
            return {
                start() { document.body.dataset.player = 'ready'; },
                update() {
                    if (engine.KeyboardInput.IsKeyPressed(68)) position.x += step;
                    document.body.dataset.playerX = String(position.x);
                }
            };
        }
    `);
    await writeFile(join(source, 'notes.txt'), 'Not part of the browser game');
    const run = (script, ...args) => execFileSync(process.execPath, [
        fileURLToPath(new URL('../scripts/' + script, import.meta.url)), ...args
    ], { stdio: 'pipe' });
    const exportGame = dir => run('export-project.mjs', manifest, dir);
    const assertNoExport = async (name, error) => {
        const target = join(parent, name);
        assert.throws(() => exportGame(target), e => e.status === 1 && error.test(e.stderr.toString()));
        await assert.rejects(access(target), { code: 'ENOENT' });
    };
    await assertNoExport('Uncompiled', /Town Square\.scene.*Player.*scripts\/player\.js.*not included/i);
    run('build-project-module.mjs', source, 'scripts/player.ts', modulePath);
    await writeFile(join(source, 'scripts', 'Chime.js'), 'export const create = () => ({});');
    await assertNoExport('Wrong module case', /Town Square\.scene.*Wind chime.*scripts\/chime\.js.*not included/i);
    await rm(join(source, 'scripts', 'Chime.js'));
    await writeFile(join(source, 'scripts', 'chime.js'), 'export const create = () => ({});');
    await writeFile(join(source, scenePath), JSON.stringify({ ...authoredScene, schemaVersion: 99 }));
    await assertNoExport('Incompatible scene', /Invalid Main Scene scenes\/Town Square\.scene: Unsupported scene schema version/i);
    await writeFile(join(source, scenePath), JSON.stringify(authoredScene));
    await writeFile(manifest, '{bad JSON');
    await assertNoExport('Bad manifest', /Invalid project manifest Village\.npt:/);
    await writeFile(manifest, JSON.stringify(project));
    exportGame(output);
    assert.deepEqual(await readFile(join(output, 'project.npt')), await readFile(manifest));
    const game = await readFile(join(output, 'game.js'));
    assert.throws(() => exportGame(output), e => e.status === 1 && /EEXIST/.test(e.stderr.toString()));
    assert.deepEqual(await readFile(join(output, 'game.js')), game);
    await writeFile(manifest, JSON.stringify({ ...project, mainScene: 'scenes/town Square.scene' }));
    assert.throws(() => exportGame(join(parent, 'Wrong case')), e => e.status === 1 && /check spelling and case/.test(e.stderr.toString()));

    const origin = await serve(t, host);
    const base = '/collection/New%20Village/';
    for (const absent of ['/src/neptune.js', base + 'notes.txt', base + 'scripts/player.ts', base + 'scripts/movement.ts']) {
        assert.equal((await fetch(origin + absent)).status, 404);
    }

    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const unexpected = [];
    page.on('pageerror', error => unexpected.push(error.message));
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol !== 'blob:' && (url.origin !== origin || !url.pathname.startsWith(base))) {
            unexpected.push(url.href);
        }
    });
    await page.goto(origin + base);
    const play = page.getByRole('button', { name: 'Play Game' });
    const savedManifest = await readFile(join(output, 'project.npt'));
    await writeFile(join(output, 'project.npt'), '{not json');
    await play.click();
    await page.getByText('Invalid project manifest project.npt:', { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => window.game.isRunning), false);
    await writeFile(join(output, 'project.npt'), savedManifest);

    const backup = join(workspace, 'scene-backup');
    await rename(join(output, scenePath), backup);
    await play.click();
    await page.getByText('Could not load scene scenes/Town Square.scene (HTTP 404)', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.game.isRunning), false);

    await rename(backup, join(output, scenePath));
    const sprite = page.waitForResponse(response => response.url() === origin + base + 'assets/Local%20Art/tree.png' && response.ok());
    const module = page.waitForResponse(response => response.url() === origin + base + modulePath && response.ok());
    await play.click();
    await Promise.all([sprite, module, page.locator('body[data-player="ready"]').waitFor({ state: 'attached' })]);
    assert.equal(await page.title(), 'New Village');
    assert.equal(await page.evaluate(() => window.game.scene.id), 'town-square');
    const startingX = Number(await page.locator('body').getAttribute('data-player-x'));
    assert.equal(startingX, 1);
    await page.keyboard.press('d');
    await page.waitForFunction(x => Number(document.body.dataset.playerX) === x + 2, startingX);
    assert.deepEqual(unexpected, []);
});
