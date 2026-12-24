// PLANO 3 — “O OLHO” (6,0–9,0 s)
// HUD/íris ciano em câmara ortográfica (espaço em píxeis: 1080×1920).
// Respiração: x ±28,6 px (T=1,5 s) · y ±51,3 px (T=3,0 s) · escala ±6,1 % (T=3,0 s) — R²=1,000 na referência.
// Laser: y = 945,1 + 426,1·cos(2πu + 0,675) px · pulso ciano 2 ciclos ±30 %. Anéis NÃO rodam.
import * as THREE from 'three';
import { TAU, rng, canvasTex, glowTexture, clamp, smooth } from '../lib.js';

// ─────────────────────────── HUD (canvas 1600×1600 → 1000×1000 px) ───────────────────────────
function hudTexture() {
  return canvasTex(1600, 1600, (ctx) => {
    const C = 800, k = 1.6, R = (r) => r * k, tau = TAU;
    const rr = rng(909);

    // disco exterior metálico (luz superior-esquerda)
    let g = ctx.createRadialGradient(C - 230, C - 260, 40, C, C, R(482));
    g.addColorStop(0, '#5a6f88');
    g.addColorStop(0.3, '#2a3b50');
    g.addColorStop(0.62, '#111c2b');
    g.addColorStop(1, '#050a11');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C, C, R(481), 0, tau);
    ctx.fill();

    const circle = (r, lw, style, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(C, C, R(r), 0, tau);
      ctx.stroke();
      ctx.restore();
    };
    // aros/entalhes do rebordo
    circle(476, 5, '#8ea8c2', 0.55);
    circle(471, 4, '#0a121c', 0.9);
    circle(465, 2.5, '#9db6cf', 0.35);
    circle(460, 5, '#08101a', 0.95);
    circle(454, 2, '#6f8ba6', 0.5);

    // banda de vidro escuro (452 → 372)
    g = ctx.createRadialGradient(C - 120, C - 140, R(372), C, C, R(455));
    g.addColorStop(0, '#16283b');
    g.addColorStop(0.55, '#0d1a29');
    g.addColorStop(1, '#060c15');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C, C, R(453), 0, tau);
    ctx.arc(C, C, R(372), 0, tau, true);
    ctx.fill();

    // painéis segmentados na banda
    ctx.save();
    ctx.lineCap = 'butt';
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * tau + 0.035;
      const a1 = ((i + 1) / 14) * tau - 0.035;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(44,66,92,0.55)' : 'rgba(18,30,46,0.6)';
      ctx.lineWidth = R(76);
      ctx.beginPath();
      ctx.arc(C, C, R(413), a0, a1);
      ctx.stroke();
      // aresta exterior iluminada
      ctx.strokeStyle = 'rgba(150,190,220,0.28)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(C, C, R(450), a0 + 0.01, a1 - 0.01);
      ctx.stroke();
    }
    ctx.restore();
    circle(372, 5, '#050b13', 0.95);
    circle(368, 2.5, '#6f97b5', 0.55);

    // arcos ciano luminosos (r≈437)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(55,213,233,0.95)';
    ctx.shadowBlur = 26;
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * tau + 0.09;
      const a1 = a0 + (tau / 12) * 0.62;
      ctx.strokeStyle = 'rgba(80,226,246,0.95)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(C, C, R(436), a0, a1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(215,250,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(C, C, R(436), a0 + 0.03, a1 - 0.03);
      ctx.stroke();
    }
    ctx.restore();
    circle(447, 2, 'rgba(110,225,245,0.5)');

    // acentos laranja (r≈407)
    const orangeAngles = [-88, -62, -28, 28, 62, 88, 152, 208, 28 + 180, 62 + 180]; // graus
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,140,50,0.95)';
    ctx.shadowBlur = 24;
    for (const deg of orangeAngles) {
      const a = THREE.MathUtils.degToRad(deg);
      const half = THREE.MathUtils.degToRad(4.6);
      ctx.strokeStyle = 'rgba(255,150,58,0.98)';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(C, C, R(407), a - half, a + half);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,225,170,0.95)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(C, C, R(407), a - half * 0.7, a + half * 0.7);
      ctx.stroke();
    }
    ctx.restore();

    // marcações (ticks) r 398 → 376
    ctx.save();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * tau;
      const long = i % 6 === 0;
      ctx.strokeStyle = long ? 'rgba(190,245,255,0.9)' : 'rgba(110,225,240,0.55)';
      ctx.lineWidth = long ? 4.5 : 2.2;
      ctx.beginPath();
      ctx.moveTo(C + R(long ? 378 : 384) * Math.cos(a), C + R(long ? 378 : 384) * Math.sin(a));
      ctx.lineTo(C + R(396) * Math.cos(a), C + R(396) * Math.sin(a));
      ctx.stroke();
    }
    ctx.restore();

    // banda interior (364 → 298)
    g = ctx.createRadialGradient(C, C, R(298), C, C, R(366));
    g.addColorStop(0, '#0d2236');
    g.addColorStop(1, '#060d18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C, C, R(364), 0, tau);
    ctx.arc(C, C, R(298), 0, tau, true);
    ctx.fill();
    circle(364, 4, '#040910', 1);
    circle(300, 6, '#040910', 1);

    // pequenos traços ciano + laranja na banda interior
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(55,213,233,0.9)';
    ctx.shadowBlur = 14;
    for (let i = 0; i < 36; i++) {
      const a = ((i + 0.5) / 36) * tau;
      ctx.strokeStyle = 'rgba(70,214,238,0.7)';
      ctx.lineWidth = i % 3 === 0 ? 8 : 5;
      ctx.beginPath();
      ctx.arc(C, C, R(346), a - 0.026, a + 0.026);
      ctx.stroke();
    }
    ctx.shadowColor = 'rgba(255,140,50,0.9)';
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * tau;
      ctx.strokeStyle = 'rgba(255,150,60,0.9)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(C, C, R(324), a - 0.02, a + 0.02);
      ctx.stroke();
    }
    ctx.restore();

    // ── ÍRIS (r ≤ 298) ──
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, R(298), 0, tau);
    ctx.clip();
    g = ctx.createRadialGradient(C, C, R(104), C, C, R(298));
    g.addColorStop(0, '#a8f0ff');
    g.addColorStop(0.18, '#5fe0ff');
    g.addColorStop(0.36, '#27aee8');
    g.addColorStop(0.6, '#1268a8');
    g.addColorStop(0.82, '#0a3560');
    g.addColorStop(1, '#061a30');
    ctx.fillStyle = g;
    ctx.fillRect(C - R(300), C - R(300), R(600), R(600));

    // fibras radiais
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * tau + (rr() - 0.5) * 0.01;
      const r1 = 128 + rr() * 28;
      const r2 = 196 + rr() * 98;
      const br = rr();
      if (br > 0.88) ctx.strokeStyle = `rgba(228,250,255,${(0.16 + br * 0.34).toFixed(3)})`;
      else ctx.strokeStyle = `rgba(${60 + Math.floor(rr() * 70)},${195 + Math.floor(rr() * 45)},255,${(0.04 + br * 0.22).toFixed(3)})`;
      ctx.lineWidth = 1.1 + rr() * 2.3;
      ctx.beginPath();
      ctx.moveTo(C + R(r1) * Math.cos(a), C + R(r1) * Math.sin(a));
      ctx.lineTo(C + R(r2) * Math.cos(a), C + R(r2) * Math.sin(a));
      ctx.stroke();
    }
    // anel de dentículos escuros (r≈262)
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * tau;
      ctx.strokeStyle = 'rgba(4,18,34,0.62)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(C + R(256) * Math.cos(a), C + R(256) * Math.sin(a));
      ctx.lineTo(C + R(266) * Math.cos(a), C + R(266) * Math.sin(a));
      ctx.stroke();
    }
    // aros da íris
    ctx.shadowColor = 'rgba(70,220,250,0.9)';
    ctx.shadowBlur = 18;
    circle(284, 4, 'rgba(150,240,255,0.85)');
    circle(294, 2.5, 'rgba(170,245,255,0.6)');
    circle(214, 2, 'rgba(140,235,255,0.45)');
    ctx.shadowBlur = 0;
    // brilho especular (glint) superior-esquerdo
    const gx = C + R(196) * Math.cos(-2.25), gy = C + R(196) * Math.sin(-2.25);
    const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, R(46));
    gg.addColorStop(0, 'rgba(255,255,255,0.98)');
    gg.addColorStop(0.35, 'rgba(200,248,255,0.7)');
    gg.addColorStop(1, 'rgba(160,240,255,0)');
    ctx.fillStyle = gg;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(1, 0.72);
    ctx.translate(-gx, -gy);
    ctx.beginPath();
    ctx.arc(gx, gy, R(46), 0, tau);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // ── CENTRO: octógono escuro + “olho” ──
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(Math.PI / 8);
    const oct = R(84);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * tau;
      const x = oct * Math.cos(a), y = oct * Math.sin(a);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    g = ctx.createRadialGradient(0, -oct * 0.2, oct * 0.1, 0, 0, oct * 1.05);
    g.addColorStop(0, '#0e2a3e');
    g.addColorStop(0.55, '#071726');
    g.addColorStop(1, '#030b15');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = 'rgba(55,213,233,0.95)';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = 'rgba(60,214,236,0.95)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(110,230,248,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, oct * 0.62, 0, tau);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(70,220,250,0.95)';
    ctx.shadowBlur = 18;
    circle(34, 4, 'rgba(60,190,220,0.85)');
    circle(17, 3, 'rgba(150,240,255,0.95)');
    ctx.restore();
    ctx.fillStyle = '#8df0ff';
    ctx.beginPath();
    ctx.arc(C, C, R(8), 0, tau);
    ctx.fill();

    // reflexo diagonal no vidro (canto superior esquerdo)
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, R(452), 0, tau);
    ctx.clip();
    const refl = ctx.createLinearGradient(C - 600, C - 640, C - 150, C - 150);
    refl.addColorStop(0, 'rgba(200,230,255,0.16)');
    refl.addColorStop(0.5, 'rgba(200,230,255,0.03)');
    refl.addColorStop(1, 'rgba(200,230,255,0)');
    ctx.fillStyle = refl;
    ctx.beginPath();
    ctx.ellipse(C - 250, C - 280, R(240), R(150), -0.7, 0, tau);
    ctx.fill();
    ctx.restore();
  });
}

