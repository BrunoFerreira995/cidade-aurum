# AURUM — bíblia do filme

> **Logline:** três formas de olhar para o valor — a moeda, o cosmos, a máquina — e um nome que as resume. Um filme vertical de 12 segundos em quatro planos de 3,000 s, feito em three.js e exportado em MP4 com ffmpeg.

| | |
|---|---|
| Título | **AURUM** |
| Formato | 1080×1920 (9:16) · 30 fps · 360 frames · **12,000 s** |
| Estrutura | **4 planos × 3,000 s** (90 frames cada) · 3 cortes secos |
| Codec | H.264 yuv420p BT.709, CRF 16, `+faststart` · 9,31 Mbps · 13,96 MB |
| Áudio | nenhum (como as referências) |
| Render | Chrome headless + WebGL/ANGLE Metal (GPU Apple M4) · export 360 frames em ~22 s + 7 s ffmpeg |
| Ficheiro | `out/filme.mp4` · folha de contacto `out/filme-sheet.jpg` · stills `out/stills/` |
| Referência de estilo | `~/Downloads/Tres-Videos-3s/estilo.md` (análise de Ouro-XAUUSD, Saturno e Visão-Computacional) |

---

## 1. Estrutura — storyboard

| # | Plano | Timecode | Frames | Dur. | O que se vê | Movimento (ciclos por plano) | Câmara | Loop? |
|---|---|---|---|---|---|---|---|---|
| 1 | **A Moeda** | 00,000–03,000 | 0–89 | 3,000 s | Moeda de ouro “AURUM · MMXXVI” com monograma A, entre velas teal/rosa e linhas de tendência douradas, grelha teal e poeira dourada; halos quente/ciano/rosa | moeda **2 voltas (240°/s)**; velas e brilhos **2 ciclos**; poeira 1 ciclo | fixa | ✔ exato |
| 2 | **O Gigante** | 03,000–06,000 | 90–179 | 3,000 s | Saturno com bandas creme/bege e polo teal, anéis inclinados (C, B, Cassini, A, Encke), lua creme em órbita elíptica, nebulosa azul/magenta e estrelas | lua: elipse **319×167 px, 1 volta, 120°/s, anti-horário**; respiração de zoom **±9,8 % (T=3 s)**; deriva ±22/±14 px | travada (respira) | ✔ exato |
| 3 | **O Olho** | 06,000–09,000 | 180–269 | 3,000 s | HUD/íris ciano: anéis de vidro, arcos ciano, acentos laranja, íris de fibras, octógono central; circuitos simétricos ao fundo; laser vermelho com dois nós brilhantes | HUD: x **±28,6 px (T=1,5 s)**, y **±51,3 px (T=3 s)**, escala **±6,1 % (T=3 s)** → “8” de Lissajous; laser y = 945,1 + 426,1·cos(2πu+0,675) px; pulso ciano **2 ciclos ±30 %**; anéis **não rodam** | 2D (ortográfica) | ✔ exato |
| 4 | **AURUM** | 09,000–12,000 | 270–359 | 3,000 s | A moeda regressa ao centro com anéis finos dourado/ciano e poeira em órbita; o título “AURUM” (Didot) surge em ouro, linha dourada e subtítulo ciano “VALOR · COSMOS · VISÃO” | moeda **1 volta (120°/s)**; anéis 1 ciclo; poeira 0,5 ciclo; respiração **±2,2 %**; título faz fade-in (u 0,10→0,42 s) | 2D (ortográfica) | ✔ exato |

**Arco narrativo:** *valor concreto* (a moeda) → *valor à escala do cosmos* (o gigante) → *valor medido pela máquina* (o olho) → *o nome* (AURUM). Cada plano é autónomo e faz loop; o filme também (frame 359 → frame 0).

---

## 2. Bíblia de estilo — o que foi copiado das referências

Cada padrão (P1–P20) do `estilo.md` foi traduzido em parâmetros concretos:

