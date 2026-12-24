// METAHUMAN caseiro — personagem humano procedural e articulado (≈ 4–6 mil triângulos cada).
// Cabeça esculpida (crânio por revolução, queixo, nariz, orelhas, olhos com íris/pupila/brilho,
// sobrancelhas, lábios), cabelo em 5 estilos, pescoço, casaco com gola/lapelas/botões/abertura,
// cachecol, camisa, braços com mangas e punhos, mãos, calças, joelhos e sapatos.
// Articulações: anca, joelho, tornozelo, coluna, ombro, cotovelo, pescoço, cabeça.
// Uso: const P = createMetaHuman(seed); P.group (aos pés, virado para +z); P.walk(fase); P.idle(t, ph); P.strum(t)
import * as THREE from 'three';
import { TAU, rng } from './lib.js';

// ─────────────────────────── materiais (cache por cor) ───────────────────────────
const matCache = new Map();
function M(color, rough = 0.8, metal = 0.0, extra) {
  const key = `${color}|${rough}|${metal}|${extra ? JSON.stringify(extra) : ''}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 0.35, ...(extra || {}) }));
  }
  return matCache.get(key);
}

// paletas (alinhadas com a tríade do estilo: navy + ciano + ouro + faísca quente)
const COATS = [0x1b2a4a, 0x22262e, 0x7a2438, 0xb07a3c, 0xd8cbb0, 0x1f6f78, 0xc8323c, 0xd9a03c, 0x4a5a3a, 0x8a94a6, 0xd86a8a, 0xe8e4da, 0x2e3f66, 0x5a2f4a, 0x141a26, 0x6a2a2a];
const PANTS = [0x161b28, 0x23283a, 0x2a2233, 0x3a3f52, 0x1e2530, 0x2e2a3a, 0x4a4e5a, 0x6a5a4a];
const SKINS = [0xf1c9a5, 0xe6b892, 0xd9a377, 0xc08a5e, 0xa8714b, 0x8a5a3a, 0x7a4a2e, 0x5a3620];
const HAIRS = [0x14100e, 0x241812, 0x3a2416, 0x4a2e1a, 0x5a3a20, 0x6b4a2a, 0x8a6a3a, 0x9c7a4a, 0x0c0c10, 0x7a2e18, 0x2a2a2e];
const IRIS = [0x3a2416, 0x5a3a1c, 0x2a4a6a, 0x3a5a3a, 0x1a1a1e, 0x6a8aa0];
const SHOES = [0x0b0d12, 0x16110e, 0x2a1e1a, 0x1a1c22, 0xd8cbb0, 0x3a2a20];
const SHIRTS = [0xe8e4da, 0x37d5e9, 0xd9a03c, 0xc8323c, 0x1b2a4a, 0xd86a8a, 0x5cf2b8, 0x8a94a6];
const SCARVES = [0xc8323c, 0x37d5e9, 0xe8e4da, 0xd9a03c, 0xd86a8a, 0x1f6f78, 0xb58cff];
const UMB = [0xd8cbb0, 0x37d5e9, 0xc8323c, 0xd9a03c, 0x1b2a4a, 0xe8e4da, 0xd86a8a, 0x1f6f78];
const LIPS = [0xb0605a, 0xa85a55, 0x9a5050, 0xc06a68, 0x8a4a44, 0xbf6266];

let UMB_GEO = null;
function umbrellaGeo() {
  if (!UMB_GEO) {
    UMB_GEO = {
      canopy: new THREE.ConeGeometry(0.58, 0.22, 10, 1, true),
      stick: new THREE.CylinderGeometry(0.012, 0.012, 1.02, 6),
      tip: new THREE.CylinderGeometry(0.006, 0.012, 0.09, 6),
    };
  }
  return UMB_GEO;
}

// ─────────────────────────── perfis suaves (lathe) ───────────────────────────
function smoothProfile(ctrl, n = 26) {
  const curve = new THREE.SplineCurve(ctrl.map(([r, y]) => new THREE.Vector2(r, y)));
  return curve.getPoints(n).map((p) => new THREE.Vector2(Math.max(0.0002, p.x), p.y));
}
function lathe(ctrl, n = 26, seg = 22) {
  return new THREE.LatheGeometry(smoothProfile(ctrl, n), seg);
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// geometrias partilhadas
let G = null;
function geos() {
  if (G) return G;
  const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
  G = {
    eyeball: sph(0.0138, 16, 12),
    iris: new THREE.CircleGeometry(0.0076, 18),
    pupil: new THREE.CircleGeometry(0.0034, 12),
    glint: new THREE.CircleGeometry(0.0016, 8),
    ear: sph(1, 10, 8),
    brow: new THREE.BoxGeometry(0.032, 0.0048, 0.006).translate(0.016, 0, 0),
    upperLip: sph(1, 12, 8),
    lowerLip: sph(1, 12, 8),
    nose: new THREE.CapsuleGeometry(0.0135, 0.02, 4, 10),
    noseTip: sph(0.0148, 12, 10),
    button: sph(0.0105, 10, 8),
    chin: sph(1, 12, 8),
    neck: new THREE.CylinderGeometry(0.041, 0.048, 0.10, 16),
    upperArm: new THREE.CapsuleGeometry(1, 1, 4, 12),
    hand: sph(1, 12, 10),
    thumb: new THREE.CapsuleGeometry(0.014, 0.028, 3, 8),
    cuff: new THREE.CylinderGeometry(0.051, 0.049, 0.035, 14),
    shoulderCap: sph(1, 14, 10),
    kneeCap: sph(1, 12, 10),
    shoe: new THREE.BoxGeometry(0.092, 0.072, 0.255),
    sole: new THREE.BoxGeometry(0.098, 0.02, 0.262),
    hairCap: null, // gerado por estilo
  };
  return G;
}

/** Cabelo: calota que assenta no crânio (testa livre), nuca e variações por estilo. */
function buildHair(r, style, mat) {
  const g = new THREE.Group();
  const capGeo = new THREE.SphereGeometry(0.086, 24, 14, 0, TAU, 0, style === 'crop' ? 1.04 : 1.18);
  const cap = new THREE.Mesh(capGeo, mat);
  cap.scale.set(0.985, 1.06, 1.13);
  cap.position.set(0, 0.105, -0.006);
  cap.rotation.x = -0.30; // testa livre, topo/nuca cobertos
  g.add(cap);
  const nape = new THREE.Mesh(new THREE.SphereGeometry(0.080, 20, 12, Math.PI * 1.10, Math.PI * 0.80, 0.5, 1.35), mat);
  nape.scale.set(0.985, 1.06, 1.12);
  nape.position.set(0, 0.101, -0.006);
  g.add(nape);
  if (style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), mat);
    bun.position.set(0.004, 0.114, -0.092);
    g.add(bun);
  } else if (style === 'long') {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.060, 0.17, 4, 12), mat);
    back.scale.set(1.10, 1, 0.56);
    back.position.set(0, -0.030, -0.066);
    g.add(back);
    for (const sx of [-1, 1]) {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.14, 3, 8), mat);
      strand.scale.set(0.9, 1, 1.12);
      strand.position.set(sx * 0.070, 0.012, -0.018);
      g.add(strand);
    }
  } else if (style === 'curl') {
    const vol = new THREE.Mesh(new THREE.SphereGeometry(0.098, 22, 14, 0, TAU, 0, 1.24), mat);
    vol.scale.set(1.0, 0.95, 1.04);
    vol.position.set(0, 0.107, -0.022);
    vol.rotation.x = -0.30;
    g.add(vol);
    const rr = rng(31);
    for (let i = 0; i < 34; i++) {
      const a = rr() * TAU;
      const el = 0.05 + rr() * 1.05;
      const cx = Math.cos(a) * Math.cos(el) * 0.092;
      const cz = Math.sin(a) * Math.cos(el) * 0.096 - 0.024;
      const cy = 0.114 + Math.sin(el) * 0.084;
      if (cz > 0.050 && cy < 0.165) continue; // não tapar a testa
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.020 + rr() * 0.010, 8, 6), mat);
      sph.position.set(cx, cy, cz);
      g.add(sph);
    }
  }
  return g;
}

// ─────────────────────────── personagem ───────────────────────────
/**
 * @param {number} seed
 * @param {{umbrella?:boolean, female?:boolean}} opts
 */
export function createMetaHuman(seed, opts = {}) {
  const r = rng(seed * 7919 + 13);
  const female = opts.female ?? (r() < 0.5);
  const skin = SKINS[Math.floor(r() * SKINS.length)];
  const hairCol = HAIRS[Math.floor(r() * HAIRS.length)];
  const coatCol = COATS[Math.floor(r() * COATS.length)];
  const pantsCol = PANTS[Math.floor(r() * PANTS.length)];
  const shoeCol = SHOES[Math.floor(r() * SHOES.length)];
  const shirtCol = SHIRTS[Math.floor(r() * SHIRTS.length)];
  const lipCol = LIPS[Math.floor(r() * LIPS.length)];
  const irisCol = IRIS[Math.floor(r() * IRIS.length)];
  const hasScarf = r() < 0.38;
  const scarfCol = SCARVES[Math.floor(r() * SCARVES.length)];
  const hairStyle = female ? ['long', 'bun', 'long', 'curl', 'crop'][Math.floor(r() * 5)] : ['crop', 'crop', 'short', 'curl', 'short', 'bun'][Math.floor(r() * 6)];
  const coatLen = female ? [0.62, 0.5, 0.72][Math.floor(r() * 3)] : [0.72, 0.82, 0.5][Math.floor(r() * 3)]; // comprimento da bainha
  // cor da gola/lapela ligeiramente mais escura
  const coatDark = new THREE.Color(coatCol).multiplyScalar(0.72).getHex();
  const g = geos();
  const skinM = M(skin, 0.52, 0.0, { envMapIntensity: 0.45 });
  const skinShade = new THREE.Color(skin).multiplyScalar(0.86).getHex();
  const hairM = M(hairCol, 0.55, 0.05, { envMapIntensity: 0.5 });
  const coatM = M(coatCol, 0.84);
  const coatDarkM = M(coatDark, 0.86);
  const pantsM = M(pantsCol, 0.86);
  const shoeM = M(shoeCol, 0.42, 0.1);
  const shirtM = M(shirtCol, 0.75);
  const lipM = M(lipCol, 0.42);
  const eyeWhiteM = M(0xf1ece4, 0.22);
  const irisM = M(irisCol, 0.25);
  const blackM = M(0x050505, 0.2);
  const glintM = M(0xffffff, 0.1, 0, { emissive: 0xffffff, emissiveIntensity: 1.2 });

  const group = new THREE.Group();

  // ══════════ CABEÇA ══════════
  // crânio por revolução (queixo → coroa), esticado em profundidade (z)
  const skullProfile = lathe([[0.0005, -0.004], [0.020, 0.002], [0.038, 0.018], [0.055, 0.042], [0.066, 0.068], [0.073, 0.095], [0.0745, 0.118], [0.071, 0.142], [0.060, 0.164], [0.040, 0.181], [0.0005, 0.190]], 24, 24);
  const head = new THREE.Group();
  head.position.set(0, 1.555, 0.004);
  const skull = addMesh(head, skullProfile, skinM);
  skull.scale.set(0.97, 1.0, 1.13);
  skull.position.z = -0.008;
  // z aproximado da superfície da cara para assentar os traços (nada flutua)
  const faceZ = (x, y) => {
    const rr0 = 0.0745 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.105) / 0.098, 2)));
    const rx = Math.sqrt(Math.max(0.0001, rr0 * rr0 - x * x));
    return rx * 1.13 * 0.97 - 0.008;
  };
  // queixo e maçãs do rosto (suaves, embutidos)
  // nariz: uma cápsula inclinada só (ponte → ponta), ligeiramente maior em baixo
  const nose = addMesh(head, new THREE.ConeGeometry(0.0175, 0.050, 12), skinM, 0, 0.0685, faceZ(0, 0.0685) + 0.0085);
  nose.rotation.x = 1.92; // aponta para a frente e ligeiramente para baixo
  nose.scale.set(0.86, 1.0, 0.78);
  const noseTip = addMesh(head, g.noseTip, skinM, 0, 0.0605, faceZ(0, 0.0605) + 0.0125);
  noseTip.scale.set(0.80, 0.74, 0.90);
  // orelhas
  for (const sx of [-1, 1]) {
    const ear = addMesh(head, g.ear, skinM, sx * 0.0705, 0.084, -0.002);
    ear.scale.set(0.009, 0.024, 0.015);
    ear.rotation.y = sx * -0.25;
  }
  // olhos: globo ligeiramente saliente + íris + pupila + brilho + pálpebras
  for (const sx of [-1, 1]) {
    const ex = sx * 0.0300, ey = 0.095, ez = faceZ(0.0300, 0.095) - 0.0124;
    const ball = addMesh(head, g.eyeball, eyeWhiteM, ex, ey, ez);
    ball.scale.set(1.0, 0.93, 1.0);
    addMesh(head, g.iris, irisM, ex - sx * 0.0008, ey, ez + 0.01265);
    addMesh(head, g.pupil, blackM, ex - sx * 0.0008, ey, ez + 0.01305);
    addMesh(head, g.glint, glintM, ex - sx * 0.0008 + 0.0026, ey + 0.0026, ez + 0.01345);
    const lid = addMesh(head, g.ear, skinM, ex, ey + 0.0082, ez + 0.0020);
    lid.scale.set(0.0165, 0.0068, 0.0135);
    lid.rotation.x = -0.30;
    const lid2 = addMesh(head, g.ear, skinM, ex, ey - 0.0088, ez + 0.0015);
    lid2.scale.set(0.0150, 0.0042, 0.0115);
    lid2.rotation.x = 0.35;
    // sobrancelha
    const brow = addMesh(head, g.brow, M(new THREE.Color(hairCol).multiplyScalar(0.8).getHex(), 0.6), ex - sx * 0.0165, 0.1115 + (female ? 0.0035 : 0), faceZ(0.030, 0.1115) + 0.0042);
    brow.scale.set(sx * (female ? 0.82 : 1.02), 1.15, 1);
    brow.rotation.z = sx * -0.09;
    brow.rotation.y = sx * -0.40;
  }
  // lábios (encostados à cara)
  const mz = faceZ(0, 0.034);
  const up = addMesh(head, g.upperLip, lipM, 0, 0.0368, mz + 0.0006);
  up.scale.set(0.0180, 0.0048, 0.0082);
  const lo = addMesh(head, g.lowerLip, lipM, 0, 0.0298, mz - 0.0008);
  lo.scale.set(0.0155, 0.0058, 0.0088);
  // cabelo
  head.add(buildHair(r, hairStyle, hairM));
  // pescoço + cabeça na hierarquia
  addMesh(group, g.neck, skinM, 0, 1.525, -0.004);
  group.add(head);

  // ══════════ TRONCO (com pivô na coluna) ══════════
  const sw = female ? 0.168 : 0.196; // meia-largura dos ombros
  const hipW = female ? 0.10 : 0.095;
  const torso = new THREE.Group();
  torso.position.set(0, 0.99, 0); // pivô na cintura/anca
  group.add(torso);

  const hem = coatLen;
  const chestR = female ? 0.226 : 0.238;
  const waistR = female ? 0.172 : 0.196;
  const hemR = female ? 0.262 : 0.245;
  const prof = [
    [0.0004, hem + 0.06], [hemR * 0.72, hem + 0.012], [hemR, hem], [hemR * 0.99, hem + 0.1],
    [hemR * 0.93, 0.9], [waistR, 1.075], [chestR * 0.93, 1.2], [chestR, 1.31], [chestR * 0.96, 1.385],
    [sw + 0.005, 1.44], [0.165, 1.475], [0.098, 1.505], [0.07, 1.525],
  ].map(([rr, y]) => [rr, y - 0.99]); // relativos ao pivô (y 0.99)
  const coat = addMesh(torso, lathe(prof, 34, 22), coatM);
  coat.scale.set(1, 1, 0.66);
  // abertura frontal + botões
  const placket = addMesh(torso, new THREE.BoxGeometry(0.016, 1.50 - hem - 0.03, 0.012), coatDarkM, 0.0, (1.50 + hem) / 2 - 0.99 + 0.01, 0.66 * (chestR * 0.985));
  placket.rotation.x = 0.035;
  for (let i = 0; i < 4; i++) {
    const by = 1.38 - i * 0.14 - 0.99;
    const bz = 0.66 * (i === 0 ? chestR * 0.99 : i === 1 ? chestR * 0.95 : i === 2 ? waistR * 1.06 : hemR * 0.9) + 0.006;
    addMesh(torso, g.button, i === 0 && female ? M(0xd9b25c, 0.35, 0.8) : coatDarkM, 0.026, by, bz);
  }
  // camisa em V (peito)
  const shirt = addMesh(torso, new THREE.PlaneGeometry(0.055, 0.15), shirtM, 0, 1.425 - 0.99, 0.66 * chestR + 0.010);
  shirt.rotation.x = -0.12;
  // lapelas
  for (const sx of [-1, 1]) {
    const lap = addMesh(torso, new THREE.BoxGeometry(0.036, 0.15, 0.012), coatDarkM, sx * 0.050, 1.42 - 0.99, 0.66 * chestR + 0.002);
    lap.rotation.z = sx * 0.30;
    lap.rotation.x = -0.10;
    lap.rotation.y = sx * -0.30;
  }
  // gola
  const collar = addMesh(torso, new THREE.TorusGeometry(0.070, 0.018, 10, 20), coatDarkM, 0, 1.512 - 0.99, -0.006);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.1, 1, 0.82);
  // cachecol
  if (hasScarf) {
    const sc = addMesh(torso, new THREE.TorusGeometry(0.056, 0.026, 10, 20), M(scarfCol, 0.9), 0, 1.514 - 0.99, -0.006);
    sc.rotation.x = Math.PI / 2;
    sc.scale.set(1.18, 1, 0.86);
    const tail = addMesh(torso, new THREE.BoxGeometry(0.052, 0.27, 0.024), M(scarfCol, 0.9), 0.060, 1.365 - 0.99, 0.150);
    tail.rotation.x = -0.09;
    tail.rotation.z = -0.07;
  } else {
    // gola da camisa
    for (const sx of [-1, 1]) {
      const c = addMesh(torso, new THREE.BoxGeometry(0.046, 0.038, 0.012), shirtM, sx * 0.032, 1.488 - 0.99, 0.112);
      c.rotation.z = sx * 0.55;
      c.rotation.x = -0.5;
    }
  }
  // anca/pelvis
  const pelvis = addMesh(torso, new THREE.SphereGeometry(1, 16, 10), pantsM, 0, 0.93 - 0.99, 0);
  pelvis.scale.set(hipW + 0.065, 0.135, 0.125);

  // ══════════ BRAÇOS ══════════
  const makeArm = (sx) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * (sw + 0.006), 1.430 - 0.99, 0);
    torso.add(shoulder);
    const cap = addMesh(shoulder, g.shoulderCap, coatM, sx * -0.018, -0.034, 0);
    cap.scale.set(0.052, 0.060, 0.054);
    const upper = addMesh(shoulder, g.upperArm, coatM, 0, -0.150, 0);
    upper.scale.set(0.049, 0.138, 0.050); // cápsula: total ≈ 0.325
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.298, 0);
    shoulder.add(elbow);
    const fore = addMesh(elbow, g.upperArm, coatM, 0, -0.118, 0);
    fore.scale.set(0.047, 0.098, 0.047); // total ≈ 0.268
    addMesh(elbow, g.cuff, coatDarkM, 0, -0.232, 0);
    const hand = new THREE.Group();
    hand.position.set(0, -0.262, 0);
    elbow.add(hand);
    const palm = addMesh(hand, g.hand, skinM, 0, -0.042, 0.006);
    palm.scale.set(0.036, 0.058, 0.024);
    const thumb = addMesh(hand, g.thumb, skinM, sx * -0.032 * -1, -0.028, 0.022);
    thumb.rotation.z = sx * 0.5;
    thumb.rotation.x = -0.5;
    return { shoulder, elbow, hand };
  };
  const armL = makeArm(-1), armR = makeArm(1);

  // ══════════ PERNAS ══════════
  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * hipW, 0.93, 0);
    group.add(hip);
    const thigh = addMesh(hip, g.upperArm, pantsM, 0, -0.185, 0);
    thigh.scale.set(female ? 0.078 : 0.085, 0.175, female ? 0.080 : 0.088);
    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);
    const kc = addMesh(knee, g.kneeCap, pantsM, 0, 0, 0.006);
    kc.scale.set(0.066, 0.066, 0.068);
    const shin = addMesh(knee, g.upperArm, pantsM, 0, -0.185, 0);
    shin.scale.set(0.06, 0.175, 0.062);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.425, 0);
    knee.add(ankle);
    addMesh(ankle, g.shoe, shoeM, 0, -0.034, 0.055);
    addMesh(ankle, g.sole, M(0x08090c, 0.8), 0, -0.062, 0.055);
    return { hip, knee, ankle };
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  // ══════════ GUARDA-CHUVA (na mão direita, escondido por defeito) ══════════
  let umb = null;
  if (opts.umbrella) {
    const ug = umbrellaGeo();
    umb = new THREE.Group();
    const uc = UMB[Math.floor(r() * UMB.length)];
    const stick = addMesh(umb, ug.stick, M(0x1a1a1e, 0.5, 0.4), 0, 0, 0);
    addMesh(umb, ug.tip, M(0x1a1a1e, 0.5, 0.4), 0, 0.55, 0);
    const canopy = addMesh(umb, ug.canopy, M(uc, 0.58, 0.05, { side: THREE.DoubleSide }), 0, 0.50, 0);
    canopy.castShadow = false;
    // 8 varetas finas
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const rib = addMesh(umb, new THREE.CylinderGeometry(0.0045, 0.0045, 0.60, 4), M(0x1a1a1e, 0.5, 0.4), Math.cos(a) * 0.29, 0.395, Math.sin(a) * 0.29);
      rib.rotation.z = Math.cos(a) * 1.08;
      rib.rotation.x = -Math.sin(a) * 1.08;
    }
    umb.visible = false;
    umb.position.set(0.085, 0.0, 0.03);
    umb.rotation.x = -0.12;
    armR.hand.add(umb);
  }
  const scale = (female ? 0.94 : 0.985) + r() * 0.05; // altura final ≈ 1,66–1,80 m
  group.scale.setScalar(scale);

  // ══════════ POSES ══════════
  const P = {
    group, g: group, isHuman: true, umb, female, height: 1.78 * scale,
    walk(phase, amp = 1) {
      const s = Math.sin(phase), c = Math.cos(phase);
      const holding = umb && umb.visible;
      // pernas
      legL.hip.rotation.x = -0.50 * s * amp;
      legR.hip.rotation.x = 0.50 * s * amp;
      const kL = Math.max(0, Math.cos(phase + 0.30)) * amp;
      const kR = Math.max(0, Math.cos(phase + 0.30 + Math.PI)) * amp;
      legL.knee.rotation.x = 0.12 + 0.95 * kL;
      legR.knee.rotation.x = 0.12 + 0.95 * kR;
      legL.ankle.rotation.x = -(legL.hip.rotation.x + legL.knee.rotation.x) * 0.55;
      legR.ankle.rotation.x = -(legR.hip.rotation.x + legR.knee.rotation.x) * 0.55;
      // braços
      if (holding) {
        armR.shoulder.rotation.x = -0.62; armR.shoulder.rotation.z = 0.26; armR.elbow.rotation.x = -1.42;
        armL.shoulder.rotation.x = 0.42 * s * amp; armL.shoulder.rotation.z = -0.07; armL.elbow.rotation.x = -0.28;
      } else {
        armL.shoulder.rotation.x = 0.46 * s * amp; armL.shoulder.rotation.z = -0.08; armL.elbow.rotation.x = -0.22 - 0.22 * Math.max(0, -s) * amp;
        armR.shoulder.rotation.x = -0.46 * s * amp; armR.shoulder.rotation.z = 0.08; armR.elbow.rotation.x = -0.22 - 0.22 * Math.max(0, s) * amp;
      }
      // tronco / cabeça
      torso.rotation.z = 0.035 * s * amp;
      torso.rotation.y = 0.085 * s * amp;
      torso.rotation.x = 0.05 * amp;
      torso.position.y = 0.99 + 0.022 * Math.abs(c) * amp - 0.012 * amp;
      head.rotation.set(-0.02 * amp, -0.06 * s * amp, 0);
      bodyBob = torso.position.y;
    },
    idle(t, ph, look = true) {
      const b = Math.sin(t * 1.4 + ph), b2 = Math.sin(t * 0.72 + ph * 1.3);
      legL.hip.rotation.x = 0.02; legR.hip.rotation.x = -0.03;
      legL.knee.rotation.x = 0.06; legR.knee.rotation.x = 0.10;
      legL.ankle.rotation.x = -0.05; legR.ankle.rotation.x = -0.05;
      legL.hip.rotation.z = -0.02 + 0.012 * b2; legR.hip.rotation.z = 0.02 - 0.012 * b2;
      torso.rotation.set(0.02 + 0.008 * b, 0.05 * b2, 0.028 * b2);
      torso.position.y = 0.99 + 0.006 * b;
      armL.shoulder.rotation.set(0.06 * b, 0, -0.09); armL.elbow.rotation.x = -0.16;
      armR.shoulder.rotation.set(-0.05 * b, 0, 0.09); armR.elbow.rotation.x = -0.15;
      if (this.umb && this.umb.visible) {
        armR.shoulder.rotation.set(-0.62, 0, 0.26);
        armR.elbow.rotation.x = -1.42;
      }
      head.rotation.set(0.02 + 0.02 * b, look ? 0.42 * Math.sin(t * 0.42 + ph * 1.9) : 0, 0.03 * b2);
    },
    /** músico: braço direito a raspar a viola, cabeça a marcar o tempo */
    strum(t, ph = 0) {
      this.idle(t, ph, false);
      const b = Math.sin(t * 5.2 + ph), c = Math.sin(t * 2.6 + ph);
      armR.shoulder.rotation.set(-0.62 + 0.12 * b, 0, 0.22);
      armR.elbow.rotation.x = -1.05 + 0.28 * b;
      armL.shoulder.rotation.set(-0.78, 0, -0.18);
      armL.elbow.rotation.x = -1.15;
      torso.rotation.set(0.06 + 0.03 * c, 0.05 * Math.sin(t * 0.5), 0.05 * c);
      head.rotation.set(0.16 + 0.08 * b, 0.08 * Math.sin(t * 0.45), 0.04 * c);
    },
  };
  let bodyBob = 0;
  return P;
}
