import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createPreviewServer } from '../scripts/serve.js';

test('SHIP-01: exported Emberfall runs both routes from an independent static folder', { timeout: 45_000 }, async t => {
    const host = await mkdtemp(join(tmpdir(), 'neptune-export-host-'));
    t.after(() => rm(host, { recursive: true, force: true }));
    const parent = join(host, 'games');
    const output = join(parent, 'Emberfall Preview');
    await mkdir(parent);
    const command = fileURLToPath(new URL('../scripts/export-emberfall.mjs', import.meta.url));
    const exportSample = () => execFileSync(process.execPath, [command, output], { stdio: 'pipe' });
    exportSample();
    assert.deepEqual((await readdir(output)).sort(), [
        'LICENSE', 'adventure.css', 'adventure.html', 'adventure.js', 'assets',
        'index.html', 'main.js', 'project.npt', 'scenes', 'scripts',
    ]);
    const previous = await readFile(join(output, 'adventure.js'));
    assert.throws(exportSample, error => error.status === 1 && /EEXIST/.test(error.stderr.toString()));
    assert.deepEqual(await readFile(join(output, 'adventure.js')), previous);

    const server = await createPreviewServer(host);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const base = '/games/Emberfall%20Preview/';
    assert.equal((await fetch(origin + '/src/neptune.js')).status, 404, 'host exposes the export, not the checkout');
    assert.equal((await fetch(origin + base + 'scenes/missing.scene')).status, 404);

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1100, height: 740 } });
    const errors = [];
    const assets = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
        const url = new URL(response.url());
        if (url.protocol === 'blob:' || url.protocol === 'data:') return;
        if (url.pathname === '/favicon.ico') return;
        if (url.origin !== origin || !url.pathname.startsWith(base) || !response.ok()) {
            errors.push(`${response.status()} ${url.href}`);
        }
        assets.add(url.pathname.slice(base.length));
    });

    await page.goto(origin + base + 'adventure.html?practice=1');
    await page.getByRole('button', { name: 'Begin journey' }).click();
    await page.locator('#emberfall-hud').waitFor();
    await page.keyboard.down('d');
    await page.waitForTimeout(500);
    await page.keyboard.up('d');
    await page.keyboard.press('e');
    await page.getByText(/Mira: “Take my spark/).waitFor();
    await page.keyboard.press('o');
    await page.getByText('Journey saved at the last lantern.').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('Journey restored.').waitFor();
    assert.ok(assets.has('scripts/adventure-game.js'));
    assert.ok([...assets].some(asset => asset.startsWith('assets/') && asset.endsWith('.png')));

    await page.goto(origin + base + 'adventure.html');
    await page.getByRole('button', { name: 'Begin journey' }).click();
    await page.locator('#emberfall-hud').waitFor();
    assert.ok(assets.has('scenes/expedition.scene'));

    await page.goto(origin + base + 'index.html');
    await page.getByRole('button', { name: 'Play Game' }).click();
    await page.waitForFunction(() => window.game?.scene?.children?.filter(entity => entity.gameplay).length === 4);
    await page.locator('#emberfall-hud').waitFor();
    assert.ok(assets.has('scenes/ruins.scene'));
    assert.ok(assets.has('scripts/game.js'));
    assert.deepEqual(errors, []);
});
