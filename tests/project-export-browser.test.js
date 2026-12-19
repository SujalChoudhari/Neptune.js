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
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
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
        ui: { version: 1, elements: [{ id: 'lantern', type: 'progress', text: 'Lantern charge', value: 1, max: 5 },
            { id: 'quests', type: 'list', text: 'Village objectives', items: ['Light the lantern', 'Return'], x: 12, y: 40, width: 480, height: 72, fitWidth: true }] },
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
                    if (engine.KeyboardInput.IsKeyPressed(68)) {
                        position.x += step;
                        window.game.setAuthoredProgress('lantern', position.x);
                    }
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
    const objectives = page.getByRole('list', { name: 'Village objectives' });
    assert.deepEqual(await objectives.getByRole('listitem').allTextContents(), ['Light the lantern', 'Return']);
    await page.setViewportSize({ width: 320, height: 540 });
    const fitted = await objectives.boundingBox();
    assert.deepEqual([fitted.x, fitted.width], [12, 308]);
    const savedObjectives = await page.evaluate(() => window.game.scene.serialize().ui.elements[1]);
    assert.equal(savedObjectives.fitWidth, true);
    assert.equal(savedObjectives.width, 480);
    const bar = page.getByRole('progressbar', { name: 'Lantern charge' });
    assert.deepEqual(await bar.evaluate(node => [node.value, node.max]), [1, 5]);
    await page.keyboard.press('d');
    await page.waitForFunction(x => Number(document.body.dataset.playerX) === x + 2, startingX);
    assert.equal(await bar.evaluate(node => node.value), 3);
    assert.equal(await page.evaluate(() => window.game.scene.serialize().ui.elements[0].value), 1);
    assert.deepEqual(unexpected, []);
});

