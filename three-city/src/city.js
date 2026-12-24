// CIDADE AURUM — plano-sequência de 600 s numa avenida, com pessoas, carros, semáforo, chuva e amanhecer.
// Tudo é função pura de t (segundos, 0…600). Aleatoriedade só via rng(seed) na construção.
import * as THREE from 'three';
import { TAU, rng, canvasTex, glowTexture, clamp, smooth } from './lib.js';
import { createMetaHuman } from './metahuman.js';

export const DURATION = 600;
export const SHOT = 3; // 200 planos de 3,000 s

// ─────────────────────────── Estados de luz/atmosfera ───────────────────────────
const hex = (h) => new THREE.Color(h);
const RAW_KEYS = [
  { t: 0, top: '#1a1e4c', mid: '#6a3f72', hor: '#ff9c58', fog: '#3b2a4c', hs: '#8a78c8', hg: '#3a2622', hi: 0.85, key: '#ffb070', ki: 1.3, neon: 0.72, win: 0.75, rain: 0, stars: 0.35, wet: 0.05, lamp: 0.55, moon: 0.35, streak: 0.3 },
  { t: 45, top: '#101a44', mid: '#3b2c64', hor: '#e06e50', fog: '#242346', hs: '#6c74c2', hg: '#241c2c', hi: 0.68, key: '#ff9a6a', ki: 0.8, neon: 0.93, win: 0.95, rain: 0, stars: 0.6, wet: 0.14, lamp: 0.85, moon: 0.7, streak: 0.55 },
  { t: 85, top: '#050a20', mid: '#0a1334', hor: '#18265a', fog: '#0b1228', hs: '#3b4f9c', hg: '#141626', hi: 0.52, key: '#9fb6ff', ki: 0.6, neon: 1.0, win: 1.0, rain: 0, stars: 1.0, wet: 0.38, lamp: 1.0, moon: 1.0, streak: 0.85 },
  { t: 350, top: '#050a20', mid: '#0a1334', hor: '#18265a', fog: '#0b1228', hs: '#3b4f9c', hg: '#141626', hi: 0.52, key: '#9fb6ff', ki: 0.6, neon: 1.0, win: 1.0, rain: 0, stars: 1.0, wet: 0.4, lamp: 1.0, moon: 1.0, streak: 0.9 },
  { t: 384, top: '#040811', mid: '#091120', hor: '#14203a', fog: '#0d1626', hs: '#4a5f8c', hg: '#11151e', hi: 0.5, key: '#8fa6d8', ki: 0.5, neon: 1.05, win: 1.05, rain: 1, stars: 0.12, wet: 1.0, lamp: 1.1, moon: 0.2, streak: 1.0 },
  { t: 454, top: '#040811', mid: '#091120', hor: '#14203a', fog: '#0d1626', hs: '#4a5f8c', hg: '#11151e', hi: 0.5, key: '#8fa6d8', ki: 0.5, neon: 1.05, win: 1.05, rain: 1, stars: 0.12, wet: 1.0, lamp: 1.1, moon: 0.2, streak: 1.0 },
  { t: 486, top: '#0a1230', mid: '#2a2a5c', hor: '#b2546c', fog: '#2a2444', hs: '#6a68b0', hg: '#221a28', hi: 0.66, key: '#ffa070', ki: 0.85, neon: 0.82, win: 0.85, rain: 0.1, stars: 0.4, wet: 0.8, lamp: 0.8, moon: 0.5, streak: 0.8 },
  { t: 530, top: '#182a5c', mid: '#7a4a6a', hor: '#ffb262', fog: '#4a3550', hs: '#9a8ad0', hg: '#3a2a22', hi: 0.8, key: '#ffc070', ki: 1.25, neon: 0.55, win: 0.6, rain: 0, stars: 0.1, wet: 0.5, lamp: 0.5, moon: 0.2, streak: 0.6 },
  { t: 600, top: '#182a5c', mid: '#7a4a6a', hor: '#ffb262', fog: '#4a3550', hs: '#9a8ad0', hg: '#3a2a22', hi: 0.8, key: '#ffc070', ki: 1.25, neon: 0.55, win: 0.6, rain: 0, stars: 0.1, wet: 0.5, lamp: 0.5, moon: 0.2, streak: 0.6 },
];
const COLOR_FIELDS = ['top', 'mid', 'hor', 'fog', 'hs', 'hg', 'key'];
const NUM_FIELDS = ['hi', 'ki', 'neon', 'win', 'rain', 'stars', 'wet', 'lamp', 'moon', 'streak'];
const KEYS = RAW_KEYS.map((k) => {
  const o = { t: k.t };
  for (const f of COLOR_FIELDS) o[f] = hex(k[f]);
  for (const f of NUM_FIELDS) o[f] = k[f];
  return o;
});
const STATE = {};
for (const f of COLOR_FIELDS) STATE[f] = new THREE.Color();
for (const f of NUM_FIELDS) STATE[f] = 0;

function sampleState(t) {
  t = clamp(t, 0, 600);
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const k = smooth(a.t, b.t, t);
  for (const f of COLOR_FIELDS) STATE[f].copy(a[f]).lerp(b[f], k);
  for (const f of NUM_FIELDS) STATE[f] = a[f] + (b[f] - a[f]) * k;
  return STATE;
}

// ─────────────────────────── Pequenos utilitários ───────────────────────────
const rgbStr = (css) => {
  const c = new THREE.Color(css);
  return `${Math.round(c.r ** (1 / 2.2) * 255)},${Math.round(c.g ** (1 / 2.2) * 255)},${Math.round(c.b ** (1 / 2.2) * 255)}`;
};
const MOD = (x, m) => ((x % m) + m) % m;

function neonText(ctx, text, x, y, font, color, glow = 20, spacing = '0px') {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = spacing;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.shadowBlur = glow * 0.35;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(text, x, y);
  ctx.restore();
}

