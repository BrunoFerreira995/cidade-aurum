#!/usr/bin/env node
/**
 * Extrai stills 1080×1920 em instantes-chave do filme (usa o mesmo pipeline do exportador).
 *   node scripts/stills.mjs                 → out/stills/t<segundos>-<capítulo>.png
 *   node scripts/stills.mjs 30 250 420      → só esses instantes
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIMES = process.argv.slice(2).length
  ? process.argv.slice(2).map(Number)
  : [30, 105, 150, 205, 258, 330, 390, 425, 465, 500, 545, 592];
const CH = ['anoitecer', 'a-avenida', 'o-cinema', 'a-chuva', 'o-amanhecer'];
const outDir = path.join(ROOT, 'out', 'stills');
fs.mkdirSync(outDir, { recursive: true });

const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--force-color-profile=srgb'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/?export=1&width=1080&height=1920&fps=30`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__anim?.ready === true, null, { timeout: 60000 });
  for (const t of TIMES) {
    const { dataUrl, info } = await page.evaluate((tt) => ({ dataUrl: window.__anim.captureAt(tt), info: window.__anim.infoAt(tt) }), t);
    const name = `t${String(t).padStart(3, '0')}-${CH[info.chapter]}.png`;
    fs.writeFileSync(path.join(outDir, name), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    console.log(`still ${name}  (plano ${info.shot + 1}/200 · ${info.name})`);
  }
} finally {
  await browser.close();
  await server.close();
}
