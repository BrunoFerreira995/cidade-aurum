# CIDADE AURUM 🎬 — filme de 10 minutos com pessoas numa cidade (three.js)

Curta-metragem vertical **1080×1920, 30 fps, 600 s (10 min)**, com **200 planos de 3,000 s**, no estilo de `~/Downloads/Tres-Videos-3s/estilo.md`.

| Capítulo | Tempo | O que se passa |
|---|---|---|
| 1 · Anoitecer | 00:00–02:00 | pôr-do-sol → noite; acendem-se janelas, néons e candeeiros |
| 2 · A Avenida | 02:00–04:00 | noite plena: trânsito, 70 pessoas, néons a 100 % |
| 3 · O Cinema | 04:00–06:00 | marquise **AURUM**, fila à porta, músico de rua |
| 4 · A Chuva | 06:00–08:00 | chuva, guarda-chuvas, reflexos no asfalto |
| 5 · O Amanhecer | 08:00–10:00 | a chuva pára e o dia nasce em ouro e salmão |

Documento completo: [`filme.md`](filme.md).

## Uso

```bash
cd ~/three-city

pnpm dev            # preview em tempo real → http://localhost:5173
pnpm export         # → out/cidade.mp4 (1080×1920, 30 fps, 600 s, H.264 CRF 17, preset fast, pipe)
pnpm export:test    # clipe de 12 s → out/teste.mp4
pnpm preview-sheet  # → out/cidade-sheet.jpg
node scripts/stills.mjs          # stills 1080×1920 → out/stills/
node scripts/shot.mjs "showcase.html?mode=face&seed=8" out/meta/face.png   # estúdio de personagens
```

## Estrutura

```
src/metahuman.js  pessoa procedural articulada (cabeça, olhos, cabelo, casaco, poses walk/idle/strum, guarda-chuva)
src/city.js       a cidade: céu, edifícios, néons, candeeiros, carros (pré-simulação), 70 meta-humanos, chuva, câmara
src/main.js       renderer + bloom + timeline de 600 s + API window.__anim
showcase.html     estúdio de personagens (?mode=lineup|walk|face|rain|crowd&seed=N)
public/models/    Xbot/Soldier/Michelle .glb (exemplos do three.js; alternativa riggada, não usada por omissão)
src/lib.js        utilitários determinísticos (rng, noise, canvasTex, glowTexture…)
scripts/render.mjs  exportador Vite → Chrome headless → PNG → ffmpeg (modo --pipe sem disco)
scripts/stills.mjs  stills em instantes-chave
scripts/sheet.mjs   folha de contacto do MP4
out/                cidade.mp4 · cidade-sheet.jpg · stills/ · render.log
```

## Regra de ouro

`city.update(t)` recebe `t` em segundos (0…600) e posiciona **tudo** em função de `t`: as 70 pessoas (transeuntes, quem atravessa, fila, ouvintes, músico), os 12 carros (trajetórias pré-simuladas a 20 Hz), o semáforo (ciclo 15 s), os néons, a chuva, o céu e a câmara (corte a cada 3,000 s, 6 enquadramentos). Sem `Math.random` nem relógio → exportação determinística frame a frame.

Para alterar: nomes de lojas em `SHOPS`, letreiros em `VSIGNS`, enquadramentos em `SHOT_LIST`, ordem dos planos em `SHOT_TEMPLATES`, luz/atmosfera em `RAW_KEYS`, pessoas em `people` (transeuntes / cross / idle).