// ─────────────────────────── Texturas procedurais ───────────────────────────
const SHOPS = [
  ['CAFÉ AURORA', '#ffb347'], ['LIVRARIA LUAR', '#37d5e9'], ['HOTEL ÍRIS', '#ff5f9e'], ['BAR NOITE', '#b58cff'],
  ['FLORES DA PRAÇA', '#ffd166'], ['TÁXI 24H', '#ffd166'], ['PADARIA CENTRAL', '#ffb347'], ['GALERIA NORTE', '#37d5e9'],
  ['BISTRÔ LUZ', '#ff9a52'], ['FARMÁCIA', '#5cf2b8'], ['MUSIC HALL', '#ff5f9e'], ['CINEMA AURUM', '#ffc35a'],
];

function facadeTex(seed, shopName, shopCol) {
  const r = rng(seed);
  return canvasTex(512, 1024, (ctx, w, h) => {
    const tau = TAU;
    const brick = r() < 0.28;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (brick) { g.addColorStop(0, '#231a25'); g.addColorStop(1, '#2d2029'); }
    else { g.addColorStop(0, '#0b1220'); g.addColorStop(0.6, '#111a2c'); g.addColorStop(1, '#172033'); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = `rgba(${brick ? '10,8,12' : '4,8,16'},${(0.05 + r() * 0.08).toFixed(2)})`;
      ctx.fillRect(r() * w, r() * h, 20 + r() * 90, 8 + r() * 40);
    }
    ctx.fillStyle = 'rgba(32,46,70,0.85)';
    ctx.fillRect(0, 0, w, 22);
    const shopH = 250;
    const floors = 8 + Math.floor(r() * 4);
    const cols = 4;
    const top = 40, bottom = h - shopH - 26;
    const cw = w / cols, ch = (bottom - top) / floors;
    const warm = ['#ffcf85', '#ffbe66', '#ffd9a2', '#ffb45a'];
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.2, y = top + f * ch + ch * 0.18, ww = cw * 0.6, wh = ch * 0.64;
        if (r() < 0.44) {
          const cool = r() < 0.12;
          const col = cool ? (r() < 0.5 ? '#9fe6f5' : '#bfeffc') : warm[Math.floor(r() * 4)];
          const wg = ctx.createLinearGradient(0, y, 0, y + wh);
          wg.addColorStop(0, col);
          wg.addColorStop(1, cool ? '#3d8ea6' : '#cf8236');
          ctx.fillStyle = wg;
          ctx.fillRect(x, y, ww, wh);
          if (r() < 0.3) { ctx.fillStyle = 'rgba(10,14,24,0.55)'; ctx.fillRect(x, y, ww * (0.3 + r() * 0.4), wh); }
          if (r() < 0.35) { ctx.fillStyle = 'rgba(10,12,20,0.5)'; ctx.fillRect(x, y + wh * 0.46, ww, 3); }
        } else {
          ctx.fillStyle = r() < 0.5 ? '#070c18' : '#0a1222';
          ctx.fillRect(x, y, ww, wh);
          ctx.fillStyle = 'rgba(70,100,140,0.16)';
          ctx.fillRect(x, y, ww, wh * 0.24);
        }
        ctx.strokeStyle = 'rgba(4,7,14,0.9)';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, ww, wh);
        ctx.fillStyle = 'rgba(42,56,82,0.55)';
        ctx.fillRect(x - 6, y + wh + 2, ww + 12, 5);
      }
    }
    // rés-do-chão
    const sy = h - shopH;
    ctx.fillStyle = 'rgba(6,10,18,0.96)';
    ctx.fillRect(0, sy, w, shopH);
    const sg = ctx.createLinearGradient(0, sy + 78, 0, h - 24);
    sg.addColorStop(0, shopCol);
    sg.addColorStop(1, 'rgba(22,16,12,0.85)');
    ctx.save();
    ctx.shadowColor = shopCol;
    ctx.shadowBlur = 26;
    ctx.fillStyle = sg;
    ctx.fillRect(24, sy + 78, w * 0.62, shopH - 104);
    ctx.restore();
    ctx.fillStyle = 'rgba(6,10,18,0.9)';
    for (let i = 1; i < 5; i++) ctx.fillRect(24 + w * 0.62 * (i / 5) - 3, sy + 78, 6, shopH - 104);
    ctx.fillStyle = 'rgba(6,8,14,0.6)';
    for (let i = 0; i < 3; i++) {
      const px = 46 + r() * (w * 0.52), ph = 56 + r() * 42;
      ctx.fillRect(px, h - 28 - ph, 24, ph);
      ctx.beginPath();
      ctx.arc(px + 12, h - 28 - ph - 11, 12, 0, tau);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(10,16,28,0.95)';
    ctx.fillRect(w * 0.74, sy + 92, w * 0.18, shopH - 118);
    ctx.fillStyle = shopCol;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(w * 0.755, sy + 104, w * 0.15, 74);
    ctx.globalAlpha = 1;
    // tabuleta
    ctx.fillStyle = 'rgba(5,8,15,0.96)';
    ctx.fillRect(10, sy + 12, w - 20, 62);
    ctx.strokeStyle = shopCol;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.strokeRect(10, sy + 12, w - 20, 62);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.font = "700 40px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '5px';
    ctx.shadowColor = shopCol;
    ctx.shadowBlur = 16;
    ctx.fillStyle = shopCol;
    ctx.fillText(shopName, w / 2, sy + 45);
    ctx.fillText(shopName, w / 2, sy + 45);
    ctx.shadowBlur = 5;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(shopName, w / 2, sy + 45);
    ctx.restore();
  });
}

function vSignTex(text, color) {
  const chars = [...text];
  const w = 128, ch = 112, h = chars.length * ch + 56;
  return canvasTex(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    neonText(ctx, chars.join('\n'), 0, 0, '1px sans-serif', color, 0); // noop (evita otimização)
    ctx.save();
    ctx.font = "800 86px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chars.forEach((c, i) => {
      const y = 28 + ch * (i + 0.5);
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
      ctx.fillStyle = color;
      ctx.fillText(c, w / 2, y);
      ctx.fillText(c, w / 2, y);
      ctx.shadowBlur = 6;
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillText(c, w / 2, y);
    });
    ctx.restore();
  });
}

