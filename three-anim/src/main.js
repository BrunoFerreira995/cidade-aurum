import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/*
 * ─────────────────────────────────────────────────────────────────────────────
 *  ANIMAÇÃO
 *  Toda a cena é função pura de `t` (segundos). Nada depende de relógio,
 *  aleatoriedade ou eventos: o mesmo `t` gera sempre o mesmo frame. É isso que
 *  permite renderizar frame a frame e exportar um MP4 determinístico.
 *  Todas as velocidades são múltiplos inteiros de 2π / duração → o vídeo
 *  resultante faz loop perfeito.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const params = new URLSearchParams(location.search);
const EXPORT = params.has('export');

/** Configuração padrão. Pode ser sobrescrita pela CLI (`--width`, `--height`, `--fps`, `--duration`). */
export const CONFIG = {
  width: Number(params.get('width')) || 1920,
  height: Number(params.get('height')) || 1080,
  fps: Number(params.get('fps')) || 30,
  duration: Number(params.get('duration')) || 8, // segundos (o loop da animação usa este valor)
};

const TAU = Math.PI * 2;

if (EXPORT) document.body.classList.add('export');

// ─── Renderer ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true, // necessário para capturar o canvas
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(EXPORT ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(
  EXPORT ? CONFIG.width : window.innerWidth,
  EXPORT ? CONFIG.height : window.innerHeight,
);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

// ─── Cena, câmera, ambiente ──────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e17);
scene.fog = new THREE.Fog(0x0b0e17, 13, 30);

const camera = new THREE.PerspectiveCamera(
  38,
  (EXPORT ? CONFIG.width : window.innerWidth) / (EXPORT ? CONFIG.height : window.innerHeight),
  0.1,
  100,
);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.75;

// ─── Luzes ───────────────────────────────────────────────────────────────────
scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x1a1030, 0.45));

const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
key.position.set(5, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -7;
key.shadow.camera.right = 7;
key.shadow.camera.top = 7;
key.shadow.camera.bottom = -7;
key.shadow.camera.near = 1;
key.shadow.camera.far = 25;
key.shadow.bias = -0.0004;
key.shadow.radius = 4;
scene.add(key);

const rimMagenta = new THREE.PointLight(0xff3d8b, 70, 22, 2);
rimMagenta.position.set(-5, 3.2, -4);
scene.add(rimMagenta);

const rimCyan = new THREE.PointLight(0x35d6ff, 70, 22, 2);
rimCyan.position.set(5.2, 2.6, -3.2);
scene.add(rimCyan);

// ─── Chão ────────────────────────────────────────────────────────────────────
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(30, 96),
  new THREE.MeshStandardMaterial({ color: 0x11162a, roughness: 0.38, metalness: 0.55 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ─── Objetos ─────────────────────────────────────────────────────────────────
const hero = new THREE.Group();
hero.position.y = 2.05;
scene.add(hero);

const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(1.0, 0.33, 240, 40),
  new THREE.MeshPhysicalMaterial({
    color: 0xff5a3c,
    metalness: 1,
    roughness: 0.17,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  }),
);
knot.castShadow = true;
knot.receiveShadow = true;
hero.add(knot);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2.05, 0.04, 24, 220),
  new THREE.MeshStandardMaterial({
    color: 0xdfe7ff,
    metalness: 1,
    roughness: 0.12,
    emissive: 0x2a3a66,
    emissiveIntensity: 0.6,
  }),
);
ring.position.y = 2.05;
ring.rotation.x = 1.12;
ring.castShadow = true;
scene.add(ring);

const cyan = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.42, 0),
  new THREE.MeshPhysicalMaterial({ color: 0x35d6ff, metalness: 0.92, roughness: 0.1, clearcoat: 1 }),
);
cyan.castShadow = true;
scene.add(cyan);

const gold = new THREE.Mesh(
  new THREE.SphereGeometry(0.3, 48, 32),
  new THREE.MeshPhysicalMaterial({ color: 0xffd166, metalness: 1, roughness: 0.06, clearcoat: 1 }),
);
gold.castShadow = true;
scene.add(gold);

