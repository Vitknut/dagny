// Renders the trailer's music with the game's own audio engine (tools/trailer/music.ts).
// Usage: node tools/trailer/music.mjs cues.json seconds out.wav  (needs the dev server on 5197)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const [cuesPath, seconds, outPath] = process.argv.slice(2);
const cues = JSON.parse(readFileSync(cuesPath, 'utf8'));
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(process.env.TRAILER_URL ?? 'http://localhost:5197/');
await page.waitForFunction(() => 'dagny' in window);
await page.evaluate(async () => {
  await import('/tools/trailer/music.ts');
});
const b64 = await page.evaluate(({ cues, seconds }) => window.trailerMusic.renderMusic(cues, seconds), { cues, seconds: Number(seconds) });
writeFileSync(outPath, Buffer.from(b64, 'base64'));
console.log(`music: ${outPath}`);
await browser.close();
