// Estúdio de personagens: mostra os meta-humanos procedurais em poses fixas (para QA e stills).
//   /showcase.html?export=1&mode=lineup|walk|face|rain&seed=7
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMetaHuman } from './metahuman.js';

const params = new URLSearchParams(location.search);
const W = Number(params.get('width')) || 1080, H = Number(params.get('height')) || 1920;
const mode = params.get('mode') || 'lineup';
const seed0 = Number(params.get('seed')) || 7;
const TAU = Math.PI * 2;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const fit = () => { const s = Math.min(window.innerWidth / W, window.innerHeight / H); renderer.domElement.style.width = `${W * s}px`; renderer.domElement.style.height = `${H * s}px`; };
window.addEventListener('resize', fit); fit();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0f1a);
scene.fog = new THREE.Fog(0x0a0f1a, 14, 30);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(32, W / H, 0.05, 80);
scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x2a1c16, 0.75));
const key = new THREE.DirectionalLight(0xffe8cc, 2.7); key.position.set(-3.5, 4.5, 5.5); scene.add(key);
const rimC = new THREE.DirectionalLight(0x37d5e9, 1.7); rimC.position.set(4, 2.5, -3.5); scene.add(rimC);
const rimM = new THREE.DirectionalLight(0xff5f9e, 1.1); rimM.position.set(-4, 1.8, -3); scene.add(rimM);

const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.55, metalness: 0.35 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

const chars = [];
const add = (seed, x, z, ry = 0, opts = {}) => {
  const P = createMetaHuman(seed, opts);
  P.group.position.set(x, 0, z);
  P.group.rotation.y = ry;
  // sombra-fantasma
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.scale.set(1, 0.8, 1); P.group.add(blob);
  scene.add(P.group);
  chars.push(P);
  return P;
};

if (mode === 'lineup') {
  camera.position.set(0, 1.18, 11.5); camera.lookAt(0, 1.02, 0);
  add(seed0 + 0, -1.17, 0.9, 0.0, { female: false, umbrella: true });
  add(seed0 + 1, -0.39, 0.9, 0.05, { female: true });
  add(seed0 + 2, 0.39, 0.9, -0.04, { female: false });
  add(seed0 + 3, 1.17, 0.9, 0.0, { female: true, umbrella: true });
  add(seed0 + 4, -0.82, -0.75, 0.0, { female: true });
  add(seed0 + 5, 0.0, -0.75, 0.0, { female: false });
  add(seed0 + 6, 0.82, -0.75, 0.0, { female: true });
} else if (mode === 'walk') {
  camera.position.set(0, 1.25, 8.6); camera.lookAt(0, 0.98, 0);
  for (let i = 0; i < 4; i++) add(seed0 + i * 3, -1.02 + i * 0.68, 0.2, 0, { female: i % 2 === 1, umbrella: false });
} else if (mode === 'face') {
  camera.position.set(0.25, 1.56, 2.35); camera.lookAt(0, 1.6, 0.05);
  const P = add(seed0, 0, 0, 0);
  P.idle(0, 0, false);
  camera.lookAt(0, 1.62, 0.05);
} else if (mode === 'rain') {
  camera.position.set(0, 1.3, 6.6); camera.lookAt(0, 1.0, 0);
  for (let i = 0; i < 4; i++) { const P = add(seed0 + i * 5, -1.05 + i * 0.7, 0.2, 0, { female: i % 2 === 0, umbrella: true }); P.umb.visible = true; }
} else if (mode === 'crowd') {
  camera.position.set(0, 1.5, 9.5); camera.lookAt(0, 1.0, 0);
  for (let i = 0; i < 9; i++) add(seed0 + i * 11, -1.3 + (i % 3) * 0.9 + (i > 5 ? 0.45 : 0), 0.8 - Math.floor(i / 3) * 1.5, 0, { female: i % 2 === 1 });
}

function update(t) {
  for (let i = 0; i < chars.length; i++) {
    const P = chars[i];
    if (mode === 'walk') P.walk(t * TAU + (i * TAU) / 4, 1);
    else if (mode === 'lineup' || mode === 'crowd') P.idle(t, i * 1.3, true);
    else if (mode === 'rain') { P.walk(t * TAU + i * 1.7, 1); P.umb.visible = true; P.walk(t * TAU + i * 1.7, 1); }
    else if (mode === 'face') P.idle(t, 0, false);
  }
}

function draw(t) { update(t); renderer.render(scene, camera); }
draw(0);
if (params.has('export')) {
  window.__anim = { config: { duration: 1, fps: 30 }, ready: true, captureAt(t) { draw(t); return renderer.domElement.toDataURL('image/png'); }, gpuInfo() { return 'showcase'; } };
} else {
  let s = null;
  renderer.setAnimationLoop(() => { if (s === null) s = performance.now(); draw(((performance.now() - s) / 1000) % 4); });
}
// ?t= congela um instante na pré-visualização
if (params.has('t')) { draw(Number(params.get('t'))); renderer.setAnimationLoop(null); }
