// Stills of rooms, for choosing trailer shots: node tools/trailer/peek.mjs outdir '[["area",tx,ty],...]'
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const list = JSON.parse(process.argv[3]);
const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', (e) => console.error(e.message));
await p.goto('http://localhost:5197/'); await p.waitForFunction(() => 'dagny' in window);
await p.evaluate(async () => { await import('/tools/trailer/director.ts'); });
for (const [a, x, y] of list) {
  const d = await p.evaluate(([a, x, y]) => window.trailer.peek(a, x, y), [a, x, y]);
  writeFileSync(`${out}/${a}_${x}.png`, Buffer.from(d.split(',')[1], 'base64'));
}
await b.close();
