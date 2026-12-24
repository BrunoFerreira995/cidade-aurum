#!/usr/bin/env node
/**
 * Renderiza o filme three.js frame a frame no Chrome headless e codifica com ffmpeg.
 *
 *   node scripts/render.mjs --pipe --preset fast --crf 17      → out/cidade.mp4 (1080x1920, 30 fps, 600 s)
 *   node scripts/render.mjs --pipe --duration 12 --out out/teste.mp4
 *   node scripts/render.mjs --help
 *
 * Modo `--pipe`: os PNGs vão diretamente para o stdin do ffmpeg (image2pipe) — não usa disco.
 * Sem `--pipe`: guarda PNGs numa pasta temporária (útil para inspecionar frames; inviável a 10 min).
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ─── Argumentos ──────────────────────────────────────────────────────────────
const DEFAULTS = {
  width: 1080,
  height: 1920,
  fps: 30,
  duration: null, // null = usa CONFIG.duration do src/main.js (600 s)
  out: null,
  codec: 'h264', // h264 | h265 | vp9 | prores | gif
  crf: null,
  preset: 'medium',
  audio: null,
  'frames-dir': null,
  pipe: false,
  chrome: process.env.CHROME_PATH || null,
  help: false,
};
const FLAGS = new Set(['pipe', 'help', 'h']);

function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h') { opts.help = true; continue; }
    if (!a.startsWith('--')) throw new Error(`Argumento inesperado: ${a}`);
    let key = a.slice(2);
    let value;
    const eq = key.indexOf('=');
    if (eq !== -1) { value = key.slice(eq + 1); key = key.slice(0, eq); }
    if (key === 'help' || key === 'h') { opts.help = true; continue; }
    if (!(key in DEFAULTS)) throw new Error(`Opção desconhecida: --${key} (usa --help)`);
    if (FLAGS.has(key)) { opts[key] = value === undefined ? true : value !== 'false'; continue; }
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
Uso: node scripts/render.mjs [opções]

  --pipe              Envia os frames PNG diretamente ao ffmpeg (obrigatório para filmes longos)
  --width <px>        Largura (padrão 1080; par para h264/h265/vp9)
  --height <px>       Altura (padrão 1920)
  --fps <n>           Frames por segundo (padrão 30)
  --duration <s>      Duração em segundos (padrão: CONFIG.duration = 600 s)
  --out <arquivo>     Saída (padrão out/cidade.<ext do codec>)
  --codec <nome>      h264 (padrão) | h265 | vp9 | prores | gif
  --crf <n>           Qualidade (menor = melhor). h264: 17 · h265: 19 · vp9: 26
  --preset <nome>     Preset x264/x265 (padrão medium; fast para filmes longos)
  --audio <arquivo>   Faixa de áudio (mp3, wav, m4a…)
  --frames-dir <dir>  (só sem --pipe) guarda os PNGs nesta pasta
  --chrome <caminho>  Chrome/Chromium (deteta automaticamente)
`;

const CODECS = {
  h264: {
    ext: 'mp4', crf: 17,
    vf: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => ['-c:v', 'libx264', '-preset', o.preset, '-crf', String(o.crf), '-profile:v', 'high',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart'],
  },
  h265: {
    ext: 'mp4', crf: 19,
    vf: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => ['-c:v', 'libx265', '-preset', o.preset, '-crf', String(o.crf), '-tag:v', 'hvc1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart'],
  },
  vp9: {
    ext: 'webm', crf: 26,
    vf: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    args: (o) => ['-c:v', 'libvpx-vp9', '-crf', String(o.crf), '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2'],
  },
  prores: {
    ext: 'mov', crf: 3, vf: null,
    args: (o) => ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', '-qscale:v', String(o.crf)],
  },
  gif: { ext: 'gif', crf: null, vf: null, audio: false, args: () => [] },
};

function findChrome(explicit) {
  const candidates = [
    explicit,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Chrome/Chromium não encontrado. Instala o Google Chrome ou passa --chrome <caminho>.');
}

const fmtBytes = (b) => (b > 1024 * 1024 * 1024 ? `${(b / 1024 ** 3).toFixed(2)} GB` : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024).toFixed(0)} KB`);
const fmtTime = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${s.toFixed(1)}s`);
const pad = (n, w = 5) => String(n).padStart(w, '0');

function probe(out) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height,r_frame_rate,pix_fmt', '-show_entries', 'format=duration,size,bit_rate', '-of', 'default=noprint_wrappers=1', out], { encoding: 'utf8' });
  return p.status === 0 ? p.stdout.trim() : '';
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log(HELP); return; }
  const codec = CODECS[opts.codec];
  if (!codec) throw new Error(`Codec desconhecido: ${opts.codec}. Usa: ${Object.keys(CODECS).join(', ')}`);
  opts.crf ??= codec.crf;
  for (const k of ['width', 'height', 'fps']) {
    if (!Number.isFinite(opts[k]) || opts[k] <= 0) throw new Error(`--${k} inválido: ${opts[k]}`);
  }
  if (opts.duration !== null && (!Number.isFinite(opts.duration) || opts.duration <= 0)) throw new Error(`--duration inválido: ${opts.duration}`);
  if (['h264', 'h265', 'vp9'].includes(opts.codec) && (opts.width % 2 || opts.height % 2)) {
    throw new Error(`--width e --height têm de ser pares para ${opts.codec}.`);
  }
  if (opts.audio && !fs.existsSync(path.resolve(ROOT, opts.audio))) throw new Error(`Áudio não encontrado: ${opts.audio}`);
  const out = path.resolve(ROOT, opts.out || `out/cidade.${codec.ext}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const usePipe = Boolean(opts.pipe);
  const keepFrames = !usePipe && Boolean(opts['frames-dir']);
  const framesDir = usePipe ? null : keepFrames ? path.resolve(ROOT, opts['frames-dir']) : fs.mkdtempSync(path.join(os.tmpdir(), 'three-city-'));
  if (framesDir) {
    fs.mkdirSync(framesDir, { recursive: true });
    for (const f of fs.readdirSync(framesDir)) if (/^frame_\d+\.png$/.test(f)) fs.unlinkSync(path.join(framesDir, f));
  }

  // 1) Vite
  // hmr:false + watch ignorado: alterar ficheiros do projeto (docs, etc.) a meio do render não pode recarregar a página
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen();
  const port = server.httpServer.address().port;
  const url = `http://127.0.0.1:${port}/?export=1&width=${opts.width}&height=${opts.height}&fps=${opts.fps}&duration=${opts.duration ?? ''}`;

  // 2) Chrome headless com GPU
  const browser = await chromium.launch({
    executablePath: findChrome(opts.chrome),
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars',
      '--force-color-profile=srgb', '--disable-background-timer-throttling'],
  });

  let ffmpeg = null;
  let ffErr = '';
  let ffDone = null;
  const useAudio = opts.audio && codec.audio !== false;

  const buildOutputArgs = () => {
    const args = [];
    if (opts.codec === 'gif') {
      args.push('-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', out);
      return args;
    }
    if (codec.vf) args.push('-vf', codec.vf);
    args.push(...codec.args(opts));
    if (useAudio) args.push('-c:a', opts.codec === 'vp9' ? 'libopus' : 'aac', '-b:a', '192k', '-shortest');
    args.push(out);
    return args;
  };

  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error(`[página] ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') console.error(`[consola] ${m.text()}`); });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__anim?.ready === true, null, { timeout: 60000 });

    const info = await page.evaluate(() => ({ config: window.__anim.config, gpu: window.__anim.gpuInfo() }));
    const duration = opts.duration ?? info.config.duration;
    const fps = opts.fps;
    const frames = Math.round(duration * fps);
    console.log(`\n🎬 Renderizando ${frames} frames · ${opts.width}×${opts.height} · ${fps} fps · ${duration}s`);
    console.log(`   GPU: ${info.gpu}`);
    console.log(`   Codec: ${opts.codec}${opts.crf !== null ? ` (crf ${opts.crf}, preset ${opts.preset})` : ''} → ${path.relative(ROOT, out)}`);
    console.log(`   Modo: ${usePipe ? 'pipe direto para ffmpeg (sem disco)' : `PNGs em ${framesDir}`}\n`);

    // 3) ffmpeg (pipe) — arranca antes da captura
    if (usePipe) {
      const inArgs = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-'];
      if (useAudio) inArgs.push('-i', path.resolve(ROOT, opts.audio));
      ffmpeg = spawn('ffmpeg', [...inArgs, ...buildOutputArgs()], { stdio: ['pipe', 'ignore', 'pipe'] });
      ffmpeg.stderr.on('data', (d) => (ffErr += d));
      ffDone = new Promise((resolve, reject) => {
        ffmpeg.on('error', reject);
        ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg terminou com código ${code}\n${ffErr.slice(-3000)}`))));
      });
      ffDone.catch(() => {}); // evita unhandledRejection antes do await
    }

    // 4) Captura (com recuperação automática se a página for recarregada/crasgar)
    const capture = async (t) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await page.evaluate((tt) => window.__anim.captureAt(tt), t);
        } catch (e) {
          const msg = String(e?.message || e);
          if (attempt >= 4 || !/context was destroyed|navigat|Target closed|crash|detached/i.test(msg)) throw e;
          console.error(`\n[aviso] frame t=${t.toFixed(3)} falhou (${msg.slice(0, 90)}); a recarregar a página e repetir (tentativa ${attempt + 1})...`);
          try {
            await page.goto(url, { waitUntil: 'load', timeout: 60000 });
            await page.waitForFunction(() => window.__anim?.ready === true, null, { timeout: 60000 });
            await page.waitForTimeout(400);
          } catch (e2) { /* próxima tentativa */ }
        }
      }
    };
    const t0 = Date.now();
    let lastPrint = 0;
    for (let i = 0; i < frames; i++) {
      const dataUrl = await capture(i / fps);
      const buf = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
      if (usePipe) {
        if (!ffmpeg.stdin.write(buf)) await once(ffmpeg.stdin, 'drain');
      } else {
        await fs.promises.writeFile(path.join(framesDir, `frame_${pad(i)}.png`), buf);
      }
      const pct = ((i + 1) / frames) * 100;
      if (pct - lastPrint >= 1 || i === frames - 1) {
        lastPrint = pct;
        const elapsed = (Date.now() - t0) / 1000;
        const eta = (elapsed / (i + 1)) * (frames - i - 1);
        process.stdout.write(`   ${pct.toFixed(0).padStart(3)}% · frame ${i + 1}/${frames} · ${fmtTime(elapsed)} decorridos · ${(elapsed / (i + 1)).toFixed(2)} s/frame · falta ${fmtTime(eta)}   \r`);
      }
    }
    process.stdout.write('\n');
    if (usePipe) {
      ffmpeg.stdin.end();
      console.log('   frames enviados; à espera que o ffmpeg termine a codificação...');
      const te = Date.now();
      await ffDone;
      console.log(`   ffmpeg concluído em ${fmtTime((Date.now() - te) / 1000)}`);
    }
  } finally {
    await browser.close();
    await server.close();
    if (ffmpeg && ffmpeg.exitCode === null) ffmpeg.kill('SIGKILL');
  }

  if (usePipe) {
    // nada a limpar
  } else {
    console.log('🎞️  Codificando com ffmpeg...');
    const inputs = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(opts.fps), '-start_number', '0', '-i', path.join(framesDir, 'frame_%05d.png')];
    if (useAudio) inputs.push('-i', path.resolve(ROOT, opts.audio));
    let ffArgs;
    if (opts.codec === 'gif') {
      ffArgs = [...inputs, '-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', out];
    } else {
      ffArgs = [...inputs];
      if (codec.vf) ffArgs.push('-vf', codec.vf);
      ffArgs.push(...codec.args(opts));
      if (useAudio) ffArgs.push('-c:a', opts.codec === 'vp9' ? 'libopus' : 'aac', '-b:a', '192k', '-shortest');
      ffArgs.push(out);
    }
    await new Promise((resolve, reject) => {
      const p = spawn('ffmpeg', ffArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('error', reject);
      p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg terminou com código ${code}\n${err.slice(-3000)}`))));
    });
    if (!keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
    else console.log(`   Frames PNG guardados em ${path.relative(ROOT, framesDir)}`);
  }

  const st = fs.statSync(out);
  console.log(`\n✅ Pronto: ${out} (${fmtBytes(st.size)})`);
  for (const line of probe(out).split('\n')) console.log(`   ${line}`);
  console.log('');
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}\n`);
  process.exit(1);
});