| Padrão (estilo.md) | Alvo medido nas referências | Implementação em AURUM |
|---|---|---|
| P1 Formato 9:16 1080×1920 | 100 % | `CONFIG.width=1080, height=1920` |
| P2 30 fps · 90 frames · 3,000 s | 100 % | cada plano = `u = t_local / 3`; 360 frames = 12,000 s |
| P3 Plano único sem cortes | 1 plano / 0 cortes por clipe | 4 planos de 3,000 s; cortes secos só nas fronteiras 3/6/9 s |
| P4 Sem áudio | 100 % | sem faixa de áudio |
| P5 Fundo escuro azul-marinho/quase preto | tons `#0E1313` `#0A0F1C` `#04101E` (46–55 %) | P1 `#090E10` + grelha teal · P2 nebulosa `#05070F→#070B1A` · P3 `#07182A→#030B16` · P4 `#05070F→#03060D` |
| P6 Low-key de alto contraste | luma 0,19 · p50 0,10 · p95/p50 5,4–8,5× | ACES Filmic exposure 1,05; fundos escuros + herói emissivo/metal; bloom seletivo por plano (0,13–0,42) |
| P7 Sombras dominam, zero clipping | sombras 68–78 % · clipping 0,00 % | sem luzes “brancas” a 100 %; realces limitados por tone mapping e bloom com threshold 0,78–0,90 |
| P8 Vinheta forte | cantos/centro 0,22–0,38 | vinheta pintada nos fundos (P2, P3, P4) + queda radial de luz no P1 |
| P9 Herói único ancorado em (540, 960) | ≈ (540, 960) px | moeda em (0,0) world → (540, 960) px · planeta em (0,0) → (540, 960) px · HUD centrado em (540, 960) ± respiração · moeda do título em (540, 830) px |
| P10 Herói 2–4× mais brilhante | centro 0,36–0,50 vs. 0,06–0,16 | heróis em metal PBR com key light + environment; fundos a 10–25 % dessa luminância |
| P11 Tríade navy + ciano/teal + ouro/creme + faísca | `#37D5E9` `#31D6B4` `#EAC664` `#E6DDC5` `#FF3D8B` | constantes em `src/lib.js` e nos planos: velas `0x31D6B4`/`0xFF3F78`, ouro `#EAC664/#C06D37`, ciano `#37D5E9`, creme `#E6DDC5`, acentos `#FF9A3E`, laser `#FF4834` |
| P12 Contraste complementar quente↔frio | quente 32 % vs. frio 10 % (Ouro) · frio 27 % vs. quente 10 % (Saturno) · frio 60 % vs. quente 2 % (Visão) | P1 quente (ouro) + teal/rosa · P2 frio (nebulosa azul/magenta) + creme · P3 ciano dominante + laranja/laser · P4 ouro + ciano |
| P13 Saturação alta | 49–81 % | cores saturadas em fundo escuro; bloom para glow |
| P14 Respiração com T = duração | Saturno ±9,8 % T=3,03 s · HUD ±6,1 % T=3,00 s | P2: `z = Z0/(1+0,098·sin(2π(u−0,02)))` + deriva x/y · P3: escala `1+0,0615·sin(2πu)`, x `28,6·sin(4πu)`, y `51,3·cos(2πu)` (R²=1,000 como na referência) · P4: ±2,2 % |
| P15 Movimento contínuo | MAD 0,016–0,048 | todos os planos têm animação em todos os frames (velas, partículas, anéis, brilhos, laser, fade) |
| P16 Loop temporal | Saturno exato (3,000 s) · Visão 2,958 s | todos os ciclos são múltiplos inteiros de 2π em `u` → **cada plano e o filme fecham exatamente**; laser com T = 3,000 s (a referência tinha 2,958 s) |
| P17 Câmara travada / palco estável | sem pans rápidos | P1 e P4 fixas; P2 só respira; P3 só respira em 2D |
| P18 Key forte + ambiente escuro + acentos emissivos | key 2,6–3,5 · rácio esq/dir 1,84 | P1 key quente 3,8 + rim ciano/rosa · P2 key 2,35 vinda da esquerda (−8,2; 1,9; 3,6) + ambiente azul 0,2 + rim azul · P3/P4 emissivos + bloom |
| P19 Suavidade a 30 fps | fluxo 2,6–10,4 px/frame | 30 fps constantes; movimento mais rápido no P1 (moeda 240°/s), mais lento no P2 (lua 120°/s, zoom lento) |
| P20 Texto mínimo | só texto gravado na moeda | apenas “AURUM · MMXXVI” na moeda e o título final “AURUM / VALOR · COSMOS · VISÃO” |

### Números que o filme reproduz das medições

