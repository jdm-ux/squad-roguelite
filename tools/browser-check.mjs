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

const WORLD_NAMES = { fare: 'Dead Fare', salvage: 'Cold Salvage', dance: 'The Long Dance', plain: 'Plain shapes, for testing' };

async function open(options, start = 'Crowd test', world = 'dance') {
  const page = await browser.newPage(options);
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('http://localhost:4179/');
  await page.getByRole('button', { name: WORLD_NAMES[world], exact: true }).click();
  await page.waitForFunction((id) => document.documentElement.dataset.world === id, world);
  await page.waitForTimeout(400);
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
  if (start === 'Dock' || start === 'Start the shift') return { page };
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
  await click('Back to the cab');
  await click('Plain shapes, for testing');
  await click('Start run');
  await click('Enter the dungeon');
  await wait(800);
  check('the plain world still plays, without tunes', (await get('(run) => run.setting.id + run.tunes.length')) === 'plain0' && (await page.locator('.tune').count()) === 0);
  await page.screenshot({ path: 'artifacts/plain.png' });
}

async function stress(world) {
  const { page, state } = await open({ viewport: { width: 1366, height: 768 } }, 'Crowd test', world);
  await page.getByRole('button', { name: /speed test/i }).click();
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `artifacts/stress-${world}.png` });
  const s = await state();
  check(`speed test (${world}) holds 100 vs 300`, s.allies >= 101 && s.enemies >= 300, `${s.allies - 1} vs ${s.enemies}`);
  const box = await page.locator('#game canvas').boundingBox();
  check(`the whole room fills the window (${world})`, Math.abs(box.width - 1366) < 2 && Math.abs(box.height - 768) < 2, JSON.stringify(box));
  const cpu = parseFloat(await page.locator('dd.cpu').innerText());
  check(`CPU per frame under 8 ms (${world})`, cpu < 8, `${cpu} ms`);
  await page.waitForFunction(() => /PASS|BELOW/.test(document.querySelector('.result').textContent), null, { timeout: 60000 });
  console.log(`note: "${await page.locator('.result').innerText()}"\n      (headless Chromium draws on the CPU, so this fps says nothing about a real GPU)`);
  await page.close();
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

/** Cold Salvage: pixel art on a whole-number grid, and the way of a part from a Wrecker to a machine. */
async function weld() {
  const { page } = await open({ viewport: { width: 1366, height: 768 } }, 'Dock', 'salvage');
  await page.screenshot({ path: 'artifacts/salvage-perks.png' });
  await page.locator('.perk').nth(3).click();
  await page.locator('.perk').nth(8).click();
  await page.getByRole('button', { name: 'Board the ship' }).click();
  await page.waitForFunction(() => globalThis.squadGame.scene.getScene('run').run);
  const get = (fn) => page.evaluate(`(() => { const run = squadGame.scene.getScene('run').run; const w = run.world; return (${fn})(run, w); })()`);
  const wait = (ms) => page.waitForTimeout(ms);
  await wait(400);
  const grid = await page.evaluate(() => { const c = document.querySelector('#game canvas'); return c.getBoundingClientRect().width / c.width; });
  check('one art pixel is a whole number of screen pixels', Math.abs(grid - Math.round(grid)) < 0.001 && grid >= 2, `${grid}`);
  check('covers the window', await page.evaluate(() => { const b = document.querySelector('#game canvas').getBoundingClientRect(); return b.width >= innerWidth && b.height >= innerHeight; }));
  await get(`(run, w) => {
    w.heroSafe = true;
    let e = 0; while (!(w.alive[e] && w.parts[e * 3])) e++;
    globalThis.carrier = e;
    w.x[w.hero] = w.px[w.hero] = w.x[e] - 120; w.y[w.hero] = w.py[w.hero] = w.y[e];
  }`);
  await wait(900);
  await page.screenshot({ path: 'artifacts/salvage-wrecker.png' });
  await get('(run, w) => { const e = globalThis.carrier; w.kill(e); }');
  await wait(300);
  await page.screenshot({ path: 'artifacts/salvage-part.png' });
  await get("(run, w) => { const t = run.things.find((x) => x.kind === 'part' && !x.used); if (!t) return; /* a claw carrier may have dragged the hero onto it */ w.x[w.hero] = w.px[w.hero] = t.x; w.y[w.hero] = w.py[w.hero] = t.y; }");
  await page.locator('.tunes.welding .tune').first().waitFor();
  check('a picked-up part offers three machines', (await page.locator('.tune').count()) === 3);
  await page.locator('.shop .card').nth(1).hover();
  await wait(200);
  await page.screenshot({ path: 'artifacts/salvage-weld.png' });
  await page.keyboard.press('e');
  await wait(300);
  check('E welds it on', await get('(run) => run.stats.welds === 1 && run.hold.length === 0'));
  check('the bar goes away', (await page.locator('.tune').count()) === 0);
  const at = await get('(run) => run.squad.findIndex((m) => m.parts.length)');
  await page.locator('.member').nth(at).click();
  await wait(200);
  await page.screenshot({ path: 'artifacts/salvage-member.png' });
  await page.getByRole('button', { name: 'Take parts off' }).click();
  await wait(300);
  check('parts come off again', await get('(run) => run.hold.length === 1'));
  await page.locator('.member').nth(at).click();
  await page.getByRole('button', { name: 'Weld it here' }).click().catch(async () => { await page.locator('.member').nth(at).click(); await page.getByRole('button', { name: 'Weld it here' }).click(); });
  await wait(200);
  check('and go where you click', await get(`(run) => run.squad[${at}].parts.length === 1`));
  await page.mouse.move(680, 330);
  await page.mouse.wheel(0, -200);
  await page.mouse.wheel(0, -200);
  await wait(300);
  const near = await page.evaluate(() => { const c = document.querySelector('#game canvas'); return c.getBoundingClientRect().width / c.width; });
  check('the wheel zooms by whole pixels', near > grid && Math.abs(near - Math.round(near)) < 0.001, `${near}`);
  await page.close();
}

