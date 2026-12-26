/**
 * The bot plays the real game in a browser: npm run watch:bot [seconds] [-- --world=dance]
 * For looking at true fights. Screenshots go to artifacts/bot-*.png
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(execSync('npm root -g').toString().trim() + '/playwright');
}
const seconds = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 40);
const world = process.argv.find((a) => a.startsWith('--world='))?.slice(8) ?? 'fare';
mkdirSync('artifacts', { recursive: true });
const server = await createServer({ server: { port: 4180 }, logLevel: 'error' });
await server.listen();
const browser = await playwright.chromium.launch();
const errors = [];

/** Fast-forward to a floor without drawing, then play on in real time. */
async function watch(floor) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:4180/');
  await page.getByRole('button', { name: { fare: 'Dead Fare', salvage: 'Cold Salvage', dance: 'The Long Dance', plain: 'Plain shapes, for testing' }[world], exact: true }).click();
  await page.waitForFunction((id) => document.documentElement.dataset.world === id, world);
  await page.waitForTimeout(500);
  await page.locator('.screen .primary.big').click();
  await page.locator('.perk').nth(1).click();
  await page.locator('.perk').nth(5).click();
  await page.locator('.screen .primary.big').click();
  await page.waitForFunction(() => globalThis.squadGame.scene.getScene('run').run);
  await page.evaluate(async (target) => {
    const { Bot } = await import('/tools/bot.ts');
    const scene = globalThis.squadGame.scene.getScene('run');
    let bot, run;
    for (let i = 0; i < 20; i++) { // a seed on which the bot gets that far
      scene.begin(`watch${i}`);
      run = scene.run;
      bot = new Bot(run);
      const there = () => run.floorIndex > target || (run.floorIndex === target && (target < 2 ? run.world.tick > 400 : run.bossAwake));
      while (run.state !== 'lost' && run.state !== 'won' && !there()) bot.step();
      if (run.state === 'playing') break;
    }
    const router = scene.router;
    router.poll = () => {
      if (run.state === 'playing') { bot.shop(); bot.music(); bot.weld(); bot.think(); }
      router.moveX = bot.moveX;
      router.moveY = bot.moveY;
    };
  }, floor);
  const shots = Math.max(1, Math.floor(seconds / 5));
  for (let i = 0; i < shots; i++) {
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `artifacts/bot-f${floor + 1}-${i}.png` });
    if (await page.locator('.choice').first().isVisible()) await page.locator('.choice:enabled').first().click();
  }
  console.log(`floor ${floor + 1}:`, await page.evaluate(() => { const r = globalThis.squadGame.scene.getScene('run').run; return `${r.state}, floor ${r.floorIndex + 1}, ${r.squad.length} in squad, ${r.gold} gold`; }));
}

await Promise.all([watch(0), watch(1), watch(2)]);
await browser.close();
await server.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
process.exit(0);
