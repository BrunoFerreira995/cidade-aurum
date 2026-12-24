// PLANO 2 — “O GIGANTE” (3,0–6,0 s)
// Saturno com anéis (key light lateral-esquerda 1,84:1), lua em órbita elíptica
// 319×167 px em 3,000 s exatos (120°/s, anti-horário) e “respiração” de câmara ±9,8 % (T=3 s).
import * as THREE from 'three';
import { TAU, rng, canvasTex, valueNoise, ramp, hex, clamp, smooth } from '../lib.js';

/** Textura equirrectangular do planeta: bandas creme/bege/dourado + polo norte teal. */
function planetTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const noise = valueNoise(11);
  const stops = [
    [0.0, hex(0x6fa6aa)], [0.045, hex(0x86b5ae)], [0.085, hex(0xa7c4ab)], [0.12, hex(0xc9c6a2)], [0.15, hex(0xe2d3b2)],
    [0.18, hex(0xeadcbc)], [0.21, hex(0xd6b986)], [0.24, hex(0xe8d3a8)], [0.27, hex(0xc4935c)], [0.30, hex(0xe5c28b)],
    [0.335, hex(0xf1e4c8)], [0.37, hex(0xcda06a)], [0.405, hex(0xe9d4a9)], [0.44, hex(0xcf9f62)], [0.475, hex(0xf2e7cb)],
    [0.51, hex(0xdcbd8a)], [0.545, hex(0xead5ac)], [0.58, hex(0xc79557)], [0.615, hex(0xf0e1c0)], [0.65, hex(0xd8b481)],
    [0.685, hex(0xf1e5c9)], [0.72, hex(0xcda369)], [0.755, hex(0xe8d3aa)], [0.79, hex(0xf0e3c5)], [0.825, hex(0xcfa46a)],
    [0.86, hex(0xe6d0a6)], [0.90, hex(0xd9bd90)], [0.94, hex(0xead9b6)], [0.975, hex(0xd8bc8f)], [1.0, hex(0xc4a67c)],
  ];
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // ruído periódico em u (para não haver costura no equador)
      const nx = Math.cos(u * TAU) * 1.5 + 4;
      const ny = Math.sin(u * TAU) * 1.5 + 4;
      const warp = noise(nx * 1.2 + 1, ny * 1.2 + v * 5.5, 4) - 0.5;
      const fine = noise(nx * 2.2 + 20, ny * 2.2 + v * 42, 3) - 0.5;
      const vv = clamp(v + warp * 0.07 + fine * 0.018, 0, 1);
      const col = ramp(stops, vv);
      const streak = 0.86 + 0.2 * (noise(nx * 2.4 + 31, ny * 2.4 + v * 70, 3));
      const k = 0.8;
      const i = (y * W + x) * 4;
      d[i] = clamp(col[0] * streak * k, 0, 255);
      d[i + 1] = clamp(col[1] * streak * k, 0, 255);
      d[i + 2] = clamp(col[2] * streak * k, 0, 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Anéis em canvas (mapeamento planar): C ténue, B brilhante, Divisão de Cassini, A, falha de Encke. */
function ringTexture() {
  const S = 1024, C = 512, OUTER = 2.98, pxw = 500 / OUTER;
  return canvasTex(S, S, (ctx) => {
    const r = rng(77);
    const rnd = [];
    for (let i = 0; i < 400; i++) rnd.push(r());
    const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const cream = [232, 220, 196], beige = [204, 180, 138], grey = [140, 130, 114], dark = [64, 58, 52];
    let k = 0;
    for (let rw = 1.33; rw <= 2.965; rw += 0.0035) {
      const n = rnd[(k++) % rnd.length];
      const n2 = rnd[(k * 7 + 3) % rnd.length];
      let col, alpha;
      if (rw < 1.5) { // anel C — poeira ténue
        const t = (rw - 1.33) / 0.17;
        col = mix(grey, beige, t * 0.7);
        alpha = 0.1 + 0.22 * t + 0.05 * (n - 0.5);
      } else if (rw < 1.53) {
        col = dark; alpha = 0.12;
      } else if (rw < 2.255) { // anel B — brilhante e denso
        const t = (rw - 1.53) / 0.725;
        col = mix(mix(cream, [255, 246, 226], n2), beige, 0.25 + 0.35 * t);
        alpha = 0.84 + 0.08 * (n - 0.5) - 0.1 * smooth(0.85, 1, t);
        if (n2 < 0.12) alpha -= 0.2;
        if (rw > 1.9 && rw < 1.93) alpha *= 0.72;
      } else if (rw < 2.345) { // Divisão de Cassini
        col = mix(dark, grey, n); alpha = 0.06 + 0.14 * Math.abs(Math.sin((rw - 2.255) * 80));
      } else if (rw < 2.955) { // anel A
        const t = (rw - 2.345) / 0.61;
        col = mix(cream, beige, 0.45 + 0.25 * t + 0.2 * (n - 0.5));
        alpha = 0.74 - 0.12 * t + 0.06 * (n2 - 0.5);
        if (rw > 2.79 && rw < 2.808) alpha *= 0.15; // falha de Encke
        alpha *= 1 - smooth(2.925, 2.955, rw) * 0.8;
      } else {
        col = beige; alpha = 0.08;
      }
      ctx.strokeStyle = `rgba(${Math.round(col[0])},${Math.round(col[1])},${Math.round(col[2])},${clamp(alpha, 0, 1).toFixed(3)})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(C, C, rw * pxw, 0, TAU);
      ctx.stroke();
    }
  });
}

/** Céu: nebulosa azul/magenta com estrelas (canvas 540×960 → fundo do plano). */
function nebulaTexture() {
  return canvasTex(540, 960, (ctx, w, h) => {
    const r = rng(4242);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05070f');
    g.addColorStop(0.45, '#070b1a');
    g.addColorStop(1, '#04060e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    const blob = (x, y, rx, ry, rgb, a) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(0.45, `rgba(${rgb},${a * 0.5})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    };
    // nuvens magenta (topo-direita)
    blob(420, 95, 175, 140, '196,64,126', 0.36);
    blob(455, 55, 110, 90, '150,55,150', 0.26);
    blob(340, 160, 110, 80, '130,48,130', 0.2);
    blob(300, 520, 120, 80, '150,48,110', 0.16);
    blob(60, 250, 110, 90, '110,45,130', 0.16);
    // nuvens azuis (base e esquerda)
    blob(150, 640, 210, 200, '28,70,180', 0.36);
    blob(330, 850, 190, 160, '24,60,150', 0.32);
    blob(90, 360, 150, 130, '36,62,150', 0.14);
    blob(470, 760, 150, 150, '20,45,120', 0.2);
    blob(60, 900, 180, 120, '70,28,86', 0.22);
    blob(420, 420, 130, 100, '40,58,140', 0.14);

    // estrelas
    for (let i = 0; i < 520; i++) {
      const x = r() * w, y = r() * h;
      const rad = 0.35 + Math.pow(r(), 3.2) * 1.5;
      const a = 0.25 + r() * 0.65;
      ctx.fillStyle = `rgba(${210 + Math.floor(r() * 45)},${215 + Math.floor(r() * 30)},255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
      if (rad > 1.35) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, rad * 5);
        gr.addColorStop(0, `rgba(190,210,255,${a * 0.5})`);
        gr.addColorStop(1, 'rgba(190,210,255,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(x, y, rad * 5, 0, TAU);
        ctx.fill();
      }
    }

    // escurecimento das bordas (vinheta)
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(w / 2, h * 0.48, h * 0.2, w / 2, h * 0.5, h * 0.66);
    vg.addColorStop(0, 'rgba(2,4,10,0)');
    vg.addColorStop(0.75, 'rgba(2,4,10,0.25)');
    vg.addColorStop(1, 'rgba(2,4,10,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

export function createSaturno(env, aspect = 9 / 16) {
  const scene = new THREE.Scene();
  scene.background = nebulaTexture();
  scene.environment = env;
  scene.environmentIntensity = 0.14;

  const camera = new THREE.PerspectiveCamera(30, aspect, 0.1, 120);
  const Z0 = 10;
  camera.position.set(0, 0, Z0);

  // px→mundo a z=0 (para reproduzir as medidas do estilo.md em píxeis)
  const PX = (2 * Z0 * Math.tan(THREE.MathUtils.degToRad(15))) / 1920;

  // ── Luzes: key lateral-esquerda (rácio esq/dir ≈ 1,84:1) + ambiente azul ──
  scene.add(new THREE.HemisphereLight(0x2a3f80, 0x05070d, 0.2));
  const key = new THREE.DirectionalLight(0xfff3df, 2.35);
  key.position.set(-8.2, 1.9, 3.6);
  scene.add(key);
  const blueRim = new THREE.PointLight(0x2c62ff, 16, 40, 2);
  blueRim.position.set(5.5, 1.8, -3.5);
  scene.add(blueRim);

  // ── Mundo (respira em conjunto) ──
  const world = new THREE.Group();
  scene.add(world);

  // Planeta
  const RP = 368 * PX; // ≈ 1,03
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(RP, 128, 96),
    new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: 0.88, metalness: 0.0, envMapIntensity: 0.25 }),
  );
  world.add(planet);

  // Anéis
  const ringTex = ringTexture();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.33, 2.98, 256, 1),
    new THREE.MeshStandardMaterial({
      map: ringTex, transparent: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0.0,
      emissive: 0xffffff, emissiveMap: ringTex, emissiveIntensity: 0.15, envMapIntensity: 0.15, depthWrite: false,
    }),
  );
  ring.rotation.x = -1.22; // frente em baixo (aproxima-se da câmara)
  // segunda cópia atrás dá profundidade ao “brilho” dos anéis
  const ringBack = ring.clone();
  ringBack.material = ring.material.clone();
  ringBack.material.emissiveIntensity = 0.05;
  ringBack.material.opacity = 0.5;
  ringBack.position.z = -0.02;
  const ringPivot = new THREE.Group();
  ringPivot.rotation.z = 0.62; // sobe para a direita (~35°)
  ringPivot.add(ring, ringBack);
  world.add(ringPivot);

  // Lua (órbita elíptica medida: A=318,7 px, B=166,7 px, centro (514,6; 1547,2) px)
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(58 * PX, 56, 40),
    new THREE.MeshStandardMaterial({ color: 0xd6c5a2, roughness: 1.0, metalness: 0.0, emissive: 0x2a2418, emissiveIntensity: 0.2 }),
  );
  world.add(moon);
  const orb = { cx: (514.6 - 540) * PX, cy: (960 - 1547.2) * PX, A: 318.7 * PX, B: 166.7 * PX };

  function update(u) {
    // respiração de câmara: raio aparente ±9,8 %, T = 3 s (máximo a u≈0,27 como na referência)
    camera.position.z = Z0 / (1 + 0.098 * Math.sin(TAU * (u - 0.02)));
    // deriva do centro: x ±21,9 px (T=2,9 s) · y ±13,7 px
    world.position.x = -21.9 * PX * Math.cos(TAU * u);
    world.position.y = 13.7 * PX * Math.cos(TAU * (u - 0.22));
    // lua: 1 volta anti-horária por plano, começa em cima-à-direita
    const th = -0.39 - TAU * u;
    moon.position.set(orb.cx + orb.A * Math.cos(th), orb.cy + orb.B * Math.sin(th), 0.8);
    moon.rotation.y = -th * 0.5;
    // cintilação muito subtil dos anéis
    ring.material.emissiveIntensity = 0.15 + 0.025 * Math.sin(TAU * 2 * u);
  }

  return { name: 'O Gigante', scene, camera, bloom: { strength: 0.16, radius: 0.5, threshold: 0.9 }, update };
}
