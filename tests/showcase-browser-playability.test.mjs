import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createPreviewServer } from '../scripts/serve.js';

test('Development fixture: the systems showcase still exercises the engine in Chromium', async () => {
  const server = await createPreviewServer(fileURLToPath(new URL('../', import.meta.url)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  try {
    // The public docs no longer embed the developer-only fixture.
    await page.goto(`http://127.0.0.1:${port}/examples/showcase/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas#showcase-canvas', { timeout: 5000 });

    // 2. Verify Canvas loop is ticking
    await page.waitForTimeout(1000);
    const fps = await page.$eval('#fps-display', el => parseInt(el.textContent, 10));
    assert.ok(!isNaN(fps) && fps > 20, `FPS should be running smoothly (>20), got ${fps}`);

    // 3. Verify Player HUD
    const hp = await page.$eval('#hp-text', el => el.textContent);
    assert.equal(hp, '100/100', 'Player starts with 100/100 HP');

    // 4. Test Player Movement Keys
    await page.focus('canvas#showcase-canvas');
    await page.keyboard.press('KeyD');
    await page.keyboard.press('KeyS');
    await page.waitForTimeout(100);

    // 5. Test Ability Keys and Buttons
    await page.keyboard.press('Digit1'); // Fireball
    await page.waitForTimeout(100);
    await page.click('#btn-ability-2'); // Frost Nova
    await page.waitForTimeout(100);
    await page.click('#btn-ability-3'); // Heal Surge
    await page.waitForTimeout(100);

    // 6. Test Cellular Tool Painting
    await page.click('button.tool-btn[data-tool="water"]');
    await page.click('canvas#showcase-canvas', { position: { x: 200, y: 200 } });
    await page.waitForTimeout(100);

    // 7. Test Tab switching across all 6 panels
    const tabs = ['tab-sched-fac', 'tab-nav-phys', 'tab-rpg', 'tab-story', 'tab-audio-save', 'tab-sim-ai'];
    for (const tab of tabs) {
      await page.click(`.tab-btn[data-tab="${tab}"]`);
      const isActive = await page.$eval(`#${tab}`, el => el.classList.contains('active'));
      assert.ok(isActive, `Tab panel #${tab} must be active`);
    }

    // 8. Test Save Engine and Corrupt Recovery
    await page.click('.tab-btn[data-tab="tab-audio-save"]');
    await page.click('#btn-save-game');
    await page.waitForTimeout(100);
    const saveStatus = await page.$eval('#save-status-msg', el => el.textContent);
    assert.match(saveStatus, /saved/i, 'Save status must indicate success');

    // 9. Test Story Dialogue Modal
    await page.click('.tab-btn[data-tab="tab-story"]');
    await page.click('#btn-talk-guard');
    await page.waitForTimeout(100);
    const modalVisible = await page.$eval('#story-modal', el => !el.hasAttribute('hidden'));
    assert.ok(modalVisible, 'Dialogue modal must be open');

    await page.click('#btn-close-dialogue');
    await page.waitForTimeout(100);
    const modalClosed = await page.$eval('#story-modal', el => el.hasAttribute('hidden'));
    assert.ok(modalClosed, 'Dialogue modal must close');

    assert.equal(errors.length, 0, `Browser errors encountered: ${errors.join(', ')}`);
  } finally {
    await browser.close();
    await new Promise(res => server.close(res));
  }
});