// ─────────────────────────── Laser (canvas 1400×88 → 1100×69 px) ───────────────────────────
function laserTexture() {
  return canvasTex(1400, 88, (ctx) => {
    const y = 44;
    ctx.clearRect(0, 0, 1400, 88);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,60,40,1)';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = 'rgba(255,72,52,0.95)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(1372, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,196,170,0.98)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(1372, y);
    ctx.stroke();
    // nós brilhantes (x = ±437 px do centro)
    for (const x of [144, 1256]) {
      // flare horizontal
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.2);
      let gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 78);
      gg.addColorStop(0, 'rgba(255,200,160,0.95)');
      gg.addColorStop(0.3, 'rgba(255,110,70,0.6)');
      gg.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(0, 0, 78, 0, TAU);
      ctx.fill();
      ctx.restore();
      // flare vertical
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.16, 1);
      gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 44);
      gg.addColorStop(0, 'rgba(255,210,180,0.9)');
      gg.addColorStop(0.5, 'rgba(255,120,80,0.45)');
      gg.addColorStop(1, 'rgba(255,90,50,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, TAU);
      ctx.fill();
      ctx.restore();
      // núcleo do nó
      gg = ctx.createRadialGradient(x, y, 0, x, y, 24);
      gg.addColorStop(0, 'rgba(255,255,245,1)');
      gg.addColorStop(0.35, 'rgba(255,170,125,0.95)');
      gg.addColorStop(1, 'rgba(255,90,50,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  });
}

// ─────────────────────────── Fundo: circuitos simétricos (1080×1920) ───────────────────────────
function circuitTexture() {
  return canvasTex(1080, 1920, (ctx, w, h) => {
    const cx = 540, cy = 960, tau = TAU;
    const r = rng(31337);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#07182a');
    g.addColorStop(0.45, '#051120');
    g.addColorStop(1, '#030b16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const stroke = (build, { alpha = 0.8, lw = 1.7, blur = 14, color = '80,222,244' } = {}) => {
      ctx.save();
      ctx.shadowColor = `rgba(${color},0.9)`;
      ctx.shadowBlur = blur;
      ctx.strokeStyle = `rgba(${color},${alpha})`;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      build(ctx);
      ctx.stroke();
      ctx.restore();
    };
    const dot = (x, y, rad, alpha = 0.9, color = '150,240,255') => {
      ctx.save();
      ctx.shadowColor = `rgba(${color},0.95)`;
      ctx.shadowBlur = 14;
      ctx.fillStyle = `rgba(${color},${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, tau);
      ctx.fill();
      ctx.restore();
    };
    const ringDot = (x, y, rad, alpha = 0.6) => {
      ctx.save();
      ctx.strokeStyle = `rgba(110,226,246,${alpha})`;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = 'rgba(70,215,240,0.8)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, tau);
      ctx.stroke();
      ctx.restore();
    };

    // arcos concêntricos em volta do HUD (cantos)
    ctx.save();
    for (const R0 of [522, 560, 612]) {
      for (const [a0, a1] of [[0.42, 1.15], [1.99, 2.72], [3.56, 4.29], [5.13, 5.86]]) {
        const a = 0.42 + r() * 0.01;
        stroke((c) => c.arc(cx, cy, R0, a0 + a, a1 + a), { alpha: R0 === 560 ? 0.6 : 0.3, lw: R0 === 560 ? 2.2 : 1.6, blur: 12 });
      }
    }
    ctx.restore();
    // pontos ao longo do arco de r=560
    for (const base of [0.42, 1.99, 3.56, 5.13]) {
      for (let i = 0; i < 9; i++) {
        const a = base + 0.08 + i * 0.075;
        dot(cx + 560 * Math.cos(a), cy + 560 * Math.sin(a), i % 3 === 0 ? 4.2 : 2.6, i % 3 === 0 ? 0.95 : 0.55);
      }
    }

    // linhas de circuito (espelhadas) do topo e da base para o centro
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const x0 = cx + dir * (505 - i * 33);
        const xe = cx + dir * (10 + i * 4.2);
        const ye = 26 + i * 15;
        const alpha = 0.8 - i * 0.045;
        stroke((c) => {
          c.moveTo(x0, 1975);
          c.bezierCurveTo(x0, 1500, cx + dir * (150 + i * 9), 800 + i * 14, xe, ye);
        }, { alpha: alpha * 0.78, lw: 1.8, blur: 12 });
        ringDot(xe, ye, i % 3 === 0 ? 10 : 7, 0.55);
        dot(xe, ye, i % 3 === 0 ? 5 : 3.4, 0.95);
        // espelho inferior
        const yb = h - ye;
        stroke((c) => {
          c.moveTo(x0, -55);
          c.bezierCurveTo(x0, 420, cx + dir * (150 + i * 9), 1120 - i * 14, xe, yb);
        }, { alpha: alpha * 0.7, lw: 1.8, blur: 12 });
        ringDot(xe, yb, i % 3 === 0 ? 10 : 7, 0.5);
        dot(xe, yb, i % 3 === 0 ? 5 : 3.4, 0.9);
      }
    }

    // arcos em “V” invertido (chevrons) por cima e por baixo do HUD
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const yApex = 500 - j * 46, half = 205 + j * 50;
        stroke((c) => {
          c.moveTo(cx - half, yApex + 300);
          c.quadraticCurveTo(cx, yApex - 34, cx + half, yApex + 300);
        }, { alpha: 0.22 - j * 0.035, lw: 1.5, blur: 9 });
      }
    }
    // acentos laranja discretos (topo e base, no eixo)
    for (const [x, y] of [[cx - 62, 447], [cx + 62, 447], [cx - 62, 1467], [cx + 62, 1467]]) {
      ctx.save();
      ctx.shadowColor = 'rgba(255,140,50,0.95)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,150,60,0.9)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x + 14, y);
      ctx.stroke();
      ctx.restore();
    }

    // vinheta
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(cx, cy, 380, cx, cy, 1180);
    vg.addColorStop(0, 'rgba(1,4,10,0)');
    vg.addColorStop(0.7, 'rgba(1,4,10,0.22)');
    vg.addColorStop(1, 'rgba(1,4,10,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

export function createVisao() {
  const scene = new THREE.Scene();
  scene.background = circuitTexture();

  const camera = new THREE.OrthographicCamera(-540, 540, 960, -960, 0.1, 3000);
  camera.position.set(0, 0, 1000);

  // ── HUD (grupo que “respira”) ──
  const hud = new THREE.Group();
  scene.add(hud);

  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1000),
    new THREE.MeshBasicMaterial({ map: hudTexture(), transparent: true, depthWrite: false }),
  );
  hud.add(disc);

  // halo ciano pulsante sobre a íris (2 ciclos por plano, ±30 %)
  const irisGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: glowTexture('70,215,255', 256, 0.04), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  irisGlow.scale.set(760, 760, 1);
  irisGlow.position.z = 0.4;
  hud.add(irisGlow);
  const irisGlow2 = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: glowTexture('180,240,255', 256, 0.02), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  irisGlow2.scale.set(360, 360, 1);
  irisGlow2.position.z = 0.5;
  hud.add(irisGlow2);

  // ── Laser vermelho ──
  const laser = new THREE.Mesh(
    new THREE.PlaneGeometry(1100, 69.14),
    new THREE.MeshBasicMaterial({ map: laserTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }),
  );
  laser.position.z = 2;
  scene.add(laser);

  // ── Luz quente de acento (halo laranja suave atrás do HUD, quase imperceptível) ──
  const warm = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: glowTexture('255,120,60', 256, 0.05), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  warm.scale.set(1500, 1100, 1);
  warm.position.set(0, -80, -3);
  scene.add(warm);

  function update(u) {
    // respiração do HUD — ajustes exatos da referência (R² = 1,000)
    const s = 1 + 0.0615 * Math.sin(TAU * u);
    hud.scale.set(s, s, 1);
    hud.position.set(28.6 * Math.sin(2 * TAU * u), 51.3 * Math.cos(TAU * u), 0);

    // pulso ciano: 2 ciclos, ±30 %
    const pulse = 1 + 0.3 * Math.sin(2 * TAU * (u - 0.09));
    irisGlow.material.opacity = 0.13 * pulse;
    irisGlow2.material.opacity = 0.07 * pulse;
    irisGlow.scale.setScalar(760 * (0.98 + 0.04 * pulse));
    irisGlow2.scale.setScalar(360 * (0.97 + 0.06 * pulse));
    warm.material.opacity = 0.06 + 0.04 * Math.sin(TAU * u + 1.2);

    // laser: y(t) = 945,1 + 426,1·cos(2πu + 0,675) px (y para baixo) → mundo = 960 − y
    laser.position.y = 14.9 - 426.1 * Math.cos(TAU * u + 0.675);
    laser.material.opacity = 0.93 + 0.07 * Math.sin(2 * TAU * u + 0.4);
  }

  return { name: 'O Olho', scene, camera, bloom: { strength: 0.42, radius: 0.55, threshold: 0.8 }, update };
}
