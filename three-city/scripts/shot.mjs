#!/usr/bin/env node
/**
 * Captura um still de qualquer página do projeto (ex.: showcase.html) em 1080×1920.
 *   node scripts/shot.mjs "showcase.html?mode=lineup" out/stills/meta-lineup.png
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pagePath = process.argv[2] || 'showcase.html?mode=lineup';
const out = path.resolve(ROOT, process.argv[3] || 'out/stills/meta.png');
const t = Number(process.argv[4] ?? 0);
fs.mkdirSync(path.dirname(out), { recursive: true });

const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] } } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--force-color-profile=srgb'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[página]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('[consola]', m.text()); });
  const sep = pagePath.includes('?') ? '&' : '?';
  await page.goto(`http://127.0.0.1:${port}/${pagePath}${sep}export=1&width=1080&height=1920`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__anim?.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(250);
  const dataUrl = await page.evaluate((tt) => window.__anim.captureAt(tt), t);
  fs.writeFileSync(out, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  console.log('still:', path.relative(ROOT, out));
} finally {
  await browser.close();
  await server.close();
}
