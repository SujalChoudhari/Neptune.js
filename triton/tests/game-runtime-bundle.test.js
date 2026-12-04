import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { createPreviewServer } from '../../scripts/serve.js';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The production Game View iframe must import a real bundled module URL.
// Vite's ?url on neptune.js inlines the unbundled source as a data: URL;
// its relative ./core/* imports cannot resolve from that URL.
test('production Triton includes its bundled Game View and a reusable standalone launcher kit', async t => {
    const options = { cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'pipe' };
    execFileSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)), '-b'], options);
    execFileSync(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), 'build'], options);
    const assets = join('triton', 'dist', 'assets');
    const index = readFileSync(join(assets, readdirSync(assets).find(name => /^index-.*\.js$/.test(name))), 'utf8');
    assert.match(index, /GAME_BOOT_ERROR/, 'Game View must be included in the production build');
    assert.equal(/data:text\/javascript;base64,[A-Za-z0-9+/]{200}/.test(index), false,
        'engine entry must not be an inline unbundled module with relative imports');
    assert.ok(readdirSync(assets).some(name => /^neptune-runtime-.*\.js$/.test(name)),
        'engine module must be bundled as a separate importable asset');

    const workspace = await mkdtemp(join(tmpdir(), 'neptune-triton-kit-'));
    t.after(() => rm(workspace, { recursive: true, force: true }));
    const source = join(workspace, 'Authored Project');
    const host = join(workspace, 'Static Host');
    const servedProject = join(host, 'My Game');
    await mkdir(join(source, 'scenes'), { recursive: true });
    await mkdir(join(servedProject, 'scenes'), { recursive: true });
    const manifest = join(source, 'Workshop.npt');
    const scenePath = 'scenes/Workshop Square.scene';
    await writeFile(manifest, JSON.stringify({
        type: 'project', schemaVersion: 1, name: 'Triton Workshop', mainScene: scenePath, scenes: []
    }));
    await writeFile(join(source, scenePath), JSON.stringify({
        type: 'scene', schemaVersion: 1, id: 'workshop-square', name: 'Workshop Square', entities: []
    }));
    const cliOutput = join(workspace, 'CLI Output');
    const repoFile = path => fileURLToPath(new URL('../../' + path, import.meta.url));
    execFileSync(process.execPath, [repoFile('scripts/export-project.mjs'), manifest, cliOutput], { stdio: 'pipe' });
    for (const file of ['index.html', 'game.js', 'LICENSE']) {
        const kitFile = repoFile('triton/dist/neptune-export/' + file);
        assert.deepEqual(readFileSync(kitFile), readFileSync(join(cliOutput, file)), file + ' differs from CLI output');
        await copyFile(kitFile, join(servedProject, file));
    }
    assert.deepEqual(readFileSync(join(servedProject, 'LICENSE')), readFileSync(repoFile('LICENSE')));
    await copyFile(manifest, join(servedProject, 'project.npt'));
    await copyFile(join(source, scenePath), join(servedProject, scenePath));

    const server = await createPreviewServer(host);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    let browser;
    try {
        browser = await chromium.launch();
        const page = await browser.newPage();
        const requests = [];
        page.on('request', request => requests.push(request.url()));
        await page.goto(origin + '/My%20Game/');
        await page.getByRole('button', { name: 'Play Game' }).click();
        await page.waitForFunction(() => window.game?.isRunning && window.game?.scene?.id === 'workshop-square');
        assert.equal(await page.title(), 'Triton Workshop');
        assert.equal(await page.locator('#neptune-canvas').isVisible(), true);
        assert.ok(requests.every(url => url.startsWith(origin + '/My%20Game/')), requests.join('\n'));
        assert.equal((await fetch(origin + '/src/neptune.js')).status, 404);
    } finally {
        try { await browser?.close(); }
        finally { await new Promise(resolve => server.close(resolve)); }
    }
});