test('SHIP-01: linked scenes preflight before writing and playable exports traverse both ways', { timeout: 40_000 }, async t => {
    const workspace = await mkdtemp(join(tmpdir(), 'neptune-linked-export-'));
    t.after(() => rm(workspace, { recursive: true, force: true }));
    const root = join(workspace, 'source');
    const host = join(workspace, 'host');
    const output = join(host, 'My Village');
    const main = 'scenes/Main.scene';
    const annex = 'scenes/Interior/Foxglove Annex.scene';
    const floor = 'maps/Interior/Foxglove Floor.map';
    const floorUrl = './maps/Interior/Foxglove%20Floor.map';
    const tilesetUrl = './assets/Town%20Floor.png';
    const map = tileset => ({ width: 1, height: 1, tileSize: 32, columns: 6, tileset, data: [1] });
    for (const folder of ['scenes/Interior', 'maps/Interior', 'assets', 'scripts']) {
        await mkdir(join(root, folder), { recursive: true });
    }
    await mkdir(host);
    await copyFile(new URL('../examples/emberfall/assets/wanderer-rest.png', import.meta.url), join(root, 'assets/Town Floor.png'));
    await copyFile(join(root, 'assets/Town Floor.png'), join(root, 'assets/Annex Lamp.png'));
    await writeFile(join(root, floor), JSON.stringify(map(tilesetUrl)));
    const manifest = join(root, 'Village.npt');
    await writeFile(manifest, JSON.stringify({ type: 'project', schemaVersion: 1, name: 'My Village', mainScene: main, scenes: [] }));
    function fixtures() {
        const transform = (x, y) => ({ pos: { x, y } });
        const position = (id, x, y, components = [], children = []) => ({ id, name: id, transform: transform(x, y), components, children });
        const marker = (entity, id, x, y) => position(entity, x, y, [{ type: 'SpawnPoint', props: { spawnId: id, facing: 'right' } }]);
        const door = (name, x, y, targetScene, spawnPoint) => position(name, x, y, [
            { type: 'TriggerCollider', props: { width: 0.5, height: 1, offsetY: -0.5 } },
            { type: 'SceneTransition', props: { targetScene, spawnPoint, trigger: 'enter' } }
        ]);
        const square = { type: 'scene', schemaVersion: 1, id: 'square', name: 'Square', entities: [
            position('player', 1, 2, [{ type: 'ProjectBehaviour', props: { module: 'scripts/walker.js' } }]),
            marker('return-marker', 'square-start', 1, 2),
            door('Annex door', 2, 2, annex, 'annex-start'),
            { ...door('Draft door', 8, 8, 'scenes/Draft.scene', ''), active: false }
        ] };
        const room = { type: 'scene', schemaVersion: 1, id: 'annex', name: 'Annex', layers: [{
            type: 'object_layer', entities: [
                position('doorway', 3, 3, [], [marker('annex-marker', 'annex-start', 1, 0)]),
                door('Square door', 5, 3, main, 'square-start'),
                position('Annex lantern', 8, 8, [{ type: 'ProjectBehaviour', props: { module: 'scripts/lamp.js' } }])
            ]
        }] };
        return { square, room };
    }
    const save = (path, scene) => writeFile(join(root, path), JSON.stringify(scene));
    const run = dir => execFileSync(process.execPath, [
        fileURLToPath(new URL('../scripts/export-project.mjs', import.meta.url)), manifest, dir
    ], { stdio: 'pipe' });
    const noExport = async (name, diagnostic) => {
        const invalid = join(host, name);
        assert.throws(() => run(invalid), e => e.status === 1 && diagnostic.test(e.stderr.toString()));
        await assert.rejects(access(invalid), { code: 'ENOENT' });
    };
    const { square, room } = fixtures();
    await save(main, square);
    await writeFile(join(root, 'scripts/walker.js'), `
        export function create({ entity, engine }) {
            const move = new engine.Nereid.TopDownController({ speed: 3 });
            entity.AddComponent(move);
            return { update(dt) { move.move({ x: Number(engine.KeyboardInput.IsKeyDown(39)), y: 0 }, dt); } };
        }
    `);
    await noExport('Missing destination', /Main\.scene.*Annex door.*Foxglove Annex\.scene.*not included/i);
    await save(annex, room);
    await noExport('Missing destination module', /Foxglove Annex\.scene.*Annex lantern.*scripts\/lamp\.js.*not included/i);
    await writeFile(join(root, 'scripts/lamp.js'), 'export const create = () => ({});');
    const objects = room.layers[0].entities;
    objects[0].components.push(null);
    await save(annex, room);
    await noExport('Malformed linked component', /Invalid linked scene.*Foxglove Annex.*invalid component/i);
    objects[0].components.pop();
    objects[0].active = false;
    await save(annex, room);
    await noExport('Inactive marker', /Main\.scene.*Annex door.*annex-start.*inactive/i);
    objects[0].active = true;
    const child = objects[0].children[0];
    const transform = child.transform;
    delete child.transform;
    await save(annex, room);
    await noExport('Transformless entry', /Main\.scene.*Annex door.*annex-start.*no Transform/i);
    child.transform = transform;
    objects.push({ ...child, id: 'duplicate' });
    await save(annex, room);
    await noExport('Duplicate marker', /Main\.scene.*Annex door.*annex-start.*ambiguous/i);
    objects.pop();
    const link = square.entities[2].components[1].props;
    link.targetScene = main;
    await save(main, square);
    await noExport('Same scene', /Main\.scene.*Annex door.*cannot target its own scene/i);
    link.targetScene = 'scenes/Interior/foxglove Annex.scene';
    await save(main, square);
    await noExport('Wrong destination case', /Main\.scene.*Annex door.*not included.*check spelling and case/i);
    link.targetScene = annex;
    await save(main, square);
    await save(annex, { ...room, id: undefined });
    await noExport('No saved scene ID', /Annex door.*Foxglove Annex\.scene.*needs a saved scene ID/i);
    await save(annex, { ...room, id: square.id });
    await noExport('Duplicate scene id', /Foxglove Annex\.scene.*duplicate scene id.*square/i);
    await save(annex, room);
    const floorLayer = { type: 'tilemap', name: 'Annex Floor', src: 'maps/Interior/foxglove Floor.map' };
    room.layers.push(floorLayer);
    await save(annex, room);
    await noExport('Wrong tilemap case', /Foxglove Annex\.scene.*layers\[1\].*Annex Floor.*maps\/Interior\/foxglove Floor\.map.*spelling and case/);
    floorLayer.src = { type: 'tilemap', path: 'Maps/Interior/Foxglove Floor.map' };
    await save(annex, room);
    await noExport('Wrong tilemap directory case', /Foxglove Annex\.scene.*Annex Floor.*Maps\/Interior\/Foxglove Floor\.map.*not included/);
    floorLayer.src = { type: 'tilemap', path: floorUrl };
    await save(annex, room);
    await writeFile(join(root, floor), JSON.stringify(map('./assets/town%20Floor.png')));
    await noExport('Wrong tileset case', /Foxglove Annex\.scene.*Annex Floor.*Foxglove Floor\.map.*town%20Floor\.png.*spelling and case/);
    await writeFile(join(root, floor), '{invalid');
    await noExport('Invalid map JSON', /Foxglove Annex\.scene.*Annex Floor.*Foxglove Floor\.map.*JSON/);
    await writeFile(join(root, floor), ' '.repeat(8 * 1024 * 1024 + 1));
    await noExport('Oversize map', /Foxglove Annex\.scene.*Annex Floor.*Foxglove Floor\.map.*8 MiB/);
    await writeFile(join(root, floor), JSON.stringify(map({ type: 'tileset', path: tilesetUrl })));
    const lamp = {
        type: 'Sprite', props: { texture: { type: 'sprite', path: './assets/annex%20Lamp.png' } }
    };
    objects[0].children.push({
        id: 'lamp-sign', name: 'Lamp sign', transform: { pos: { x: 0, y: 0 } }, components: [lamp]
    });
    await save(annex, room);
    await noExport('Wrong sprite case', /Foxglove Annex\.scene.*Lamp sign.*sprite image.*annex%20Lamp\.png.*spelling and case/);
    floorLayer.src = 'maps/Interior/Missing.map';
    await save(annex, room);
    await noExport('Multiple missing assets', /2 asset issues:\s*[^\n]*Annex Floor.*Missing\.map[^\n]*\n[^\n]*Lamp sign.*annex%20Lamp\.png/);
    floorLayer.src = { type: 'tilemap', path: floorUrl };
    await writeFile(join(root, 'assets/Not An Image.json'), '{}');
    lamp.props.texture.path = './assets/Not%20An%20Image.json';
    await save(annex, room);
    await noExport('Non-image Sprite target', /Lamp sign.*sprite image.*Not%20An%20Image\.json.*file type/);
    lamp.props.texture.path = './assets/Annex%20Lamp.png';
    square.layers = [{ type: 'tilemap', src: floor }];
    await save(main, square);
    await save(annex, room);
    await save('scenes/Draft.scene', {
        type: 'scene', id: 'draft', layers: [{ type: 'tilemap', src: 'maps/unfinished.map' }]
    });
    run(output);
    await rm(root, { recursive: true });

    const origin = await serve(t, host);
    const base = '/My%20Village/';
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    const seen = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol !== 'blob:') seen.push(url.pathname);
    });
    await page.goto(origin + base);
    await page.getByRole('button', { name: 'Play Game' }).click();
    const read = () => page.evaluate(() => {
        const scene = window.game.scene;
        const player = scene.children.find(entity => entity.id === 'player');
        const transform = player?.components.find(component => component.constructor.name === 'Transform');
        return { id: scene.id, x: transform?.position.x, y: transform?.position.y };
    });
    async function walkTo(id) {
        await page.keyboard.down('ArrowRight');
        try { await page.waitForFunction(expected => window.game.scene?.id === expected, id); }
        finally { await page.keyboard.up('ArrowRight'); }
    }
    await page.waitForFunction(() => window.game.scene?.id === 'square');
    assert.deepEqual(await read(), { id: 'square', x: 1, y: 2 });
    const tile = source => page.evaluate(key => window.game.scene.navigationTilemaps.get(key)?.data[0], source);
    assert.equal(await tile(floor), 0, 'main scene loaded its plain path tilemap');
    const lampImage = page.waitForResponse(response =>
        response.url() === origin + base + 'assets/Annex%20Lamp.png' && response.ok());
    await walkTo('annex');
    await lampImage;
    assert.equal(await tile(floorUrl), 0, 'annex loaded the object reference and registered its tile data');
    await page.waitForFunction(key => {
        const tileset = window.game.scene.navigationTilemaps.get(key)?.tileset;
        return tileset?.loaded && tileset.image.naturalWidth > 0;
    }, floorUrl);
    const arrival = await read();
    assert.equal(arrival.y, 3);
    assert.ok(arrival.x >= 4 && arrival.x < 4.4);
    await walkTo('square');
    const returned = await read();
    assert.equal(returned.y, 2);
    assert.ok(returned.x >= 1 && returned.x < 1.4);
    assert.ok(seen.includes(base + 'scenes/Interior/Foxglove%20Annex.scene'));
    assert.ok(seen.includes(base + 'maps/Interior/Foxglove%20Floor.map'));
    assert.ok(seen.includes(base + 'assets/Town%20Floor.png'));
    assert.ok(!seen.some(pathname => pathname.includes('object%20Object')), 'object tileset references must not cause a stray request');
    assert.ok(seen.every(pathname => pathname.startsWith(base)), `no request outside the isolated static game: ${seen}`);
    assert.deepEqual(errors, []);
});