function marqueeTex() {
  return canvasTex(1024, 240, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a1008');
    g.addColorStop(0.5, '#0e0905');
    g.addColorStop(1, '#1a1008');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 22);
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = '#ffc35a';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(16, 16, w - 32, h - 32, 16);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(34, 34, w - 68, h - 68, 10);
    ctx.stroke();
    ctx.restore();
    // lâmpadas da marquise
    for (let i = 0; i < 30; i++) {
      const x = 40 + (i / 29) * (w - 80);
      for (const y of [26, h - 26]) {
        const bg = ctx.createRadialGradient(x, y, 0, x, y, 13);
        bg.addColorStop(0, 'rgba(255,255,240,1)');
        bg.addColorStop(0.35, 'rgba(255,214,130,0.95)');
        bg.addColorStop(1, 'rgba(255,180,70,0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, TAU);
        ctx.fill();
      }
    }
    // AURUM
    ctx.save();
    ctx.font = "400 132px Didot, 'Bodoni 72', Georgia, serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '18px';
    const tg = ctx.createLinearGradient(0, 62, 0, 190);
    tg.addColorStop(0, '#fff4d6');
    tg.addColorStop(0.45, '#f4cf7c');
    tg.addColorStop(1, '#c98d34');
    ctx.shadowColor = 'rgba(255,185,85,0.9)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = tg;
    ctx.fillText('AURUM', w / 2 + 9, 126);
    ctx.restore();
    ctx.save();
    ctx.font = "700 23px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '5px';
    ctx.fillStyle = '#6fe6ff';
    ctx.shadowColor = '#37d5e9';
    ctx.shadowBlur = 14;
    ctx.fillText('CINEMA', 118, 66);
    ctx.fillText('ESTREIA 20H', w - 132, 66);
    ctx.restore();
  });
}

function skylineTex() {
  const r = rng(555);
  return canvasTex(2048, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    let x = -10;
    while (x < w) {
      const bw = 14 + r() * 34, bh = 26 + Math.pow(r(), 1.5) * 118;
      ctx.fillStyle = ['#0a1226', '#0c162e', '#0e1a34'][Math.floor(r() * 3)];
      ctx.fillRect(x, h - bh, bw, bh);
      if (r() < 0.22) ctx.fillRect(x + bw * 0.45, h - bh - 14, 2, 14);
      for (let wy = h - bh + 7; wy < h - 8; wy += 8) {
        for (let wx = x + 4; wx < x + bw - 4; wx += 6) {
          if (r() < 0.16) {
            ctx.fillStyle = r() < 0.18 ? 'rgba(150,225,245,0.7)' : 'rgba(255,205,130,0.7)';
            ctx.fillRect(wx, wy, 2.4, 3);
          }
        }
      }
      x += bw + r() * 5;
    }
  });
}

function streakTex() {
  return canvasTex(64, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(w / 2, 0, w * 0.42, h, 0, 0, Math.PI, false);
    ctx.fill();
    ctx.filter = 'blur(4px)';
    ctx.fill();
  });
}

function rainTex() {
  return canvasTex(8, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(190,230,255,0)');
    g.addColorStop(0.5, 'rgba(200,235,255,0.9)');
    g.addColorStop(1, 'rgba(220,245,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(w / 2 - 1.2, 0, 2.4, h);
  });
}

function tileTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#161d2c';
    ctx.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '40,52,74' : '8,12,20'},${(0.1 + r() * 0.15).toFixed(2)})`; ctx.fillRect(r() * w, r() * h, 10 + r() * 30, 6 + r() * 20); }
    ctx.strokeStyle = 'rgba(6,9,16,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    ctx.strokeStyle = 'rgba(70,90,120,0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  }, { wrap: true });
}

function zebraTex() {
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(214,220,226,0.78)';
      ctx.fillRect(i * 32 + 6, 6, 17, h - 12);
    }
    const r = rng(6);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(0,0,0,${(0.15 + r() * 0.35).toFixed(2)})`; ctx.fillRect(r() * w, r() * h, 3 + r() * 12, 2 + r() * 8); }
  });
}