/** The cab between worlds, then Dead Fare: call the cab, get in, be paid. */
async function drive() {
  const page0 = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page0.goto('http://localhost:4179/');
  await page0.waitForTimeout(900);
  await page0.screenshot({ path: 'artifacts/hub.png' });
  check('the cab offers three worlds and names two closed ones', (await page0.locator('button.stop').count()) === 3 && (await page0.locator('.stop.closed').count()) === 2);
  await page0.close();
  const { page } = await open({ viewport: { width: 1366, height: 768 } }, 'Start the shift', 'fare');
  await page.screenshot({ path: 'artifacts/fare-perks.png' });
  await page.locator('.perk').nth(3).click();
  await page.locator('.perk').nth(8).click();
  await page.getByRole('button', { name: 'Hit the street' }).click();
  await page.waitForFunction(() => globalThis.squadGame.scene.getScene('run').run);
  const get = (fn) => page.evaluate(`(() => { const run = squadGame.scene.getScene('run').run; const w = run.world; return (${fn})(run, w); })()`);
  const wait = (ms) => page.waitForTimeout(ms);
  await get("(run, w) => { w.heroSafe = true; run.fare = 40; for (const u of ['guard', 'guard', 'guard', 'mender', 'caller', 'lobber']) run.addMember(u); }");
  await wait(500);
  check('the meter shows the fare', /40 gold/.test(await page.locator('.fare strong').innerText()));
  await page.keyboard.press('Space');
  await wait(1500);
  check('Space calls the cab', await get('(run) => run.cab !== null && run.floorIndex === 0'));
  check('and the bar counts down', /Hold this spot/.test(await page.locator('.coming').innerText()));
  await page.screenshot({ path: 'artifacts/fare-call.png' });
  await page.waitForFunction(() => globalThis.squadGame.scene.getScene('run').run.floorIndex === 1, null, { timeout: 30000 });
  check('getting in pays the fare', await get('(run) => run.stats.fares >= 40 && run.fare < 40 && run.gold >= 40'));
  await wait(700);
  await page.screenshot({ path: 'artifacts/fare-next.png' });
  await get('(run, w) => { run.enterFloor(3); run.world.heroSafe = true; }');
  await wait(400);
  check('no cab on the boss street', (await page.locator('.tunes button').count()) === 0 && await get('(run) => { run.leave(); return run.cab === null; }'));
  await get('(run, w) => { const r = run.plan.exit; w.x[w.hero] = w.px[w.hero] = r.x - 170; w.y[w.hero] = w.py[w.hero] = r.y; }');
  await page.locator('.boss').waitFor({ state: 'visible' });
  await wait(4000);
  await page.screenshot({ path: 'artifacts/fare-boss.png' });
  await get('(run, w) => w.kill(run.boss)');
  await page.locator('.end.won').waitFor();
  await page.screenshot({ path: 'artifacts/fare-won.png' });
  await page.close();
}

// npm run check:browser -- play | speed runs one half
const only = process.argv[2];
if (only !== 'speed') {
  await Promise.all([run(), play(), resize()]);
  await Promise.all([weld(), drive()]);
}
if (only !== 'play') for (const world of ['dance', 'salvage', 'fare']) await stress(world); // one by one, so the timing means something

await browser.close();
await new Promise((r) => server.httpServer.close(r));
if (problems.length) {
  console.error('\nProblems:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('\nAll browser checks passed.');
process.exit(0);
