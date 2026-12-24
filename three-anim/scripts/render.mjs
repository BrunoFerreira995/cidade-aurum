#!/usr/bin/env node
/**
 * Renderiza a animação three.js frame a frame no Chrome headless e codifica
 * tudo num vídeo com ffmpeg.
 *
 *   npm run export                          → out/animacao.mp4  (1920x1080, 30 fps, H.264)
 *   npm run export -- --width 1280 --height 720 --fps 60
 *   npm run export -- --codec prores --out out/master.mov
 *   npm run export -- --audio public/trilha.mp3
 *
 * Corre `npm run export -- --help` para ver todas as opções.
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ─── Argumentos ──────────────────────────────────────────────────────────────
const DEFAULTS = {
  width: 1920,
  height: 1080,
  fps: 30,
  duration: null, // null = usa CONFIG.duration do src/main.js
  out: null,
  codec: 'h264', // h264 | h265 | vp9 | prores | gif
  crf: null,
  preset: 'slow',
  audio: null,
  'frames-dir': null,
  chrome: process.env.CHROME_PATH || null,
  help: false,
};

function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue; // separador reencaminhado por npm/pnpm
    if (a === '-h') {
      opts.help = true;
      continue;
    }
    if (!a.startsWith('--')) throw new Error(`Argumento inesperado: ${a}`);
    let key = a.slice(2);
    let value;
    const eq = key.indexOf('=');
    if (eq !== -1) {
      value = key.slice(eq + 1);
      key = key.slice(0, eq);
    }
    if (key === 'help' || key === 'h') {
      opts.help = true;
      continue;
    }
    if (!(key in DEFAULTS)) throw new Error(`Opção desconhecida: --${key} (usa --help)`);
    if (value === undefined) {
      value = argv[++i];
      if (value === undefined) throw new Error(`Falta o valor de --${key}`);
    }
    const numeric = ['width', 'height', 'fps', 'duration', 'crf'];
    opts[key] = numeric.includes(key) ? Number(value) : value;
  }
  return opts;
}

const HELP = `
Uso: npm run export -- [opções]

  --width <px>        Largura do vídeo (padrão 1920; precisa ser par para h264/h265/vp9)
  --height <px>       Altura do vídeo (padrão 1080)
  --fps <n>           Frames por segundo (padrão 30)
  --duration <s>      Duração em segundos (padrão: CONFIG.duration em src/main.js)
  --out <arquivo>     Ficheiro de saída (padrão out/animacao.<ext do codec>)
  --codec <nome>      h264 (padrão) | h265 | vp9 | prores | gif
  --crf <n>           Qualidade (menor = melhor). h264: 16 · h265: 18 · vp9: 24
  --preset <nome>     Preset do x264/x265 (padrão slow; use fast para testes)
  --audio <arquivo>   Faixa de áudio para juntar ao vídeo (mp3, wav, m4a…)
  --frames-dir <dir>  Guarda os PNGs nesta pasta em vez de os apagar no fim
  --chrome <caminho>  Caminho do Chrome/Chromium (padrão: deteta automaticamente)
`;

// ─── Códigos de saída ────────────────────────────────────────────────────────
const CODECS = {
  h264: {
    ext: 'mp4',
    crf: 16,
    videoFilter: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => [
      '-c:v', 'libx264', '-preset', o.preset, '-crf', String(o.crf),
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart',
    ],
  },
  h265: {
    ext: 'mp4',
    crf: 18,
    videoFilter: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => [
      '-c:v', 'libx265', '-preset', o.preset, '-crf', String(o.crf), '-tag:v', 'hvc1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart',
    ],
  },
  vp9: {
    ext: 'webm',
    crf: 24,
    videoFilter: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => ['-c:v', 'libvpx-vp9', '-crf', String(o.crf), '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1'],
  },
  prores: {
    ext: 'mov',
    crf: 3,
    videoFilter: null,
    args: (o) => ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', '-qscale:v', String(o.crf)],
  },
  gif: {
    ext: 'gif',
    crf: null,
    videoFilter: null,
    audio: false,
    args: () => [],
  },
};

// ─── Utilidades ──────────────────────────────────────────────────────────────
function findChrome(explicit) {
  const candidates = [
    explicit,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Chrome/Chromium não encontrado. Instala o Google Chrome ou passa --chrome <caminho>.');
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} terminou com código ${code}\n${stderr.slice(-3000)}`));
    });
  });
}

const fmtBytes = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(2)} MB` : `${(b / 1024).toFixed(0)} KB`);
const fmtTime = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${s.toFixed(1)}s`);
const pad = (n, w = 5) => String(n).padStart(w, '0');

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const codec = CODECS[opts.codec];
  if (!codec) throw new Error(`Codec desconhecido: ${opts.codec}. Usa: ${Object.keys(CODECS).join(', ')}`);
  opts.crf ??= codec.crf;

  for (const k of ['width', 'height', 'fps']) {
    if (!Number.isFinite(opts[k]) || opts[k] <= 0) throw new Error(`--${k} inválido: ${opts[k]}`);
  }
  if (opts.duration !== null && (!Number.isFinite(opts.duration) || opts.duration <= 0)) {
    throw new Error(`--duration inválido: ${opts.duration}`);
  }
  if (['h264', 'h265', 'vp9'].includes(opts.codec) && (opts.width % 2 || opts.height % 2)) {
    throw new Error(`--width e --height precisam de ser pares para ${opts.codec} (recebido ${opts.width}x${opts.height}).`);
  }
  if (opts.audio && !fs.existsSync(path.resolve(opts.audio))) {
    throw new Error(`Áudio não encontrado: ${opts.audio}`);
  }
  const out = path.resolve(ROOT, opts.out || `out/animacao.${codec.ext}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });

  // Frames temporários (ou pasta escolhida)
  const keepFrames = Boolean(opts['frames-dir']);
  const framesDir = keepFrames
    ? path.resolve(ROOT, opts['frames-dir'])
    : fs.mkdtempSync(path.join(os.tmpdir(), 'three-anim-'));
  fs.mkdirSync(framesDir, { recursive: true });
  for (const f of fs.readdirSync(framesDir)) {
    if (/^frame_\d+\.png$/.test(f)) fs.unlinkSync(path.join(framesDir, f));
  }

  // 1) Servidor Vite (para servir o projeto e resolver os imports do three)
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  const port = server.httpServer.address().port;
  const url = `http://127.0.0.1:${port}/?export=1&width=${opts.width}&height=${opts.height}&fps=${opts.fps}&duration=${opts.duration ?? ''}`;

  // 2) Chrome headless com GPU
  const chromePath = findChrome(opts.chrome);
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--enable-gpu',
      '--use-angle=metal',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--disable-background-timer-throttling',
    ],
  });

  let frames = 0;
  let fps = opts.fps;
  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error(`[página] ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(`[consola] ${m.text()}`);
    });

    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__anim?.ready === true, null, { timeout: 30000 });

    const info = await page.evaluate(() => ({ config: window.__anim.config, gpu: window.__anim.gpuInfo() }));
    const duration = opts.duration ?? info.config.duration;
    frames = Math.round(duration * fps);
    console.log(`\n🎬 Renderizando ${frames} frames · ${opts.width}×${opts.height} · ${fps} fps · ${duration}s`);
    console.log(`   GPU: ${info.gpu}`);
    console.log(`   Codec: ${opts.codec}${opts.crf !== null ? ` (crf ${opts.crf})` : ''} → ${path.relative(ROOT, out)}\n`);

    // 3) Captura frame a frame
    const t0 = Date.now();
    let lastPrint = 0;
    for (let i = 0; i < frames; i++) {
      const dataUrl = await page.evaluate((t) => window.__anim.captureAt(t), i / fps);
      const comma = dataUrl.indexOf(',');
      const buf = Buffer.from(dataUrl.slice(comma + 1), 'base64');
      await fs.promises.writeFile(path.join(framesDir, `frame_${pad(i)}.png`), buf);

      const pct = ((i + 1) / frames) * 100;
      if (pct - lastPrint >= 5 || i === frames - 1) {
        lastPrint = pct;
        const elapsed = (Date.now() - t0) / 1000;
        const eta = (elapsed / (i + 1)) * (frames - i - 1);
        process.stdout.write(`   ${pct.toFixed(0).padStart(3)}% · frame ${i + 1}/${frames} · ${fmtTime(elapsed)} decorridos · falta ${fmtTime(eta)}   \r`);
      }
    }
    process.stdout.write('\n\n');
  } finally {
    await browser.close();
    await server.close();
  }

  if (frames === 0) throw new Error('Nenhum frame foi renderizado.');

  // 4) Codificação com ffmpeg
  console.log('🎞️  Codificando com ffmpeg...');
  const inputs = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps), '-start_number', '0', '-i', path.join(framesDir, 'frame_%05d.png')];
  const useAudio = opts.audio && codec.audio !== false;
  if (useAudio) inputs.push('-i', path.resolve(ROOT, opts.audio));

  let ffArgs;
  if (opts.codec === 'gif') {
    const filters = `[0:v]split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a`;
    ffArgs = [...inputs, '-filter_complex', filters, '-loop', '0', out];
  } else {
    ffArgs = [...inputs, ...(codec.videoFilter ? ['-vf', codec.videoFilter] : []), ...codec.args(opts)];
    if (useAudio) ffArgs.push('-c:a', opts.codec === 'vp9' ? 'libopus' : 'aac', '-b:a', '192k', '-shortest');
    ffArgs.push(out);
  }
  const t1 = Date.now();
  await run('ffmpeg', ffArgs);
  console.log(`   ffmpeg concluído em ${fmtTime((Date.now() - t1) / 1000)}`);

  // 5) Limpeza
  if (!keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
  else console.log(`   Frames PNG guardados em ${path.relative(ROOT, framesDir)}`);

  // 6) Resumo
  const probe = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,pix_fmt', '-show_entries', 'format=duration,size', '-of', 'default=noprint_wrappers=1', out],
    { encoding: 'utf8' },
  );
  console.log(`\n✅ Pronto: ${out}`);
  if (probe.status === 0) {
    for (const line of probe.stdout.trim().split('\n')) console.log(`   ${line}`);
  }
  console.log('');
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}\n`);
  process.exit(1);
});