- **Moeda (P1):** diâmetro ≈ 774 px (72 % da largura; referência 838 px/78 %), 2 voltas/3 s = **240°/s** (referência 140,3°/s; arredondado para 2 voltas para fechar loop, como sugerido em `estilo.md §6`), centro fixo.
- **Lua (P2):** órbita elíptica **A = 318,7 px, B = 166,7 px**, centro (514,6; 1547,2) px, **T = 3,000 s**, **120,0°/s**, sentido **anti-horário**, começa em cima-à-direita (θ₀ = −0,39 rad) — exatamente o ajuste feito às referências (erro 0,16 px).
- **Câmara (P2):** raio do planeta 368 px, respiração **±9,8 %** T = 3,0 s; deriva do centro ±21,9 px (x) e ±13,7 px (y).
- **HUD (P3):** x ±28,6 px T = 1,5 s; y ±51,3 px T = 3,0 s; raio ±6,1 % T = 3,0 s; laser: y(t) = 945,1 + 426,1·cos(2πu + 0,675) px → ±426 px de amplitude (852 px, 44 % da altura), vmax ≈ 905 px/s no centro; pulso ciano 2 ciclos ±30 %; anéis estáticos.
- **Título (P4):** herói em (540, ≈830) px; moeda com 1 volta/3 s = 120°/s (≈ referência 140°/s).

---

## 3. Como o filme é construído (código)

```
three-movie/
├── index.html              página do preview (canvas 9:16 ajustado à janela)
├── src/
│   ├── main.js             renderer, bloom (EffectComposer + UnrealBloomPass + OutputPass),
│   │                       CONFIG, escolha de plano por t (0–3–6–9 s), API window.__anim
│   ├── lib.js              utilitários determinísticos: rng(mulberry32), valueNoise, canvasTex,
│   │                       glowTexture, coinFaceTexture, coinEdgeTexture, makeCoin, makePoints
│   └── shots/
│       ├── ouro.js         Plano 1 — createOuro(env, aspect) → {scene, camera, bloom, update(u)}
│       ├── saturno.js      Plano 2 — texturas procedurais (planeta, anéis, nebulosa) + lua
│       ├── visao.js        Plano 3 — HUD/íris/laser em câmara ortográfica (espaço em píxeis)
│       └── titulo.js       Plano 4 — cartão-título
├── scripts/
│   ├── render.mjs          exportador: Vite → Chrome headless → PNGs → ffmpeg
│   └── sheet.mjs           folha de contacto a partir do MP4
├── out/
│   ├── filme.mp4           o filme (1080×1920, 30 fps, 12 s, H.264)
│   ├── filme-sheet.jpg     folha de contacto 6×2 (1 frame/s)
│   └── stills/             01-moeda · 02-gigante · 03-olho · 04-aurum (1080×1920)
├── filme.md                este documento
└── README.md               comandos e guia rápido
```

**Contrato de cada plano:** `createX(env, aspect)` devolve `{ name, scene, camera, bloom, update(u) }`. `update(u)` recebe `u ∈ [0,1)` (tempo local normalizado) e posiciona **tudo** em função de `u` — sem relógio, sem `Math.random`. `main.js` escolhe o plano por `Math.floor(t / 3)`, aplica o bloom desse plano e renderiza com o composer.

**Determinismo:** todo o “acaso” (estrelas, fibras da íris, velas, poeira) vem de `rng(seed)` (mulberry32). O mesmo `t` produz sempre o mesmo frame — pré-requisito para exportar frame a frame.

---

## 4. Comandos

```bash
cd ~/three-movie

pnpm dev              # preview em tempo real (janela 9:16)
pnpm export           # → out/filme.mp4 (1080×1920, 30 fps, 12 s, H.264 CRF 16)
pnpm export:fast      # teste rápido (preset fast) → out/aurum-fast.mp4
pnpm export:gif       # → out/aurum.gif (540×960, 24 fps)
pnpm preview-sheet    # → out/filme-sheet.jpg
pnpm export -- --fps 60 --out out/filme-60.mp4
pnpm export -- --codec prores --out out/aurum-master.mov   # master p/ edição
pnpm export -- --audio public/trilha.mp3                   # juntar áudio
pnpm export -- --help
```

## 5. Como estender

- **Novo plano:** cria `src/shots/meuPlano.js` com o mesmo contrato, importa-o em `src/main.js`, acrescenta-o ao array `shots` e ajusta `CONFIG.duration` (nº de planos × 3 s).
- **Outra duração de plano:** `CONFIG.shot` (por omissão 3 s) e `CONFIG.duration = shots.length × CONFIG.shot`.
- **Outra paleta:** os acentos estão como literais hex nos planos e em `lib.js`; muda `teal/pink` em `ouro.js`, `orangeAngles` em `visao.js`, etc.
- **Sem bloom num plano:** `bloom: { strength: 0, … }`.
- **Novo título/subtítulo:** `titleTexture()` / `subtitleTexture()` em `titulo.js`.
