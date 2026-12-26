/**
 * Plays the built game in headless Chromium: npm run build && npm run check:browser
 * Needs Playwright (preinstalled in Claude cloud sessions; otherwise `npx playwright install chromium`
 * with playwright on the module path). Screenshots go to artifacts/.
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(execSync('npm root -g').toString().trim() + '/playwright');
}

mkdirSync('artifacts', { recursive: true });
const server = await preview({ preview: { port: 4179 } });
const browser = await playwright.chromium.launch();
const problems = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
  if (!ok) problems.push(name);
};

async function open(options) {
  const page = await browser.newPage(options);
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('http://localhost:4179/');
  await page.waitForFunction(() => globalThis.squadGame?.scene.getScene('battle')?.sandbox);
  await page.waitForTimeout(500);
  const state = () => page.evaluate(() => {
    const s = globalThis.squadGame.scene.getScene('battle');
    const w = s.sandbox.world;
    return { x: w.heroX, y: w.heroY, tick: w.tick, allies: w.allyCount, enemies: w.enemyCount, wave: s.sandbox.wave };
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  return { page, state, click };
}

async function play() {
  const { page, state, click } = await open({ viewport: { width: 1366, height: 768 } });
  const a = await state();
  await page.keyboard.down('d');
  await page.waitForTimeout(1000);
  await page.keyboard.up('d');
  const b = await state();
  check('D moves the hero right', b.x > a.x + 60, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowUp');
  check('Up arrow moves the hero up', (await state()).y < b.y - 40);
  await click('Bow +10');
  await click('Brute +5');
  const c = await state();
  check('panel spawns units', c.allies >= b.allies + 8 && c.enemies >= 5, `${c.allies} allies, ${c.enemies} enemies`);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: 'artifacts/battle.png' });
  check('waves arrive', (await state()).wave >= 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const p = await state();
  await page.waitForTimeout(400);
  check('Esc pauses', (await state()).tick === p.tick);
  await page.screenshot({ path: 'artifacts/paused.png' });
  await click('Resume');
  await page.waitForTimeout(400);
  check('Resume continues', (await state()).tick > p.tick);
  await page.evaluate(() => {
    const w = globalThis.squadGame.scene.getScene('battle').sandbox.world;
    w.kill(w.hero);
  });
  await page.waitForTimeout(400);
  check('hero down banner shows', await page.locator('.banner').isVisible());
  await page.waitForTimeout(3500);
  check('hero returns', await page.locator('.banner').isHidden());
}

async function stress() {
  const { page, state } = await open({ viewport: { width: 1366, height: 768 } });
  await page.getByRole('button', { name: /speed test/i }).click();
  await page.waitForTimeout(7000);
  await page.screenshot({ path: 'artifacts/stress.png' });
  const s = await state();
  check('speed test holds 100 vs 300', s.allies >= 101 && s.enemies >= 300, `${s.allies - 1} vs ${s.enemies}`);
  const cpu = parseFloat(await page.locator('dd.cpu').innerText());
  check('CPU per frame under 8 ms', cpu < 8, `${cpu} ms`);
  await page.waitForFunction(() => /PASS|BELOW/.test(document.querySelector('.result').textContent), null, { timeout: 60000 });
  console.log(`note: "${await page.locator('.result').innerText()}"\n      (headless Chromium draws on the CPU, so this fps says nothing about a real GPU)`);
}

async function resize() {
  const { page } = await open({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(500);
  const box = await page.locator('#game canvas').evaluate((c) => ({ w: c.width, css: c.getBoundingClientRect().width }));
  check('canvas follows window size at high density', box.w === 3840 && Math.round(box.css) === 1920, JSON.stringify(box));
  await page.screenshot({ path: 'artifacts/large.png' });
  await page.close();
}

await Promise.all([play(), stress(), resize()]);

await browser.close();
await new Promise((r) => server.httpServer.close(r));
if (problems.length) {
  console.error('\nProblems:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('\nAll browser checks passed.');
process.exit(0);