test('asset preflight caps displayed issues and still counts omitted references', async () => {
    const { preflightBrowserExport } = await import('../scripts/project-export-preflight.mjs');
    const main = 'scenes/Test.scene';
    const scene = {
        type: 'scene', schemaVersion: 1, id: 'main',
        entities: Array.from({ length: 21 }, (_, index) => ({
            id: `e-${index}`, name: `Sign ${index}`,
            components: [{ type: 'Sprite', props: { path: `assets/image-${index}.png` } }]
        }))
    };
    await assert.rejects(
        preflightBrowserExport(main, new Set([main]), async () => scene),
        ({ message }) => message.split('\n').length === 22 &&
            /21 asset issues/.test(message) && /Sign 19/.test(message) &&
            !/Sign 20/.test(message) && /1 more asset issue\./.test(message)
    );
});

test('preflight stops cleanly when the reachable scene budget is exhausted', async t => {
    const workspace = await mkdtemp(join(tmpdir(), 'neptune-export-limit-'));
    t.after(() => rm(workspace, { recursive: true, force: true }));
    const source = join(workspace, 'source');
    await mkdir(join(source, 'scenes'), { recursive: true });
    const manifest = join(source, 'Game.npt');
    const output = join(workspace, 'site');
    const scenePath = index => `scenes/room-${index}.scene`;
    await writeFile(manifest, JSON.stringify({ type: 'project', schemaVersion: 1, mainScene: scenePath(0) }));
    for (let i = 0; i <= 256; i++) {
        const entities = i < 256 ? [{ name: 'Next room', components: [
            { type: 'SceneTransition', props: { targetScene: scenePath(i + 1) } }
        ] }] : [];
        await writeFile(join(source, scenePath(i)), JSON.stringify({ type: 'scene', schemaVersion: 1, id: i, entities }));
    }
    assert.throws(() => execFileSync(process.execPath, [
        fileURLToPath(new URL('../scripts/export-project.mjs', import.meta.url)), manifest, output
    ], { stdio: 'pipe' }), error =>
        error.status === 1 && /room-255\.scene.*Next room.*more than 256 scenes.*room-256\.scene/.test(error.stderr.toString()));
    await assert.rejects(access(output), { code: 'ENOENT' });
});
