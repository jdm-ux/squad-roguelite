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

async function open(options, start = 'Crowd test') {
  const page = await browser.newPage(options);
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('http://localhost:4179/');
  await page.getByRole('button', { name: start, exact: true }).waitFor();
  if (start === 'Strike up') {
    await page.screenshot({ path: 'artifacts/title.png' });
    await page.getByLabel('Seed (optional)').fill('wasd-demo');
  }
  await page.getByRole('button', { name: start, exact: true }).click();
  if (start === 'Strike up') {
    await page.locator('.perk').nth(3).click();
    await page.locator('.perk').nth(8).click();
    await page.screenshot({ path: 'artifacts/perks.png' });
    await page.getByRole('button', { name: 'Enter the churchyard' }).click();
  }
  await page.waitForFunction(() => globalThis.squadGame.scene.getScene('battle').sandbox || globalThis.squadGame.scene.getScene('run').run);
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
  await click('Archer +10');
  await click('Undertaker +5');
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

async function run() {
  const { page, click } = await open({ viewport: { width: 1366, height: 768 } }, 'Strike up');
  const get = (fn) => page.evaluate(`(() => { const run = squadGame.scene.getScene('run').run; const w = run.world; return (${fn})(run, w); })()`);
  const wait = (ms) => page.waitForTimeout(ms);
  const goTo = (kind) => get(`(run, w) => { const t = run.things.find((x) => x.kind === '${kind}' && !x.used); w.x[w.hero] = w.px[w.hero] = t.x; w.y[w.hero] = w.py[w.hero] = t.y; }`);
  check('seed box accepts WASD', (await get('(run) => run.seed')) === 'wasd-demo');
  const x0 = await get('(run, w) => [w.heroX, w.heroY]');
  for (const k of ['d', 's']) { await page.keyboard.down(k); await wait(450); await page.keyboard.up(k); }
  const x1 = await get('(run, w) => [w.heroX, w.heroY]');
  check('hero moves', Math.hypot(x1[0] - x0[0], x1[1] - x0[1]) > 40);
  await page.screenshot({ path: 'artifacts/run-start.png' });

  check('starts in The Long Dance, on the march', (await get('(run) => run.setting.id + run.tune')) === 'dance0');
  await page.keyboard.press('e');
  await wait(250);
  check('E plays the reel', (await get('(run) => run.tune')) === 1);
  await page.keyboard.press('q');
  await wait(100);
  check('tunes cannot be changed twice at once', (await get('(run) => run.tune')) === 1);
  await wait(1600);
  await page.locator('.tune').nth(2).click();
  await wait(250);
  check('the lament button works', (await get('(run) => run.tune')) === 2);
  await page.screenshot({ path: 'artifacts/tunes.png' });

  await get('(run) => { run.gold = 60; }');
  const before = await get('(run) => run.squad.length');
  await page.keyboard.press('1');
  await wait(200);
  check('key 1 buys', (await get('(run) => run.offers[0].sold')) === true && (await get('(run) => run.squad.length')) !== before);
  await page.keyboard.press('r');
  await wait(200);
  check('R rerolls and costs more', (await get('(run) => run.rerollCost')) === 2);
  await get("(run) => { for (const u of ['guard', 'guard', 'guard', 'mender', 'caller', 'lobber', 'bow', 'bow']) run.addMember(u); }");
  await wait(300);
  check('three of a kind merged', await get('(run) => run.squad.some((m) => m.tier === 2)'));
  await page.locator('.member').first().click();
  const gold = await get('(run) => run.gold');
  await page.locator('.sell-row button').click();
  await wait(200);
  check('selling pays', (await get('(run) => run.gold')) > gold);

  await get('(run, w) => { w.heroSafe = true; }');
  check('perks applied', (await get('(run) => run.perks.length')) === 2);
  await goTo('shrine');
  await page.locator('.deal').first().waitFor();
  await page.screenshot({ path: 'artifacts/shrine.png' });
  await click('Walk away');
  await wait(300);
  await page.locator('.synergy').first().hover();
  await page.screenshot({ path: 'artifacts/synergy-tip.png' });
  await page.locator('.shop .card').nth(1).hover();
  await page.screenshot({ path: 'artifacts/unit-tip.png' });
  await goTo('chest');
  await page.locator('.choice').first().waitFor();
  await page.screenshot({ path: 'artifacts/loot.png' });
  await page.locator('.choice').first().click();
  await wait(1500);
  await page.screenshot({ path: 'artifacts/run-fight.png' });
  check('loot is equipped', (await get('(run) => run.loot.length')) === 1);
  await page.keyboard.press('Escape');
  await wait(200);
  const tick = await get('(run, w) => w.tick');
  await click('Reroll 2 gold').catch(() => page.locator('.reroll').click());
  await wait(200);
  check('shop works while paused', (await get('(run) => run.rerollCost')) === 3 && (await get('(run, w) => w.tick')) === tick);
  await page.screenshot({ path: 'artifacts/run-paused.png' });
  await click('Resume');

  for (const floor of [1, 2]) {
    await goTo('exit');
    await page.locator('.leave').waitFor({ state: 'visible' });
    if (floor === 1) await page.screenshot({ path: 'artifacts/exit.png' });
    await page.keyboard.press('Space');
    await wait(400);
    check(`Space leaves floor ${floor}`, (await get('(run) => run.floorIndex')) === floor);
  }
  await get("(run, w) => { w.heroSafe = true; for (const u of ['guard', 'guard', 'guard', 'bow', 'bow', 'bow']) run.addMember(u); const r = run.plan.exit; w.x[w.hero] = r.x - 170; w.y[w.hero] = r.y; }");
  await page.locator('.boss').waitFor({ state: 'visible' });
  await wait(5500);
  await page.screenshot({ path: 'artifacts/boss.png' });
  await get('(run, w) => w.kill(run.boss)');
  await page.locator('.end.won').waitFor();
  await page.screenshot({ path: 'artifacts/won.png' });
  await click('Retry this seed');
  await wait(300);
  check('retry starts fresh on the same seed', (await get('(run) => run.seed + run.floorIndex')) === 'wasd-demo0');
  await get('(run, w) => w.kill(w.hero)');
  await page.locator('.end.lost').waitFor();
  await page.screenshot({ path: 'artifacts/lost.png' });
  await click('Title screen');
  check('back to the title', await page.getByRole('button', { name: 'Strike up' }).isVisible());
  await click('Plain shapes');
  await click('Start run');
  await click('Enter the dungeon');
  await wait(800);
  check('the plain world still plays, without tunes', (await get('(run) => run.setting.id + run.tunes.length')) === 'plain0' && (await page.locator('.tune').count()) === 0);
  await page.screenshot({ path: 'artifacts/plain.png' });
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

await Promise.all([run(), play(), resize()]);
await stress(); // alone, so the timing means something

await browser.close();
await new Promise((r) => server.httpServer.close(r));
if (problems.length) {
  console.error('\nProblems:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('\nAll browser checks passed.');
process.exit(0);
