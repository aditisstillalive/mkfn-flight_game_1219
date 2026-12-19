// Play-test Thermal in a real browser: start a mission from the title, fly it with the keyboard,
// dive it into the ground, and save screenshots of each step plus the frame rate and any errors.
// usage: xvfb-run -a node tools/playtest.mjs <out-dir> [mission 1-5]
import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(join(process.env.HOME, '.makefun/tools/package.json'));
const { chromium } = require('playwright');
const outDir = resolve(process.argv[2] ?? 'playtest');
const mission = process.argv[3] ?? '4';
const root = resolve('game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    let file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.MKFN_CHROME || join(process.env.HOME, '.cache/ms-playwright/chromium-1223/chrome-linux64/chrome'), headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForTimeout(3000);
const fps = () => page.evaluate(() => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else ok(n / 2); }; requestAnimationFrame(f); }));
console.log('title fps', await fps());
await page.screenshot({ path: join(outDir, '1-title.png') });
await page.keyboard.press(`Digit${mission}`);
await page.waitForTimeout(1500);
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
await hold('KeyD', 900);
await page.waitForTimeout(2000);
console.log('flying fps', await fps());
await page.screenshot({ path: join(outDir, '2-flying.png') });
await hold('KeyE', 800);   // airbrakes out
await hold('KeyC', 100);   // cockpit/far camera cycle
await page.waitForTimeout(1500);
await page.screenshot({ path: join(outDir, '3-camera.png') });
await hold('KeyC', 100); await hold('KeyC', 100);
await page.keyboard.down('KeyW');   // dive into the ground
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => document.getElementById('status').textContent);
  if (/crashed|landed|outlanded/.test(st)) { console.log('status:', st); break; }
}
await page.keyboard.up('KeyW');
await page.waitForTimeout(2500);
await page.screenshot({ path: join(outDir, '4-debrief.png') });
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no errors');
await browser.close();
server.close();
