import * as THREE from 'three';

export const TAU = Math.PI * 2;

/** PRNG determinístico (mulberry32) — nada de Math.random: o frame tem de ser reprodutível. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cria uma CanvasTexture desenhada por `draw(ctx, w, h)`. */
export function canvasTex(w, h, draw, { srgb = true, wrap = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Sprite radial branco→cor→transparente (para glows aditivos e partículas). */
export function glowTexture(rgb = '255,255,255', size = 128, core = 0.0) {
  return canvasTex(size, size, (ctx) => {
    const c = size / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(Math.max(0.02, core), `rgba(${rgb},0.85)`);
    g.addColorStop(0.35, `rgba(${rgb},0.28)`);
    g.addColorStop(0.7, `rgba(${rgb},0.06)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }, { srgb: true });
}

/** Ruído de valor suave (determinístico). */
export function valueNoise(seed) {
  const r = rng(seed);
  const N = 64;
  const grid = new Float32Array(N * N);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  const g = (x, y) => grid[((y & 63) * N) + (x & 63)];
  const val = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = sm(xf), v = sm(yf);
    const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  };
  return (x, y, oct = 4) => {
    let amp = 1, f = 1, sum = 0, norm = 0;
    for (let o = 0; o < oct; o++) {
      sum += val(x * f + o * 13.7, y * f + o * 7.3) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  };
}

/** Interpolação de uma tabela [[pos, [r,g,b]], …] (pos 0..1). */
export function ramp(stops, t) {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [p0, c0] = stops[i - 1], [p1, c1] = stops[i];
      const k = (t - p0) / Math.max(1e-6, p1 - p0);
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k];
    }
  }
  return stops[stops.length - 1][1];
}

export const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

// ───────────────────────────── Texto gravado (moeda) ─────────────────────────
function engrave(ctx, text, x, y, fill = 'rgba(196,140,54,0.95)') {
  ctx.fillStyle = 'rgba(60,34,6,0.7)';
  ctx.fillText(text, x + 3, y + 4);
  ctx.fillStyle = 'rgba(255,240,190,0.95)';
  ctx.fillText(text, x - 1.5, y - 2);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function arcEngrave(ctx, text, cx, cy, r, center, spread, flip, font, fill) {
  const n = text.length;
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const dir = flip ? -1 : 1;
    const a = center + dir * spread * (f - 0.5);
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2));
    engrave(ctx, text[i], 0, 0, fill);
    ctx.restore();
  }
  ctx.restore();
}

function diamond(ctx, x, y, s) {
  const pts = [[0, -s], [s * 0.62, 0], [0, s], [-s * 0.62, 0]];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(70,42,10,0.75)';
  ctx.fill();
  ctx.translate(-1.6, -2);
  ctx.fillStyle = 'rgba(255,234,170,0.95)';
  ctx.fill();
  ctx.translate(0.8, 1);
  ctx.fillStyle = 'rgba(190,132,48,0.95)';
  ctx.fill();
  ctx.restore();
}

/** Face da moeda (1024×1024): ouro gravado com “AURUM · MMXXVI”. */
export function coinFaceTexture() {
  return canvasTex(1024, 1024, (ctx) => {
    const C = 512, R = 500, tau = TAU;

    const base = ctx.createRadialGradient(C - 140, C - 160, 30, C, C, R);
    base.addColorStop(0, '#fff0bd');
    base.addColorStop(0.3, '#f6cf6e');
    base.addColorStop(0.62, '#d59a36');
    base.addColorStop(0.88, '#a86f1e');
    base.addColorStop(1, '#7d4f12');
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(C, C, R, 0, tau);
    ctx.fill();

    const sheen = ctx.createLinearGradient(100, 80, 900, 960);
    sheen.addColorStop(0, 'rgba(255,250,220,0.30)');
    sheen.addColorStop(0.35, 'rgba(255,240,200,0)');
    sheen.addColorStop(0.65, 'rgba(60,30,0,0)');
    sheen.addColorStop(1, 'rgba(40,20,0,0.32)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(C, C, R, 0, tau);
    ctx.fill();

    const groove = (r, lw) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#4a2c08';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(C + 1.5, C + 2, r, 0, tau);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#ffe7a6';
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      ctx.arc(C - 1.2, C - 1.6, r, 0, tau);
      ctx.stroke();
      ctx.restore();
    };
    const tick = (a, r1, r2, lw, color = '#ffe9ad', dark = '#4a2c08') => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = lw;
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = dark;
      ctx.beginPath();
      ctx.moveTo(C + 1.5 + r1 * Math.cos(a), C + 2 + r1 * Math.sin(a));
      ctx.lineTo(C + 1.5 + r2 * Math.cos(a), C + 2 + r2 * Math.sin(a));
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(C - 1 + r1 * Math.cos(a), C - 1.2 + r1 * Math.sin(a));
      ctx.lineTo(C - 1 + r2 * Math.cos(a), C - 1.2 + r2 * Math.sin(a));
      ctx.stroke();
      ctx.restore();
    };

    groove(487, 8);
    groove(472, 4);
    groove(458, 2.5);
    for (let i = 0; i < 96; i++) tick((i / 96) * tau, 436, 455, i % 4 === 0 ? 7 : 4);
    groove(430, 3.5);
    groove(414, 2);

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * tau;
      const x = C + 384 * Math.cos(a), y = C + 384 * Math.sin(a);
      const rr = i % 3 === 0 ? 5.4 : 3.4;
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#3d2406';
      ctx.beginPath();
      ctx.arc(x + 1.5, y + 2, rr, 0, tau);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffe9ad';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1.2, rr, 0, tau);
      ctx.fill();
      ctx.restore();
    }
    groove(352, 3);

    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * tau;
      const long = i % 2 === 0;
      tick(a, long ? 208 : 240, long ? 336 : 322, long ? 6 : 4);
    }
    groove(200, 5);
    groove(186, 2.5);

    const serif = "600 64px Didot, 'Bodoni 72', Georgia, serif";
    arcEngrave(ctx, 'AURUM', C, C, 388, -Math.PI / 2, 0.86, false, serif, 'rgba(190,132,46,0.96)');
    arcEngrave(ctx, '· MMXXVI ·', C, C, 392, Math.PI / 2, 0.74, true, "600 44px Didot, 'Bodoni 72', Georgia, serif", 'rgba(190,132,46,0.96)');

    ctx.save();
    ctx.font = "400 232px Didot, 'Bodoni 72', Georgia, serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    engrave(ctx, 'A', C, C + 10, 'rgba(186,126,42,0.97)');
    ctx.restore();

    for (const sx of [-1, 1]) {
      diamond(ctx, C + sx * 152, C - 4, 11);
      diamond(ctx, C + sx * 164, C + 56, 6.5);
      diamond(ctx, C + sx * 164, C - 64, 6.5);
    }

    const spec = ctx.createRadialGradient(C - 170, C - 190, 10, C - 170, C - 190, 430);
    spec.addColorStop(0, 'rgba(255,252,235,0.36)');
    spec.addColorStop(0.4, 'rgba(255,240,200,0.12)');
    spec.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.arc(C, C, R, 0, tau);
    ctx.fill();
  });
}

/** Bordo serrilhado da moeda (faixas verticais). */
export function coinEdgeTexture() {
  return canvasTex(512, 32, (ctx, w, h) => {
    ctx.fillStyle = '#8a5a1a';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = '#5f3c0e';
      ctx.fillRect(x, 0, 2.6, h);
      ctx.fillStyle = '#e9b657';
      ctx.fillRect(x + 2.6, 0, 2.6, h);
      ctx.fillStyle = '#ffe6a8';
      ctx.fillRect(x + 4.4, 0, 1.6, h);
    }
    const sh = ctx.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,240,200,0.25)');
    sh.addColorStop(0.5, 'rgba(255,240,200,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, w, h);
  }, { wrap: true });
}

/** Moeda 3D (o eixo de rotação é Y; roda com `coin.rotation.y`). */
export function makeCoin(radius, thickness, bumpScale = 0.7) {
  const faceTex = coinFaceTexture();
  const edgeTex = coinEdgeTexture();
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    bumpMap: faceTex,
    bumpScale,
    metalness: 1,
    roughness: 0.26,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.2,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    map: edgeTex,
    bumpMap: edgeTex,
    bumpScale: bumpScale * 0.8,
    metalness: 1,
    roughness: 0.32,
    envMapIntensity: 1.0,
  });
  const coin = new THREE.Group();
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 128, 1, true).rotateX(Math.PI / 2), edgeMat);
  const front = new THREE.Mesh(new THREE.CircleGeometry(radius, 128), faceMat);
  front.position.z = thickness / 2 + 0.0005;
  const back = new THREE.Mesh(new THREE.CircleGeometry(radius, 128), faceMat);
  back.rotation.y = Math.PI;
  back.position.z = -thickness / 2 - 0.0005;
  coin.add(edge, front, back);
  return coin;
}

/** Grelha de pontos — utilitário para partículas determinísticas. */
export function makePoints(positions, color, size, map, { opacity = 1, additive = true } = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}
