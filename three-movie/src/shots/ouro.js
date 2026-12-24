// PLANO 1 — “A MOEDA” (0,0–3,0 s)
// Herói: moeda de ouro AURUM a rodar 2 voltas por plano (240°/s → loop exato).
// Paleta: base #0A0F11, ouro #EAC664/#C06D37, teal #31D6B4, velas rosa #FF3F78.
import * as THREE from 'three';
import { TAU, rng, canvasTex, glowTexture, makeCoin, makePoints } from '../lib.js';

export function createOuro(env, aspect = 9 / 16) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090e10);
  scene.environment = env;
  scene.environmentIntensity = 0.72;

  const camera = new THREE.PerspectiveCamera(30, aspect, 0.1, 100);
  camera.position.set(0, 0, 10);

  // ── Luzes ──
  scene.add(new THREE.HemisphereLight(0x9fc2ff, 0x1a1008, 0.35));
  const key = new THREE.DirectionalLight(0xfff0d8, 3.8);
  key.position.set(-3.2, 3.8, 6.5);
  scene.add(key);
  const rimCyan = new THREE.PointLight(0x35d6ff, 30, 12, 2);
  rimCyan.position.set(2.4, 0.8, -1.3);
  scene.add(rimCyan);
  const rimPink = new THREE.PointLight(0xff3d8b, 10, 12, 2);
  rimPink.position.set(-2.8, -0.8, -1.6);
  scene.add(rimPink);

  // ── Fundo: grelha teal esbatida + halos quente/frio ──
  const gridTex = canvasTex(540, 960, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(58,214,196,0.55)';
    ctx.lineWidth = 1.2;
    const step = 45;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
    }
    // fade radial: mais visível nas laterais/topo/base, discreta atrás da moeda
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.12, w / 2, h / 2, h * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0.18)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const grid = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 5.9),
    new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  grid.position.z = -2.4;
  scene.add(grid);

  const halo = (rgb, x, y, z, scale, opacity) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: glowTexture(rgb, 256, 0.1), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    m.position.set(x, y, z);
    m.scale.setScalar(scale);
    scene.add(m);
    return m;
  };
  const haloWarm = halo('255,168,72', 0, -0.05, -2.1, 5.4, 0.26);
  const haloCyan = halo('40,190,255', -1.2, -1.5, -1.9, 3.6, 0.2);
  const haloPink = halo('255,60,140', 1.25, -1.45, -1.9, 3.4, 0.18);

  // ── Velas (topo e base) + linhas de tendência douradas ──
  const r = rng(20261224);
  const candles = [];
  const teal = 0x31d6b4, pink = 0xff3f78;
  const addCandle = (x, y, h, up, z, w = 0.058) => {
    const mat = new THREE.MeshBasicMaterial({ color: up ? teal : pink });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), mat);
    body.position.set(x, y, z);
    const wick = new THREE.Mesh(new THREE.BoxGeometry(0.012, h * 0.5 + 0.08, 0.02), mat);
    wick.position.set(x, y + h * 0.0, z - 0.01);
    const g = new THREE.Group();
    g.add(body, wick);
    g.userData = { baseY: y, ph: r() * TAU, amp: 0.06 + r() * 0.08 };
    scene.add(g);
    candles.push(g);
  };
  for (let i = 0; i < 13; i++) {
    const x = -1.62 + i * 0.27 + (r() - 0.5) * 0.05;
    addCandle(x, 2.08 + (r() - 0.5) * 0.34, 0.14 + r() * 0.22, r() > 0.42, -0.9 - r() * 0.5);
  }
  for (let i = 0; i < 13; i++) {
    const x = -1.62 + i * 0.27 + (r() - 0.5) * 0.05;
    addCandle(x, -2.06 + (r() - 0.5) * 0.3, 0.14 + r() * 0.22, r() > 0.5, -0.9 - r() * 0.5);
  }

  const makeTrend = (baseY, amp, freq, phase, opacity, yOff = 0) => {
    const pts = [];
    for (let i = 0; i <= 90; i++) {
      const x = -1.85 + (i / 90) * 3.7;
      const y = baseY + yOff + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.22;
      pts.push(new THREE.Vector3(x, y, -0.45));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffc35a, transparent: true, opacity }));
    scene.add(line);
    return line;
  };
  const trendTop = makeTrend(1.66, 0.2, 1.55, 0.4, 0.95);
  const trendTop2 = makeTrend(1.66, 0.2, 1.55, 0.4, 0.4, 0.05);
  const trendBot = makeTrend(-1.68, 0.2, 1.45, 2.3, 0.95);
  const trendBot2 = makeTrend(-1.68, 0.2, 1.45, 2.3, 0.4, -0.05);

  // ── Poeira dourada (bokeh) ──
  const dustPos = [];
  for (let i = 0; i < 300; i++) {
    const rad = 0.9 + Math.pow(r(), 0.7) * 1.5;
    const a = r() * TAU;
    dustPos.push(Math.cos(a) * rad * 0.72, Math.sin(a) * rad * 1.5, -1.7 + r() * 2.5);
  }
  const dust = makePoints(dustPos, 0xffc46a, 0.085, glowTexture('255,205,120', 64), { opacity: 0.85 });
  scene.add(dust);

  // ── Herói: moeda ──
  const coin = makeCoin(1.08, 0.15, 0.7);
  scene.add(coin);

  function update(u) {
    coin.rotation.y = TAU * 2 * u + 0.42; // 2 voltas exatas por plano
    coin.position.y = 0.035 * Math.sin(TAU * 2 * u);
    dust.rotation.z = TAU * u;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      c.position.y = Math.sin(TAU * 2 * u + c.userData.ph) * c.userData.amp;
      c.scale.y = 1 + 0.08 * Math.sin(TAU * 2 * u + c.userData.ph * 1.3);
    }
    trendTop.position.y = 0.025 * Math.sin(TAU * u);
    trendTop2.position.y = 0.025 * Math.sin(TAU * u);
    trendBot.position.y = -0.025 * Math.sin(TAU * u + 0.6);
    trendBot2.position.y = -0.025 * Math.sin(TAU * u + 0.6);
    rimCyan.intensity = 30 * (1 + 0.18 * Math.sin(TAU * 2 * u));
    rimPink.intensity = 10 * (1 + 0.18 * Math.sin(TAU * 2 * u + 1.3));
    haloWarm.material.opacity = 0.24 + 0.05 * Math.sin(TAU * 2 * u);
    haloCyan.material.opacity = 0.17 + 0.05 * Math.sin(TAU * 2 * u + 1.1);
    haloPink.material.opacity = 0.15 + 0.05 * Math.sin(TAU * 2 * u + 2.2);
  }

  return { name: 'A Moeda', scene, camera, bloom: { strength: 0.42, radius: 0.5, threshold: 0.8 }, update };
}