function blobTex() {
  return canvasTex(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// ─────────────────────────── Cena ───────────────────────────
export function createCity(env, aspect = 9 / 16) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.4;
  scene.fog = new THREE.Fog(0x0b1228, 26, 128);
  scene.background = new THREE.Color(0x050a20);

  const camera = new THREE.PerspectiveCamera(42, aspect, 0.08, 500);
  camera.position.set(0, 2.9, 14.2);

  // ── Luzes ──
  const hemi = new THREE.HemisphereLight(0x3b4f9c, 0x141626, 0.52);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0x9fb6ff, 0.6);
  key.position.set(-12, 22, 10);
  scene.add(key);
  const warmA = new THREE.PointLight(0xffb060, 60, 26, 2); // candeeiro da passadeira
  warmA.position.set(-4.0, 5.1, 7);
  scene.add(warmA);
  const warmB = new THREE.PointLight(0xffb060, 50, 24, 2); // candeeiro direito
  warmB.position.set(4.0, 5.1, 7);
  scene.add(warmB);
  const cinemaLight = new THREE.PointLight(0xffc070, 90, 30, 2); // marquise do cinema
  cinemaLight.position.set(6.2, 5.4, -19.5);
  scene.add(cinemaLight);
  const cyanLight = new THREE.PointLight(0x37d5e9, 35, 22, 2); // néon ciano do lado direito
  cyanLight.position.set(5.6, 4.2, -6);
  scene.add(cyanLight);

  // ── Céu (shader) ──
  const skyU = {
    uTop: { value: new THREE.Color(0x050a20) }, uMid: { value: new THREE.Color(0x0a1334) }, uHor: { value: new THREE.Color(0x18265a) },
    uGlow: { value: new THREE.Color(0x2a4a8a) }, uStars: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 280),
    new THREE.ShaderMaterial({
      uniforms: skyU,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGlow; uniform float uStars;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec3 col = mix(uHor, uMid, smoothstep(0.275, 0.48, vUv.y));
          col = mix(col, uTop, smoothstep(0.48, 0.80, vUv.y));
          float d = distance(vUv * vec2(1.7, 1.0), vec2(0.85, 0.31));
          col += uGlow * exp(-d * d * 11.0) * 0.9;
          vec2 g = floor(vUv * vec2(760.0, 420.0));
          float h = hash(g);
          float star = step(0.9972, h) * smoothstep(0.4, 0.68, vUv.y);
          col += vec3(0.78,0.86,1.0) * star * uStars * (0.45 + 0.55 * fract(h * 91.7));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  sky.position.set(0, 62, -185);
  scene.add(sky);

  // lua
  const moon = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false, transparent: true }));
  moon.position.set(-44, 86, -182);
  scene.add(moon);
  const moonGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture('190,210,255', 128, 0.05), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  moonGlow.scale.set(42, 42, 1);
  moonGlow.position.copy(moon.position);
  moonGlow.position.z += 1;
  scene.add(moonGlow);

  // skyline distante
  const skyline = new THREE.Mesh(new THREE.PlaneGeometry(300, 23.5), new THREE.MeshBasicMaterial({ map: skylineTex(), color: 0x93a0c0, transparent: true, fog: false, depthWrite: false, opacity: 0.95 }));
  skyline.position.set(0, 11.75, -141);
  scene.add(skyline);

  // ── Chão: estrada, passeios, lancis, passadeira, linhas ──
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8, 170), new THREE.MeshStandardMaterial({ color: 0x0a0f1b, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.55 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -60);
  scene.add(road);

  const tTex = tileTex();
  tTex.repeat.set(5, 180);
  const walkMat = new THREE.MeshStandardMaterial({ map: tTex, color: 0xb8c2d8, roughness: 0.9, metalness: 0.05 });
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 170), walkMat);
    sw.position.set(s * 6.2, 0.07, -60);
    scene.add(sw);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 170), new THREE.MeshStandardMaterial({ color: 0x39445c, roughness: 0.8 }));
    curb.position.set(s * 4.0, 0.085, -60);
    scene.add(curb);
  }
  // passadeira
  const zebra = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.8), new THREE.MeshBasicMaterial({ map: zebraTex(), transparent: true, opacity: 0.82, depthWrite: false }));
  zebra.rotation.x = -Math.PI / 2;
  zebra.position.set(0, 0.018, 6.4);
  scene.add(zebra);
  // linha de stop
  const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 0.32), new THREE.MeshBasicMaterial({ color: 0xc9ccd2, transparent: true, opacity: 0.7 }));
  stopLine.rotation.x = -Math.PI / 2;
  stopLine.position.set(0, 0.016, 8.9);
  scene.add(stopLine);
  // tracejado central (InstancedMesh)
  const dashGeo = new THREE.PlaneGeometry(0.13, 2.0).rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xc9a24a, transparent: true, opacity: 0.55 });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 34);
  const M4 = new THREE.Matrix4();
  for (let i = 0; i < 34; i++) { M4.makeTranslation(0, 0.014, 10.5 - i * 4.2); dashes.setMatrixAt(i, M4); }
  scene.add(dashes);

  // ── Edifícios ──
  const plainMat = new THREE.MeshStandardMaterial({ color: 0x0a101c, roughness: 0.95 });
  const facMats = [];
  const buildings = [];
  const RIGHT = [
    [23, 9, 22, 0], [14, 8, 16, 1], [6, 7, 26, 2], [-1, 8, 14, 3], [-9, 5, 19, 4], [-14, 13, 17, 11, 1], [-27, 10, 28, 5], [-37, 9, 20, 6],
    [-46, 12, 32, 7], [-58, 10, 18, 8], [-68, 11, 24, 9], [-79, 10, 30, 10], [-89, 12, 20, 2], [-101, 14, 26, 0],
  ];
  const LEFT = [
    [23, 10, 18, 5], [13, 9, 27, 6], [4, 8, 15, 4], [-4, 10, 23, 8], [-14, 9, 17, 9], [-23, 11, 31, 10], [-34, 9, 19, 0], [-43, 10, 25, 1],
    [-53, 12, 16, 2], [-65, 10, 29, 3], [-75, 11, 21, 4], [-86, 12, 27, 5], [-98, 16, 22, 6],
  ];
  const addBuilding = (side, z0, len, h, shopIdx, seed, cinema = false) => {
    const [name, col] = SHOPS[shopIdx];
    const tex = facadeTex(seed, name, col);
    const fac = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.9, metalness: 0.05 });
    facMats.push(fac);
    const mats = side > 0
      ? [plainMat, fac, plainMat, plainMat, plainMat, plainMat]
      : [fac, plainMat, plainMat, plainMat, plainMat, plainMat];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(9, h, len - 0.25), mats);
    mesh.position.set(side * 12.9, h / 2, z0 - len / 2);
    scene.add(mesh);
    buildings.push({ side, z0, len, h, cinema });
  };
  RIGHT.forEach((b, i) => addBuilding(1, b[0], b[1], b[2], b[3], 100 + i, b[4] === 1));
  LEFT.forEach((b, i) => addBuilding(-1, b[0], b[1], b[2], b[3], 200 + i));

  // ── Marquise do cinema (AURUM) ──
  const mqTex = marqueeTex();
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 2.3), new THREE.MeshBasicMaterial({ map: mqTex, transparent: true }));
  marquee.position.set(8.32, 6.6, -20);
  marquee.rotation.y = -Math.PI / 2;
  scene.add(marquee);
  const mqGlowMat = new THREE.MeshBasicMaterial({ map: glowTexture('255,180,85', 128, 0.08), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mqGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mqGlowMat);
  mqGlow.scale.set(13, 5.4, 1);
  mqGlow.position.set(8.0, 6.6, -20);
  mqGlow.rotation.y = -Math.PI / 2;
  scene.add(mqGlow);
  // poça de luz quente no passeio em frente ao cinema
  const mqPool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 12), new THREE.MeshBasicMaterial({ map: glowTexture('255,176,86', 256, 0.1), transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
  mqPool.rotation.x = -Math.PI / 2;
  mqPool.position.set(5.9, 0.165, -20);
  scene.add(mqPool);

  // ── Letreiros verticais de néon ──
  const VSIGNS = [
    [1, 3.2, 7.4, 'BAR', '#ff5f9e'], [1, -11, 8.0, 'HOTEL', '#37d5e9'], [1, -33, 6.9, 'TÁXI', '#ffd166'], [1, -49, 7.8, 'CAFÉ', '#ffb347'], [1, -70, 7.1, 'CINE', '#ff5f9e'],
    [-1, -8, 7.6, 'LIVROS', '#37d5e9'], [-1, -26, 7.0, 'FLORES', '#ffb347'], [-1, -44, 7.8, 'MÚSICA', '#b58cff'], [-1, -62, 7.0, 'VINHO', '#ff5f9e'], [-1, -84, 7.8, '24H', '#5cf2b8'],
  ];
  const flickers = [];
  const streaks = [];
  const streakT = streakTex();
  for (const [side, z, y, text, col] of VSIGNS) {
    const tex = vSignTex(text, col);
    const hgt = 0.82 * (tex.image.height / tex.image.width);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.82, hgt), mat);
    sign.position.set(side * 7.95, y, z);
    scene.add(sign);
    const gmat = new THREE.MeshBasicMaterial({ map: glowTexture(rgbStr(col), 128, 0.1), transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gmat);
    glow.scale.set(2.6, hgt + 1.3, 1);
    glow.position.set(side * 7.9, y, z - 0.05);
    scene.add(glow);
    const ph = z * 0.7 + side;
    flickers.push({ mat, gmat, base: 1, ph, gbase: 0.34 });
    // reflexo no asfalto (aumenta com a chuva)
    const sMat = new THREE.MeshBasicMaterial({ map: streakT, color: col, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 5.6), sMat);
    st.rotation.x = -Math.PI / 2;
    st.position.set(side * 3.1, 0.03, z + 3.3);
    scene.add(st);
    streaks.push({ mat: sMat, ph, base: 0.5 });
  }

  // ── Candeeiros ──
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x0b111c, roughness: 0.6, metalness: 0.6 });
  const lampGlowMats = [];
  const poolMats = [];
  const LAMP_Z = [7, -7, -21, -35, -49, -63, -77, -91, -105];
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 5.2, 8);
  const armGeo = new THREE.BoxGeometry(0.95, 0.07, 0.07);
  const glowTexWarm = glowTexture('255,196,120', 128, 0.06);
  const poolTexWarm = glowTexture('255,186,105', 128, 0.04);
  for (const s of [-1, 1]) {
    for (const z of LAMP_Z) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(s * 4.72, 2.74, z);
      scene.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(s * 4.3, 5.3, z);
      scene.add(arm);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2ae, fog: false }));
      head.position.set(s * 3.9, 5.24, z);
      scene.add(head);
      const gm = new THREE.MeshBasicMaterial({ map: glowTexWarm, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm);
      glow.scale.setScalar(3.4);
      glow.position.set(s * 3.9, 5.15, z);
      scene.add(glow);
      lampGlowMats.push({ mat: gm, ph: z * 0.3 + s });
      const pm = new THREE.MeshBasicMaterial({ map: poolTexWarm, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), pm);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(s * 3.1, 0.028, z);
      scene.add(pool);
      poolMats.push({ mat: pm, ph: z * 0.3 + s });
    }
  }

  // ── Semáforo (ciclo de 16 s: verde 0–8, âmbar 8–9,2, vermelho 9,2–16) ──
  const SIG_T = 15, SIG_GREEN = 7.6, SIG_AMBER = 8.6, PED_START = 8.8, PED_END = 15.0;
  const sigPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 3.2, 8), poleMat);
  sigPole.position.set(4.62, 1.6, 9.75);
  scene.add(sigPole);
  const sigHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.02, 0.26), new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.7 }));
  sigHead.position.set(4.62, 3.55, 9.75);
  scene.add(sigHead);
  const lampMats = [0xff3b30, 0xffb020, 0x2fe07a].map((c) => new THREE.MeshBasicMaterial({ color: c, fog: false }));
  const sigLamps = lampMats.map((m, i) => {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.105, 20), m);
    lamp.position.set(4.62, 3.86 - i * 0.3, 9.885);
    scene.add(lamp);
    return lamp;
  });
  const sigGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture('255,255,255', 128, 0.05), color: 0x2fe07a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sigGlow.scale.setScalar(1.9);
  sigGlow.position.set(4.62, 3.6, 9.95);
  scene.add(sigGlow);

  // ── Carros (trajetórias pré-simuladas com semáforo) ──
  const carBlobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1322, roughness: 0.12, metalness: 0.85, envMapIntensity: 0.9 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.9 });
  const headTex = glowTexture('255,236,200', 128, 0.04);
  const tailTex = glowTexture('255,60,50', 128, 0.04);
  const carBodyGeo = new THREE.BoxGeometry(1.72, 0.5, 3.9);
  const carCabinGeo = new THREE.BoxGeometry(1.54, 0.46, 1.95);
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12).rotateZ(Math.PI / 2);
  const CAR_COLORS = [0xe0a43a, 0x22304e, 0x7a2230, 0xd8d2c4, 0x1f6f78, 0x2a2e38, 0xe0a43a, 0x3a4a6a, 0x8a2a4a, 0xc8c2b4, 0x1f5a6a, 0x33384a];
  const cars = [];
  const DT = 0.05, SAMPLES = Math.ceil(DURATION / DT) + 2;
  const simCar = (dir, s0, vmax) => {
    const sStop = dir > 0 ? 10.6 : 8.75; // coordenada s = dir*z
    let s = s0, v = vmax;
    const arr = new Float32Array(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      const tt = i * DT;
      arr[i] = s * dir;
      const ph = MOD(tt, SIG_T);
      const green = ph < SIG_GREEN;
      const d = sStop - s;
      let vt = vmax;
      if (!green && d > -0.2) {
        const brake = (v * v) / (2 * 7.5);
        if (d > brake - 0.6) vt = 0;
      }
      if (vt > v) v = Math.min(vt, v + 3.2 * DT);
      else v = Math.max(vt, v - 7.5 * DT);
      s += v * DT;
      if (s > 34) s -= 158;
    }
    return arr;
  };
  for (let i = 0; i < 12; i++) {
    const dir = i < 6 ? 1 : -1; // dir +1: aproxima-se da câmara (faróis); dir -1: afasta-se (mata-fogos)
    const vmax = 8.2 + (i % 3) * 0.9;
    const lane = dir > 0 ? -2.05 : 2.05;
    const s0 = dir > 0 ? -120 + i * 27 + (i % 2) * 5 : -20 + (i - 6) * 27 + (i % 2) * 4;
    const arr = simCar(dir, s0, vmax);
    const g = new THREE.Group();
    const col = CAR_COLORS[i % CAR_COLORS.length];
    const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.34, metalness: 0.65, envMapIntensity: 0.9 });
    const body = new THREE.Mesh(carBodyGeo, bodyMat);
    body.position.y = 0.56;
    g.add(body);
    const cabin = new THREE.Mesh(carCabinGeo, glassMat);
    cabin.position.set(0, 1.02, -0.18);
    g.add(cabin);
    for (const wx of [-0.82, 0.82]) for (const wz of [-1.25, 1.25]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.3, wz);
      g.add(w);
    }
    // faróis e mata-fogos
    const lampGeo = new THREE.BoxGeometry(0.3, 0.12, 0.05);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff2d0, fog: false });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3326, fog: false });
    for (const lx of [-0.55, 0.55]) {
      const hl = new THREE.Mesh(lampGeo, headMat);
      hl.position.set(lx, 0.62, 1.96);
      g.add(hl);
      const tl = new THREE.Mesh(lampGeo, tailMat);
      tl.position.set(lx, 0.64, -1.96);
      g.add(tl);
    }
    const headGlowMat = new THREE.MeshBasicMaterial({ map: headTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const headGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), headGlowMat);
    headGlow.scale.set(3.6, 1.9, 1);
    headGlow.position.set(0, 0.62, 2.05);
    g.add(headGlow);
    const tailGlowMat = new THREE.MeshBasicMaterial({ map: tailTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tailGlowMat);
    tailGlow.scale.set(2.4, 1.0, 1);
    tailGlow.position.set(0, 0.64, -2.05);
    tailGlow.rotation.y = Math.PI;
    g.add(tailGlow);
    // poça de luz dos faróis no asfalto
    const beamMat = new THREE.MeshBasicMaterial({ map: glowTexture('255,232,190', 128, 0.05), transparent: true, opacity: 0.3 * dir, blending: THREE.AdditiveBlending, depthWrite: false });
    if (dir < 0) beamMat.opacity = 0.12;
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 7.4), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.035, 3.6);
    g.add(beam);
    // sombra
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.8), carBlobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.025;
    g.add(blob);
    if (i % 6 === 0) { // letreiro TÁXI
      const tx = canvasTex(128, 48, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.roundRect(6, 6, w - 12, h - 12, 8); ctx.fill(); ctx.fillStyle = '#1a1206'; ctx.font = "800 30px 'Avenir Neue', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TÁXI', w / 2, h / 2 + 1); });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.23), new THREE.MeshBasicMaterial({ map: tx, transparent: true, fog: false }));
      sign.position.set(0, 1.36, -0.1);
      g.add(sign);
    }
    g.position.x = lane;
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    scene.add(g);
    cars.push({ g, arr, dir, lane });
  }

  // ── Pessoas: meta-humanos procedurais articulados (src/metahuman.js) ──
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.8 });
  const people = [];
  const rp = rng(777);
  const makePerson = (seed, umbrella = false) => {
    const P = createMetaHuman(seed, { umbrella });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.48), blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.013;
    P.g.add(blob);
    scene.add(P.g);
    return P;
  };
  const poseWalk = (P, ph, amt = 1) => P.walk(ph, amt);
  const poseIdle = (P, t, ph, look = true) => P.idle(t, ph, look);

  // a) transeuntes nos passeios
  for (let i = 0; i < 40; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dir = rp() < 0.5 ? 1 : -1;
    const P = makePerson(1000 + i * 17, rp() < 0.72);
    const lane = 0.62 + rp() * 2.2; // x = side*(4.25..6.85)
    const x = side * (4.25 + lane);
    const speed = 1.05 + rp() * 0.55;
    const z0 = rp() * 138;
    const ph0 = rp() * TAU;
    people.push({ kind: 'walk', P, x, side, dir, speed, z0, ph0 });
  }
  // b) quem atravessa a passadeira (ciclo de 30 s; atravessa no verde dos peões 23,8–30 s)
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const P = makePerson(2000 + i * 23, false);
    const za = 5.45 + rp() * 0.95;
    const zb = 5.45 + rp() * 0.95;
    const p0 = rp() * 6;
    people.push({ kind: 'cross', P, side, za, zb, p0, ph0: rp() * TAU, speed: 0.95 + rp() * 0.2 });
  }
  // c) parados: fila do cinema, ouvintes do músico, paragem
  const idleSpots = [
    [5.25, -16.4, Math.PI / 2], [5.55, -17.3, Math.PI / 2], [5.25, -18.2, Math.PI / 2], [5.6, -19.0, Math.PI / 2], [5.3, -19.9, Math.PI / 2], [5.65, -20.8, Math.PI / 2], [5.3, -21.7, Math.PI / 2],
    [5.2, -0.4, Math.PI * 0.82], [6.0, -0.2, -Math.PI * 0.8], [5.5, 0.5, Math.PI], [6.6, 0.6, -Math.PI * 0.62], [6.3, -2.6, -Math.PI * 0.25],
    [-6.6, -9.6, Math.PI / 2], [-6.2, -10.4, Math.PI / 2], [-6.7, -11.2, Math.PI / 2],
  ];
  let idleIdx = 0;
  for (const [x, z, ry] of idleSpots) {
    const P = makePerson(3000 + (idleIdx++) * 29, false);
    P.idle(0, 0, false);
    people.push({ kind: 'idle', P, x, z, ry, ph0: rp() * TAU });
  }
  // músico (com viola)
  {
    const P = makePerson(4001, false);
    P.g.position.set(5.75, 0.14, -1.5);
    P.g.rotation.y = 0.25;
    const guitar = new THREE.Group();
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.09), new THREE.MeshStandardMaterial({ color: 0x8a5524, roughness: 0.5, metalness: 0.1 }));
    gBody.position.set(0.20, 0.98, 0.26);
    gBody.rotation.z = 0.55;
    const gNeck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.46, 0.045), new THREE.MeshStandardMaterial({ color: 0x2a1a0e, roughness: 0.6 }));
    gNeck.position.set(0.33, 1.32, 0.26);
    gNeck.rotation.z = 0.55;
    guitar.add(gBody, gNeck);
    P.g.add(guitar);
    people.push({ kind: 'musician', P, ph0: 0.7 });
  }

  // ── Chuva ──
  const RN = 1400;
  const rainPos = new Float32Array(RN * 3);
  const rainSeed = new Float32Array(RN * 3);
  const rr = rng(2024);
  for (let i = 0; i < RN; i++) {
    rainSeed[i * 3] = -17 + rr() * 34; // x0
    rainSeed[i * 3 + 1] = rr() * 22; // y0
    rainSeed[i * 3 + 2] = -36 + rr() * 54; // z
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ map: rainTex(), color: 0xbfe0ff, size: 0.62, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // ── Câmara: 200 planos de 3,000 s ──
  const SHOT_LIST = [
    { pos: [0, 2.9, 14.2], look: [0, 2.3, -42], fov: 40 }, // 0 avenida
    { pos: [3.95, 1.32, 11.7], look: [-3.7, 0.85, 5.2], fov: 40 }, // 1 travessia
    { pos: [-3.65, 1.12, 0.4], look: [3.0, 1.2, -15], fov: 46 }, // 2 multidão
    { pos: [-1.9, 1.25, -3.4], look: [8.3, 5.2, -18.8], fov: 44 }, // 3 cinema
    { pos: [0.35, 0.38, 9.6], look: [0.0, 1.35, -13], fov: 46 }, // 4 reflexo
    { pos: [4.95, 1.62, 12.3], look: [-1.7, 2.0, -19], fov: 44 }, // 5 táxi
  ];
  const SHOT_TEMPLATES = [
    ['avenida', 'avenida', 'taxi', 'travessia', 'multidao'],   // 0 Anoitecer
    ['avenida', 'taxi', 'reflexo', 'travessia', 'multidao'],   // 1 A Avenida
    ['cinema', 'avenida', 'taxi', 'travessia', 'cinema'],      // 2 O Cinema
    ['reflexo', 'taxi', 'avenida', 'travessia', 'multidao'],   // 3 A Chuva
    ['avenida', 'avenida', 'multidao', 'travessia', 'cinema'], // 4 O Amanhecer
  ];
  const SID = { avenida: 0, travessia: 1, multidao: 2, cinema: 3, reflexo: 4, taxi: 5 };
  const CHAPTERS = [
    { t0: 0, name: 'Anoitecer', bloom: [0.42, 0.55, 0.82] },
    { t0: 120, name: 'A Avenida', bloom: [0.5, 0.58, 0.78] },
    { t0: 240, name: 'O Cinema', bloom: [0.48, 0.58, 0.78] },
    { t0: 360, name: 'A Chuva', bloom: [0.56, 0.62, 0.74] },
    { t0: 480, name: 'O Amanhecer', bloom: [0.38, 0.55, 0.84] },
  ];
  const SHOTS_PER_CHAPTER = 40;
  const shotInfo = { index: 0, chapter: 0, name: '' };
  const tmpColor = new THREE.Color();
  const rainDark = new THREE.Color(0x000000);

  function update(t) {
    const st = sampleState(t);

    // céu, névoa, luzes
    skyU.uTop.value.copy(st.top);
    skyU.uMid.value.copy(st.mid);
    skyU.uHor.value.copy(st.hor);
    skyU.uGlow.value.copy(st.hor).multiplyScalar(0.85);
    skyU.uStars.value = st.stars;
    scene.fog.color.copy(st.fog);
    scene.fog.near = 24;
    scene.fog.far = 122 - st.rain * 26;
    scene.background.copy(st.fog).multiplyScalar(0.6);
    hemi.color.copy(st.hs);
    hemi.groundColor.copy(st.hg);
    hemi.intensity = st.hi;
    key.color.copy(st.key);
    key.intensity = st.ki;
    moon.material.opacity = st.moon;
    moonGlow.material.opacity = 0.5 * st.moon;
    scene.environmentIntensity = 0.25 + 0.25 * st.wet;
    warmA.intensity = 60 * st.lamp;
    warmB.intensity = 50 * st.lamp;
    cinemaLight.intensity = 90 * st.neon;
    cyanLight.intensity = 35 * st.neon;

    // edifícios (janelas / montras)
    for (const fm of facMats) fm.emissiveIntensity = 0.25 + st.win * 0.95;
    mqGlowMat.opacity = 0.42 * st.neon * (0.93 + 0.07 * Math.sin(t * 5.1));
    mqPool.material.opacity = 0.2 * st.neon;
    road.material.roughness = 0.55 - 0.36 * st.wet;
    road.material.metalness = 0.45 + 0.25 * st.wet;

    // néons (cintilação determinística)
    for (const f of flickers) {
      const fl = 0.82 + 0.18 * Math.sin(t * 6.3 + f.ph) * Math.sin(t * 2.1 + f.ph * 1.7) + 0.06 * Math.sin(t * 17 + f.ph * 3.1);
      f.mat.opacity = clamp(st.neon * fl, 0, 1);
      f.gmat.opacity = f.gbase * st.neon * fl;
    }
    for (const s of streaks) {
      const fl = 0.8 + 0.2 * Math.sin(t * 5.2 + s.ph * 2.1) * Math.sin(t * 1.9 + s.ph);
      s.mat.opacity = clamp(0.05 + 0.42 * st.wet * st.neon * fl, 0, 1);
    }
    for (const l of lampGlowMats) l.mat.opacity = 0.35 + 0.5 * st.lamp + 0.03 * Math.sin(t * 9 + l.ph);
    for (const p of poolMats) p.mat.opacity = 0.08 + 0.24 * st.lamp;

    // semáforo
    const sph = MOD(t, SIG_T);
    const state = sph < SIG_GREEN ? 2 : sph < SIG_AMBER ? 1 : 0; // 2 verde, 1 âmbar, 0 vermelho
    for (let i = 0; i < 3; i++) {
      const on = i === (2 - state) ? 1 : 0; // lamps: [0]=vermelho,[1]=âmbar,[2]=verde
      const active = (i === 0 && state === 0) || (i === 1 && state === 1) || (i === 2 && state === 2);
      lampMats[i].color.setHex([0xff3b30, 0xffb020, 0x2fe07a][i]);
      tmpColor.setHex(active ? 0xffffff : 0x1a1a1a);
      lampMats[i].color.multiply(tmpColor);
    }
    sigGlow.material.color.setHex(state === 2 ? 0x2fe07a : state === 1 ? 0xffb020 : 0xff3b30);
    sigGlow.material.opacity = 0.5 * st.lamp + 0.08 * Math.sin(t * 11);

    // carros
    const si = Math.min(SAMPLES - 1, Math.max(0, Math.floor(t / DT)));
    const sf = Math.min(SAMPLES - 2, si);
    const fr = t / DT - sf;
    for (const c of cars) {
      const z = c.arr[sf] + (c.arr[sf + 1] - c.arr[sf]) * fr;
      c.g.position.z = z;
      c.g.position.x = c.lane;
    }

    // pessoas
    const umbOn = st.rain > 0.32;
    for (const e of people) {
      const P = e.P;
      if (P.umb) P.umb.visible = umbOn && e.kind !== 'idle' && e.kind !== 'musician';
      if (e.kind === 'walk') {
        const z = -116 + MOD(e.z0 + e.dir * e.speed * t + 116, 138);
        P.g.position.set(e.x, 0.14, z);
        P.g.rotation.y = e.dir > 0 ? 0 : Math.PI;
        poseWalk(P, e.speed * t * 5.2 + e.ph0, 1);
      } else if (e.kind === 'cross') {
        const p = MOD(t + e.p0, 30);
        if (p < 11.2) {
          const f = p / 11.2;
          const z = 24 - (24 - e.za) * f;
          P.g.position.set(e.side * 5.95, 0.14, z);
          P.g.rotation.y = Math.PI;
          poseWalk(P, ((24 - z) * 5.2 + e.ph0) % TAU, 1);
        } else if (p < 23.8) {
          P.g.position.set(e.side * 5.5, 0.14, e.za);
          P.g.rotation.y = e.side > 0 ? -Math.PI / 2 : Math.PI / 2;
          poseIdle(P, t, e.ph0, true);
        } else {
          const f = (p - 23.8) / 6.2;
          const x = e.side * 5.5 - e.side * 11.0 * f;
          const z = e.za + (e.zb - e.za) * f;
          P.g.position.set(x, 0.04, z);
          P.g.rotation.y = e.side > 0 ? -Math.PI / 2 : Math.PI / 2;
          poseWalk(P, (11.0 * f * 5.2 + e.ph0) % TAU, 1);
        }
      } else if (e.kind === 'idle') {
        P.g.position.set(e.x, 0.14, e.z);
        P.g.rotation.y = e.ry;
        poseIdle(P, t, e.ph0, true);
      } else if (e.kind === 'musician') {
        P.strum(t, e.ph0);
      }
    }

    // chuva
    rainMat.opacity = st.rain * 0.55;
    rain.visible = st.rain > 0.02;
    if (rain.visible) {
      for (let i = 0; i < RN; i++) {
        const sp = 13 + (i % 7) * 0.7;
        const y = MOD(rainSeed[i * 3 + 1] - sp * t, 22);
        const x = MOD(rainSeed[i * 3] - 0.6 * t + 17, 34) - 17;
        rainPos[i * 3] = x;
        rainPos[i * 3 + 1] = y;
        rainPos[i * 3 + 2] = rainSeed[i * 3 + 2];
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // ── Diretor de câmara: corte a cada 3,000 s ──
    const shotIdx = Math.min(199, Math.max(0, Math.floor(t / SHOT)));
    let ch = 0;
    while (ch < 4 && shotIdx >= (ch + 1) * SHOTS_PER_CHAPTER) ch++;
    const k = shotIdx - ch * SHOTS_PER_CHAPTER;
    const g = Math.floor(k / 5), slot = k % 5;
    const tpl = SHOT_TEMPLATES[ch];
    let sidName;
    if (slot === 3) sidName = g % 2 ? tpl[4] : tpl[3];
    else if (slot === 4) sidName = g % 2 ? tpl[3] : tpl[4];
    else { const ord = g % 2 ? [tpl[1], tpl[0], tpl[2]] : [tpl[0], tpl[2], tpl[1]]; sidName = ord[slot]; }
    const sid = SID[sidName];
    const rep = g;
    const sdef = SHOT_LIST[sid];
    let px = sdef.pos[0], py = sdef.pos[1], pz = sdef.pos[2];
    // pequenas variações entre repetições do mesmo enquadramento (determinísticas)
    if (sid === 0) { px += (rep % 2 ? 0.5 : -0.5); py += (rep % 3) * 0.12; pz += rep % 2 ? 0.5 : 0; }
    if (sid === 1) { px += (rep % 2 ? -0.35 : 0); py += (rep % 3) * 0.09; }
    if (sid === 2) { px += (rep % 2 ? -0.4 : 0.2); py += (rep % 3) * 0.08; }
    if (sid === 5) { px += (rep % 2 ? -0.35 : 0.1); pz += (rep % 2 ? 0.4 : 0); }
    const sway = Math.sin(t * 0.55) * 0.05, swayY = Math.sin(t * 0.42 + 1) * 0.04;
    camera.position.set(px + sway, py + swayY, pz + (sid === 3 || sid === 4 ? 0 : Math.sin(t * 0.33) * 0.12));
    camera.lookAt(sdef.look[0], sdef.look[1] + (sid === 3 || sid === 4 ? 0 : Math.sin(t * 0.4) * 0.05), sdef.look[2]);
    if (camera.fov !== sdef.fov) { camera.fov = sdef.fov; camera.updateProjectionMatrix(); }

    shotInfo.index = shotIdx;
    shotInfo.chapter = ch;
    shotInfo.name = CHAPTERS[ch].name;
    return { bloom: CHAPTERS[ch].bloom, shotInfo, st };
  }

  return { name: 'Cidade AURUM', scene, camera, update, shotInfo, CHAPTERS };
}