const satellites = [];
const satGeos = [
  new THREE.BoxGeometry(0.26, 0.26, 0.26),
  new THREE.OctahedronGeometry(0.2, 0),
  new THREE.TetrahedronGeometry(0.24, 0),
];
const satMats = [
  new THREE.MeshPhysicalMaterial({ color: 0xf5f3ff, metalness: 0.9, roughness: 0.15, clearcoat: 1 }),
  new THREE.MeshPhysicalMaterial({ color: 0xff3d8b, metalness: 0.85, roughness: 0.18, clearcoat: 1 }),
  new THREE.MeshPhysicalMaterial({ color: 0x7cf5c4, metalness: 0.85, roughness: 0.14, clearcoat: 1 }),
];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(satGeos[i % satGeos.length], satMats[i % satMats.length]);
  m.castShadow = true;
  scene.add(m);
  satellites.push({
    mesh: m,
    radius: 2.9 + (i % 3) * 0.32,
    phase: (i / 6) * TAU,
    cycles: i % 2 === 0 ? 1 : -1,
    yBase: 1.4 + (i % 3) * 0.62,
    yAmp: 0.16 + (i % 2) * 0.12,
    spin: i % 2 === 0 ? 2 : -2,
  });
}

// Poeira no ar
const dustCount = 600;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  const r = 2.5 + ((i * 73) % 100) / 100 * 6.5; // determinístico (sem Math.random)
  const a = (i * 2.399963) % TAU;
  dustPos[i * 3] = Math.cos(a) * r;
  dustPos[i * 3 + 1] = 0.15 + (((i * 37) % 100) / 100) * 6;
  dustPos[i * 3 + 2] = Math.sin(a) * r;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({
  color: 0x9fbaff,
  size: 0.035,
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const dust = new THREE.Points(dustGeo, dustMat);
scene.add(dust);

// ─── Timeline ────────────────────────────────────────────────────────────────
/** Posiciona todos os objetos e a câmera para o instante `t` (em segundos). */
export function update(t) {
  const u = t / CONFIG.duration; // 0 → 1 ao longo do vídeo
  const a = u * TAU;

  // Herói
  knot.rotation.set(a * 1, a * 2, Math.sin(a) * 0.25);
  hero.position.y = 2.05 + Math.sin(a * 2) * 0.18;

  // Anel
  ring.rotation.y = a;
  ring.rotation.z = Math.sin(a) * 0.35;

  // Satélites em órbita
  for (const s of satellites) {
    const ang = a * s.cycles + s.phase;
    s.mesh.position.set(
      Math.cos(ang) * s.radius,
      s.yBase + Math.sin(a * 2 + s.phase) * s.yAmp,
      Math.sin(ang) * s.radius,
    );
    s.mesh.rotation.set(a * s.spin, a * s.spin * 0.7, s.phase);
  }

  // Icosaedro e esfera
  cyan.position.set(
    Math.cos(a + 0.6) * 3.6,
    2.3 + Math.sin(a * 2 + 0.6) * 0.55,
    Math.sin(a + 0.6) * 3.1,
  );
  cyan.rotation.set(a, a * 2, 0);

  gold.position.set(
    Math.cos(-a + 3.3) * 3.3,
    1.5 + Math.sin(a * 2 + 3.3) * 0.45,
    Math.sin(-a + 3.3) * 3.0,
  );

  // Poeira
  dust.rotation.y = -a * 0.5;
  dust.position.y = Math.sin(a) * 0.15;

  // Câmera (movimento suave, também em loop)
  camera.position.set(
    Math.sin(a) * 1.5,
    2.75 + Math.sin(a * 2 + 0.8) * 0.28,
    8.6 - Math.cos(a) * 0.55,
  );
  camera.lookAt(0, 1.85, 0);
}

// ─── Preview em tempo real / API de exportação ───────────────────────────────
if (EXPORT) {
  window.__anim = {
    config: CONFIG,
    ready: true,
    /** Renderiza e devolve o frame atual como PNG (data URL). */
    captureAt(seconds) {
      update(seconds);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    /** Info de debug do WebGL (qual GPU/driver está a ser usado). */
    gpuInfo() {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    },
  };
} else {
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  let start = null;
  renderer.setAnimationLoop(() => {
    if (start === null) start = performance.now();
    const t = ((performance.now() - start) / 1000) % CONFIG.duration;
    update(t);
    renderer.render(scene, camera);
  });
}
