import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createCity, DURATION, SHOT } from './city.js';

/*
 * CIDADE AURUM — filme de 10 minutos (600 s) numa avenida com pessoas.
 * 1080×1920 · 30 fps · 18 000 frames · 200 planos de 3,000 s (corte seco a cada 3 s)
 *   0–120 s   Anoitecer     (pôr-do-sol dourado → noite)
 *  120–240 s  A Avenida     (noite, néons, trânsito)
 *  240–360 s  O Cinema      (marquise AURUM, fila, músico de rua)
 *  360–480 s  A Chuva       (chuva, guarda-chuvas, reflexos)
 *  480–600 s  O Amanhecer   (chuva passa, nasce o sol)
 * Tudo é função pura de t (segundos) → exportação determinística frame a frame.
 */

const params = new URLSearchParams(location.search);
const EXPORT = params.has('export');

export const CONFIG = {
  width: Number(params.get('width')) || 1080,
  height: Number(params.get('height')) || 1920,
  fps: Number(params.get('fps')) || 30,
  duration: Number(params.get('duration')) || DURATION, // 600 s
  shot: SHOT, // 3 s por plano
};

if (EXPORT) document.body.classList.add('export');

const W = CONFIG.width, H = CONFIG.height;
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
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

// ambiente PBR partilhado (reflexos metálicos em carros, vidros e ouro)
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const city = createCity(envTex, W / H);

// pós-processamento: bloom a meia resolução (rápido e suave) + tone mapping
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(city.scene, city.camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(Math.round(W * 0.5), Math.round(H * 0.5)), 0.5, 0.58, 0.78);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/** Renderiza o filme no instante `t` (segundos). */
function renderAt(t) {
  const dur = CONFIG.duration;
  const tt = ((t % dur) + dur) % dur;
  const res = city.update(tt);
  bloom.strength = res.bloom[0];
  bloom.radius = res.bloom[1];
  bloom.threshold = res.bloom[2];
  composer.render();
  return res;
}

if (EXPORT) {
  window.__anim = {
    config: CONFIG,
    ready: true,
    captureAt(seconds) {
      renderAt(seconds);
      return renderer.domElement.toDataURL('image/png');
    },
    gpuInfo() {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    },
    /** Salta para um instante e devolve o nome do capítulo/plano (diagnóstico). */
    infoAt(seconds) {
      const res = renderAt(seconds);
      return { chapter: res.shotInfo.chapter, shot: res.shotInfo.index, name: res.shotInfo.name };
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
