// Re-render chosen frames of the Duniya composition as PNGs (one bundle, one browser).
// Usage: node stills.mjs <outDir> <frame> [frame ...]
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';

const [, , outDir, ...frames] = process.argv;
const comp = process.env.BN_COMP || 'Duniya';
const exe = process.env.BN_BROWSER || null;
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts')});
const browser = await openBrowser('chrome', {browserExecutable: exe});
const composition = await selectComposition({serveUrl, id: comp, puppeteerInstance: browser, browserExecutable: exe});
for (const f of frames) {
  await renderStill({composition, serveUrl, frame: Number(f), output: path.join(outDir, `f${f}.png`),
    imageFormat: 'png', puppeteerInstance: browser, browserExecutable: exe});
}
await browser.close({silent: true});
console.log('stills', frames.length);
