import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createOuro } from './shots/ouro.js';
import { createSaturno } from './shots/saturno.js';
import { createVisao } from './shots/visao.js';
import { createTitulo } from './shots/titulo.js';

/*
 * AURUM — filme vertical em 4 planos de 3,000 s (1080×1920, 30 fps, 360 frames, 12,000 s).
 * Cada plano é uma função pura de `u ∈ [0,1)` (tempo local normalizado): nada de relógio
 * nem aleatoriedade → exportação determinística frame a frame. Todos os ciclos fecham em
 * u = 1 (múltiplos inteiros de 2π) → cada plano, e o filme, fazem loop perfeito.
 *
 *   Plano 1  0–3 s   A Moeda    (moeda de ouro, rotação 240°/s, gráfico de velas)
 *   Plano 2  3–6 s   O Gigante  (Saturno, lua em órbita 3,000 s, câmara a respirar ±9,8 %)
 *   Plano 3  6–9 s   O Olho     (HUD/íris ciano, laser varrendo, respiração ±6,1 %)
 *   Plano 4  9–12 s  AURUM      (cartão-título: moeda + anéis + título)
 */

const params = new URLSearchParams(location.search);
const EXPORT = params.has('export');

/** Configuração do filme. A CLI (`--width --height --fps --duration`) pode sobrescrever. */
export const CONFIG = {
  width: Number(params.get('width')) || 1080,
  height: Number(params.get('height')) || 1920,
  fps: Number(params.get('fps')) || 30,
  duration: Number(params.get('duration')) || 12, // 4 planos × 3,0 s
  shot: 3, // duração de cada plano (s) — padrão do estilo
};

if (EXPORT) document.body.classList.add('export');

// ─── Renderer ────────────────────────────────────────────────────────────────
const W = CONFIG.width, H = CONFIG.height;
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true, // necessário para capturar o canvas
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

if (!EXPORT) {
  const fit = () => {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    renderer.domElement.style.width = `${Math.floor(W * s)}px`;
    renderer.domElement.style.height = `${Math.floor(H * s)}px`;
  };
  window.addEventListener('resize', fit);
  fit();
}

// ─── Ambiente PBR partilhado (reflexos metálicos) ────────────────────────────
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ─── Planos ──────────────────────────────────────────────────────────────────
const aspect = W / H;
const shots = [
  createOuro(envTex, aspect),
  createSaturno(envTex, aspect),
  createVisao(envTex, aspect),
  createTitulo(envTex, aspect),
];

// ─── Pós-processamento: bloom + tone mapping (OutputPass) ────────────────────
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(shots[0].scene, shots[0].camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.55, 0.8);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let currentShot = -1;

/** Renderiza o filme no instante `t` (segundos, 0 … CONFIG.duration). */
function renderAt(t) {
  const idx = Math.min(shots.length - 1, Math.max(0, Math.floor(t / CONFIG.shot)));
  const local = t - idx * CONFIG.shot;
  const u = ((local % CONFIG.shot) + CONFIG.shot) % CONFIG.shot / CONFIG.shot; // 0 → 1

  const shot = shots[idx];
  if (idx !== currentShot) {
    renderPass.scene = shot.scene;
    renderPass.camera = shot.camera;
    currentShot = idx;
  }
  bloom.strength = shot.bloom.strength;
  bloom.radius = shot.bloom.radius;
  bloom.threshold = shot.bloom.threshold;
  shot.update(u);
  composer.render();
}

// ─── API de exportação / preview ─────────────────────────────────────────────
if (EXPORT) {
  window.__anim = {
    config: CONFIG,
    ready: true,
    shots: shots.map((s) => s.name),
    /** Renderiza e devolve o frame no instante `seconds` como PNG (data URL). */
    captureAt(seconds) {
      renderAt(seconds);
      return renderer.domElement.toDataURL('image/png');
    },
    gpuInfo() {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    },
  };
} else {
  renderAt(0);
  let start = null;
  renderer.setAnimationLoop(() => {
    if (start === null) start = performance.now();
    const t = ((performance.now() - start) / 1000) % CONFIG.duration;
    renderAt(t);
  });
}
