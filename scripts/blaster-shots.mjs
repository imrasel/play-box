// Still shots of Blaster's look for choosing a style. Needs `npx vite --port 5199` running.
//   node scripts/blaster-shots.mjs <folder>
import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1600, height: 740 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
// Shots as name=query@route, e.g. real-day=light=day@blaster-real. Default: the four style previews.
const list = process.argv.slice(3).length ? process.argv.slice(3) : ['1-noon=theme=noon', '2-dusk=theme=dusk', '3-jungle=theme=jungle', '4-close=theme=noon&cam=close'];
for (const item of list) {
  const [name, rest] = [item.slice(0, item.indexOf('=')), item.slice(item.indexOf('=') + 1)];
  const [qs, route = 'blaster-preview'] = rest.split('@');
  await p.goto(`http://localhost:5199/?${qs}#${route}`);
  await p.waitForFunction(() => window.previewReady, null, { timeout: 180000 });
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
}
await b.close();
