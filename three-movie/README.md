# AURUM 🎬 — projeto de filme em three.js

Curta-metragem vertical **1080×1920, 30 fps, 12 s = 4 planos × 3,000 s**, construído segundo a bíblia de estilo de `~/Downloads/Tres-Videos-3s/estilo.md`.

| # | Plano | Tempo | Conteúdo |
|---|---|---|---|
| 1 | A Moeda | 0–3 s | moeda de ouro AURUM a rodar 240°/s entre velas teal/rosa e linhas douradas |
| 2 | O Gigante | 3–6 s | Saturno com anéis, lua em órbita elíptica 319×167 px em 3,000 s, zoom a respirar ±9,8 % |
| 3 | O Olho | 6–9 s | HUD/íris ciano com laser varrendo ±426 px, respiração em “8” e pulso ±30 % |
| 4 | AURUM | 9–12 s | cartão-título: moeda, anéis, poeira dourada e o título |

Tudo em **loop perfeito** (cada plano e o filme). Documento completo: [`filme.md`](filme.md).

## Uso

```bash
cd ~/three-movie

pnpm dev              # preview em tempo real → http://localhost:5173
pnpm export           # → out/filme.mp4  (1080×1920, 30 fps, 12 s, H.264 CRF 16)
pnpm export:fast      # → out/aurum-fast.mp4 (preset fast, para testes)
pnpm export:gif       # → out/aurum.gif
pnpm preview-sheet    # → out/filme-sheet.jpg (folha de contacto)
pnpm export -- --help # todas as opções (fps, codec, áudio, prores, h265, frames…)
```

O filme já renderizado está em **`out/filme.mp4`** (13,96 MB), com folha de contacto em `out/filme-sheet.jpg` e stills em `out/stills/`.

## Estrutura

```
index.html            preview
src/main.js           renderer + bloom + timeline (escolhe o plano por t)
src/lib.js            utilitários determinísticos (rng, noise, canvasTex, makeCoin…)
src/shots/ouro.js     Plano 1 — A Moeda
src/shots/saturno.js  Plano 2 — O Gigante
src/shots/visao.js    Plano 3 — O Olho
src/shots/titulo.js   Plano 4 — AURUM
scripts/render.mjs    exportador Vite → Chrome headless → PNGs → ffmpeg
scripts/sheet.mjs     folha de contacto
out/                  filme.mp4, filme-sheet.jpg, stills/
filme.md              storyboard, bíblia de estilo, números
```

## Regra de ouro

Cada plano expõe `update(u)` com `u ∈ [0, 1)` (tempo local normalizado). **Tudo** é função de `u` — sem `Date.now()`, `Math.random()` ou estado acumulado. Ciclos em múltiplos inteiros de `2π` garantem o loop.

Para acrescentar um plano: cria `src/shots/meuPlano.js` com `createX(env, aspect) → { name, scene, camera, bloom, update(u) }`, regista-o no array `shots` de `src/main.js` e ajusta `CONFIG.duration` (nº de planos × 3 s).
