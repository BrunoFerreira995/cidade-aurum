// PLANO 4 — “AURUM” (9,0–12,0 s)
// Cartão-título: a moeda regressa ao centro (1 volta por plano = 120°/s), anéis finos, poeira
// dourada e o título a surgir. Herói em (540, ≈ 830) px; respiração ±2,5 % (T=3 s).
import * as THREE from 'three';
import { TAU, rng, canvasTex, glowTexture, makeCoin, makePoints, smooth } from '../lib.js';

function backdropTexture() {
  return canvasTex(1080, 1920, (ctx, w, h) => {
    const r = rng(808);
    const tau = TAU;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05070f');
    g.addColorStop(0.5, '#060b18');
    g.addColorStop(1, '#03060d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    const blob = (x, y, rad, rgb, a) => {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, tau);
      ctx.fill();
    };
    blob(540, 850, 600, '232,160,70', 0.22);
    blob(170, 1480, 470, '28,104,180', 0.24);
    blob(930, 300, 430, '168,52,126', 0.18);
    blob(880, 1560, 360, '26,70,150', 0.18);
    blob(120, 420, 330, '90,48,130', 0.12);

    // estrelas / poeira
    for (let i = 0; i < 280; i++) {
      const x = r() * w, y = r() * h;
      const rad = 0.5 + Math.pow(r(), 2.6) * 1.9;
      const a = 0.18 + r() * 0.6;
      ctx.fillStyle = `rgba(255,236,205,${(a * 0.75).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, tau);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.16, w / 2, h * 0.5, h * 0.66);
    vg.addColorStop(0, 'rgba(2,3,8,0)');
    vg.addColorStop(0.7, 'rgba(2,3,8,0.3)');
    vg.addColorStop(1, 'rgba(2,3,8,0.7)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function titleTexture() {
  return canvasTex(1400, 420, (ctx) => {
    const text = 'AURUM';
    ctx.clearRect(0, 0, 1400, 420);
    ctx.font = "400 200px Didot, 'Bodoni 72', 'Bodoni 72 Oldstyle', Georgia, serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '52px';
    const grad = ctx.createLinearGradient(0, 110, 0, 320);
    grad.addColorStop(0, '#fff6de');
    grad.addColorStop(0.42, '#f2cd7a');
    grad.addColorStop(0.78, '#d49b3f');
    grad.addColorStop(1, '#a8712a');
    ctx.save();
    ctx.shadowColor = 'rgba(255,180,80,0.65)';
    ctx.shadowBlur = 34;
    ctx.fillStyle = grad;
    ctx.fillText(text, 700 + 26, 220);
    ctx.restore();
    ctx.fillStyle = grad;
    ctx.fillText(text, 700 + 26, 220);
    // pequeno brilho superior
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sh = ctx.createLinearGradient(0, 120, 0, 240);
    sh.addColorStop(0, 'rgba(255,250,235,0.5)');
    sh.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.fillStyle = sh;
    ctx.fillText(text, 700 + 26, 220);
    ctx.restore();
  });
}

function subtitleTexture() {
  return canvasTex(1200, 120, (ctx) => {
    ctx.clearRect(0, 0, 1200, 120);
    ctx.font = "500 38px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '13px';
    ctx.save();
    ctx.shadowColor = 'rgba(70,210,240,0.7)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(176,238,246,0.96)';
    ctx.fillText('VALOR  ·  COSMOS  ·  VISÃO', 600 + 7, 62);
    ctx.restore();
  });
}

export function createTitulo(env) {
  const scene = new THREE.Scene();
  scene.background = backdropTexture();
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.OrthographicCamera(-540, 540, 960, -960, 0.1, 4000);
  camera.position.set(0, 0, 1000);

  // luzes (direcionais: funcionam igual em espaço de píxeis)
  scene.add(new THREE.AmbientLight(0x6f8fc0, 0.35));
  const key = new THREE.DirectionalLight(0xfff0d8, 3.3);
  key.position.set(-320, 460, 700);
  scene.add(key);
  const rimCyan = new THREE.DirectionalLight(0x35d6ff, 1.7);
  rimCyan.position.set(420, 160, -260);
  scene.add(rimCyan);
  const rimPink = new THREE.DirectionalLight(0xff3d8b, 1.1);
  rimPink.position.set(-420, -140, -240);
  scene.add(rimPink);

  const world = new THREE.Group();
  scene.add(world);

  // halo quente atrás da moeda
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: glowTexture('255,176,86', 256, 0.08), transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  halo.scale.set(1050, 1050, 1);
  halo.position.set(0, 130, -2);
  world.add(halo);

  // anéis finos
  const ringGold = new THREE.Mesh(
    new THREE.RingGeometry(262, 266, 192),
    new THREE.MeshBasicMaterial({ color: 0xffc35a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  ringGold.position.set(0, 130, 0.5);
  world.add(ringGold);
  const ringCyan = new THREE.Mesh(
    new THREE.RingGeometry(318, 320, 192),
    new THREE.MeshBasicMaterial({ color: 0x37d5e9, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  ringCyan.position.set(0, 130, 0.4);
  world.add(ringCyan);
  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(372, 373, 192),
    new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  ringOuter.position.set(0, 130, 0.3);
  world.add(ringOuter);

  // poeira dourada em órbita
  const r = rng(99);
  const dustPos = [];
  for (let i = 0; i < 120; i++) {
    const rad = 290 + Math.pow(r(), 0.8) * 330;
    const a = r() * TAU;
    dustPos.push(Math.cos(a) * rad, Math.sin(a) * rad * 0.72 - 30, -8 + r() * 12);
  }
  const dust = makePoints(dustPos, 0xffc46a, 7, glowTexture('255,205,120', 64), { opacity: 0.7 });
  dust.position.set(0, 130, 0);
  world.add(dust);

  // moeda
  const coin = makeCoin(176, 25, 0.7);
  coin.position.set(0, 130, 2);
  world.add(coin);

  // título
  const titleMat = new THREE.MeshBasicMaterial({ map: titleTexture(), transparent: true, opacity: 0, depthWrite: false });
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1000, 300), titleMat);
  title.position.set(0, -196, 6);
  world.add(title);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffc35a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(300, 2.6), lineMat);
  line.position.set(0, -300, 6);
  world.add(line);

  const subMat = new THREE.MeshBasicMaterial({ map: subtitleTexture(), transparent: true, opacity: 0, depthWrite: false });
  const sub = new THREE.Mesh(new THREE.PlaneGeometry(900, 90), subMat);
  sub.position.set(0, -368, 6);
  world.add(sub);

  function update(u) {
    coin.rotation.y = TAU * u + 0.22;
    coin.position.y = 130 + 5 * Math.sin(TAU * 2 * u);
    ringGold.rotation.z = -TAU * u;
    ringCyan.rotation.z = TAU * u;
    ringOuter.rotation.z = -TAU * u * 0.5;
    dust.rotation.z = TAU * u * 0.5;
    halo.material.opacity = 0.27 + 0.05 * Math.sin(TAU * 2 * u);
    world.scale.setScalar(1 + 0.022 * Math.sin(TAU * u));
    world.position.y = 10 * Math.cos(TAU * u);

    const e = smooth(0.1, 0.42, u);
    const el = smooth(0.04, 0.28, u);
    const es = smooth(0.22, 0.56, u);
    titleMat.opacity = e;
    title.position.y = -196 - (1 - e) * 24;
    lineMat.opacity = 0.85 * el;
    line.scale.x = Math.max(0.001, el);
    subMat.opacity = es;
    sub.position.y = -368 - (1 - es) * 14;
  }

  return { name: 'AURUM', scene, camera, bloom: { strength: 0.42, radius: 0.6, threshold: 0.8 }, update };
}
