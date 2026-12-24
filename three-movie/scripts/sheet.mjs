#!/usr/bin/env node
/**
 * Folha de contacto do filme a partir do MP4 exportado.
 *   pnpm preview-sheet                      → out/filme-sheet.jpg (12 frames, 1 por segundo, 6×2)
 *   node scripts/sheet.mjs out/filme.mp4 out/sheet.jpg
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] || 'out/filme.mp4';
const out = process.argv[3] || 'out/filme-sheet.jpg';
const res = spawnSync(
  'ffmpeg',
  ['-y', '-hide_banner', '-loglevel', 'error', '-i', path.resolve(ROOT, src),
   '-vf', 'fps=1,scale=270:480:flags=lanczos,tile=6x2:padding=4:margin=4:color=0x222222',
   '-frames:v', '1', '-q:v', '2', path.resolve(ROOT, out)],
  { stdio: 'inherit' },
);
if (res.status !== 0) process.exit(res.status ?? 1);
console.log(`Folha de contacto: ${out}`);
