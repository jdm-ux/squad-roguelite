// node rasterize.cjs in.svg out.png scale  (needs Playwright, like tools/browser-check.mjs)
const { execSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
let pw;
try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
(async () => {
  const [src, out, k] = process.argv.slice(2);
  const svg = readFileSync(src, 'utf8');
  const [, w, h] = svg.match(/width="([\d.]+)" height="([\d.]+)"/);
  const b = await pw.chromium.launch();
  const p = await b.newPage({ viewport: { width: Math.ceil(+w), height: Math.ceil(+h) }, deviceScaleFactor: +k });
  await p.setContent('<body style="margin:0;background:transparent">' + svg.replace('<svg', '<svg style="display:block"'));
  await p.screenshot({ path: out, omitBackground: true });
  await b.close();
})();
