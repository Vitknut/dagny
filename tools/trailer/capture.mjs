// Records the trailer's shots from the game, frame by frame (tools/trailer/director.ts),
// into trailer/frames/<shot>/0000.png. Needs a dev server: npx vite --port 5197.
// Usage: node tools/trailer/capture.mjs [shot ...]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const URL = process.env.TRAILER_URL ?? 'http://localhost:5197/';
const out = 'trailer/frames';
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(URL);
await page.waitForFunction(() => 'dagny' in window);
// Stop the game's own loop: the director steps it.
await page.evaluate(async () => {
  await import('/tools/trailer/director.ts');
});
const all = await page.evaluate(() => window.trailer.shots);
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : all;
for (const id of wanted) {
  const frames = await page.evaluate((id) => window.trailer.record(id), id);
  const dir = `${out}/${id}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  frames.forEach((d, i) => writeFileSync(`${dir}/${String(i).padStart(4, '0')}.png`, Buffer.from(d.split(',')[1], 'base64')));
  console.log(`${id}: ${frames.length} frames`);
}
await browser.close();
