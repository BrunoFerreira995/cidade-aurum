# CIDADE AURUM — bíblia do filme

> **Sinopse:** uma avenida durante dez minutos. O sol põe-se, os néons acendem-se, as pessoas atravessam, o cinema AURUM enche-se, começa a chover, e depois o céu abre e o dia nasce. Ninguém é protagonista: a cidade é.

| | |
|---|---|
| Título | **CIDADE AURUM** |
| Formato | 1080×1920 (9:16) · 30 fps · **18 000 frames · 600,000 s (10 min)** |
| Estrutura | **5 capítulos × 120 s** · **200 planos de 3,000 s** (90 frames cada) · 199 cortes secos |
| Codec | H.264 High yuv420p BT.709 · CRF 17 · preset fast · `+faststart` · **4,37 Mbps · 312,5 MB** |
| Áudio | nenhum |
| Ficheiro | `out/cidade.mp4` (327 727 221 bytes) · `out/cidade-sheet.jpg` (60 frames, 1 a cada 10 s) · `out/stills/` (8 stills) · `out/previa-45s.mp4` |
| Render | Chrome headless + WebGL/ANGLE Metal (Apple M4) — captura em pipe direto para o ffmpeg (sem PNGs em disco), ≈ 0,05 s/frame |
| Estilo | derivado de `~/Downloads/Tres-Videos-3s/estilo.md` (Ouro-XAUUSD · Saturno · Visão-Computacional) |
| Código | `src/metahuman.js` (pessoa procedural articulada) · `src/city.js` (cena, 70 pessoas, 12 carros, chuva, semáforo, câmara) · `src/main.js` (renderer, bloom, timeline) · `src/lib.js` · `showcase.html` (estúdio de personagens) |

---

## 1. Estrutura — 5 capítulos, 200 planos de 3,000 s

| # | Capítulo | Tempo | Planos | Céu / atmosfera | O que acontece |
|---|---|---|---|---|---|
| 1 | **Anoitecer** | 00:00–02:00 | 1–40 | Pôr-do-sol laranja-rosa → azul-noite com estrelas | A avenida acende-se: janelas, néons, candeeiros; carros com faróis; primeiro trânsito e travessias |
| 2 | **A Avenida** | 02:00–04:00 | 41–80 | Noite fechada, céu azul-marinho estrelado, lua | Noite plena: néons a 100 %, candeeiros, tráfego intenso, gente nos dois passeios |
| 3 | **O Cinema** | 04:00–06:00 | 81–120 | Noite | A marquise **AURUM** (CINEMA · ESTREIA 20H) domina o lado direito: fila à porta, músico de rua e ouvintes, luz quente no passeio |
| 4 | **A Chuva** | 06:00–08:00 | 121–160 | Céu cinza-azul, névoa mais fechada, 1400 gotas | Chuva forte: guarda-chuvas abrem-se, reflexos coloridos no asfalto, janelas e néons mais intensos |
| 5 | **O Amanhecer** | 08:00–10:00 | 161–200 | A chuva pára; rosa-violeta → ouro e salmão | A cidade sai da noite: luz quente rasante, néons a esmorecer, menos chuva, o dia começa (loop → pôr-do-sol) |

**Diretor de câmara (200 planos, corte seco a cada 3,000 s).** Seis enquadramentos fixos:

| ID | Enquadramento | Posição (x,y,z) | Olha para | FOV | Função |
|---|---|---|---|---|---|
| 0 | **Avenida** | (0; 2,9; 14,2) | (0; 2,3; −42) | 40° | Eixo central da rua: perspectiva de um ponto, carros a aproximar-se, candeeiros e néons em fuga |
| 1 | **Travessia** | (3,95; 1,32; 11,7) | (−3,7; 0,85; 5,2) | 40° | Passadeira em primeiro plano; quem atravessa passa a poucos metros, carros parados no vermelho |
| 2 | **Multidão** | (−3,65; 1,12; 0,4) | (3,0; 1,2; −15) | 46° | Altura do peito, do outro lado da estrada: passeio cheio, montras e néons |
| 3 | **Cinema** | (−1,9; 1,25; −3,4) | (8,3; 5,2; −18,8) | 44° | Contra-plongée para a marquise AURUM e para a fila |
| 4 | **Reflexo** | (0,35; 0,38; 9,6) | (0; 1,35; −13) | 46° | Rasante ao asfalto: gotas, poças de luz, faróis e reflexos dos néons |
| 5 | **Táxi** | (4,95; 1,62; 12,3) | (−1,7; 2,0; −19) | 44° | Do passeio direito, diagonal sobre a avenida com os táxis em primeiro plano |

**Alinhamento com o semáforo (ciclo de 15 s).** Cada grupo de 5 planos = 15 s:
- **slots 0–2** (0–9 s do ciclo): carros com verde → planos de *avenida, táxi, reflexo, cinema, multidão*;
- **slots 3–4** (9–15 s do ciclo): peões com verde (8,8–15 s) → **travessia** (e *multidão* ou *cinema* no slot 4).

Por isso, em **todos** os planos de travessia há sempre pessoas a atravessar a passadeira e carros parados nas linhas de stop. Os enquadramentos alternam entre repetições (`g` par/ímpar troca a ordem dos planos e aplica pequenas variações de câmara de ±0,4 unidade).

---

## 2. Elenco — 70 “meta-humanos” procedurais (`src/metahuman.js`)

Não há Unreal Engine instalado nesta máquina, e os assets humanos da Epic (MetaHuman, UE Mannequin) não podem ser exportados para fora do Unreal (EULA). O caminho seguido foi **recriar um meta-humano procedural em three.js**: cada pessoa é um personagem articulado, gerado por `createMetaHuman(seed)` com ≈ 4–6 mil triângulos, sempre diferente:

- **Cabeça esculpida:** crânio por revolução (perfil queixo → coroa, esticado em profundidade), nariz em cone inclinado + ponta, orelhas, olhos com globo, **íris colorida, pupila, brilho e pálpebras**, sobrancelhas, lábios superiores/inferiores.
- **Cabelo em 5 estilos** (`crop`, `short`, `curl` com 30 caracóis, `bun`, `long` com madeixas) e 11 cores; barba não incluída.
- **Vestuário:** casaco por revolução (bainha 0,50–0,82 m, cintura marcada, gola toroidal, lapelas, abertura frontal, 4 botões, camisa em V), cachecol (toro + ponta) em 38 % dos casos, calças, joelheira, sapatos com sola, mangas com punho, mãos e polegar.
- **Articulações:** anca, joelho, tornozelo, coluna/tronco, ombro, cotovelo, pescoço/cabeça.
- **Paletas:** 16 casacos, 8 calças, 8 peles, 11 cabelos, 6 íris, 6 sapatos, 8 camisas, 7 cachecóis, 8 guarda-chuvas — todas dentro da tríade navy + ciano + ouro + faísca quente do `estilo.md`.
- **Poses procedurais:** `walk(fase)` (coxas ±0,50 rad, joelho com flexão `0,12 + 0,95·max(0, cos(φ+0,30))`, tornozelo compensado, braços em oposição, tronco com rotação/balanço, bob 0,022 m), `idle(t, φ)` (respiração, transferência de peso, cabeça a rodar ±0,42 rad), `strum(t)` (músico) e **postura de guarda-chuva** (ombro −0,62 rad, cotovelo −1,42 rad) sempre que `umb.visible`.
- **Guarda-chuva:** haste 1,02 m, 8 varetas e copa cónica de 0,58 m de raio, **na mão direita** (filho do osso da mão), 8 cores.

| Tipo | Nº | Comportamento | Números |
|---|---|---|---|
| **Transeuntes** | 40 | Andam para cima/baixo nos dois passeios (x = ±4,25–6,85), wrap de z ∈ [−116, 22] | velocidade **1,05–1,60 u/s**; fase do passo = 5,2·distância; **72 %** com guarda-chuva (abre quando chuva > 0,32) |
| **Atravessam** | 10 | Ciclo de 30 s: 0–11,2 s vêm pelo passeio; 11,2–23,8 s esperam no lancil; **23,8–30 s atravessam** a passadeira (11 u em 6,2 s = **1,77 u/s**) durante o verde dos peões | faixa z ∈ [5,45; 6,4]; 5 partem de cada lado; fase p₀ própria |
| **Fila do cinema** | 7 | Parados no passeio direito (x 5,25–5,65; z −16,4…−21,7), virados para a marquise | idle com balanço e cabeça a rodar |
| **Ouvintes do músico** | 5 | Em semicírculo à volta do músico (x 5,2–6,6; z −2,6…0,6) | — |
| **Paragem** | 3 | Passeio esquerdo (x −6,2…−6,7; z −9,6…−11,2) | — |
| **Músico** | 1 | Em (5,75; −1,5) com viola; `strum` a 5,2 rad/s, tronco e cabeça a marcar o tempo | — |

Cada pessoa tem sombra-fantasma própria e escala final 1,66–1,80 m (≈ altura real; 1 unidade ≈ 1 m).

**Estúdio de personagens:** `showcase.html` (`?mode=lineup|walk|face|rain|crowd&seed=N`) mostra os meta-humanos em poses fixas — usa-se com `node scripts/shot.mjs "showcase.html?mode=face&seed=8" out/meta/face.png` para inspecionar caras, marcha e chuva.

## 3. Cidade

- **Avenida:** estrada de 8 u de largura × 170 de comprimento, 2 faixas (x = −2,05 no sentido da câmara; x = +2,05 no sentido oposto), tracejado central âmbar, linha de stop, **passadeira** em z ∈ [5,0; 7,8], lancis e passeios elevados 0,14 u.
- **Edifícios:** 14 à direita + 13 à esquerda (alturas 14–32 u), fachadas procedurais 512×1024: 8–11 andares de janelas (44 % acesas: 88 % quentes `#FFCF85…#FFB45A`, 12 % frias `#9FE6F5`), rés-do-chão com montra iluminada, porta e tabuleta de néon. 12 lojas: *Café Aurora, Livraria Luar, Hotel Íris, Bar Noite, Flores da Praça, Táxi 24H, Padaria Central, Galeria Norte, Bistrô Luz, Farmácia, Music Hall, Cinema AURUM*.
- **Marquise do cinema AURUM:** em (8,32; 6,6; −20), 9,8×2,3 u: “AURUM” em Didot com letras douradas, 30 lâmpadas em cada bordo, “CINEMA” e “ESTREIA 20H” em ciano, halo aditivo e poça de luz quente no passeio (5,6×12 u).
- **10 letreiros verticais de néon** (BAR, HOTEL, TÁXI, CAFÉ, CINE à direita; LIVROS, FLORES, MÚSICA, VINHO, 24H à esquerda), cada um com halo aditivo e **reflexo no asfalto** cuja opacidade cresce com a chuva (0,05 + 0,42·wet·néon).
- **18 candeeiros** (9 por lado): poste + braço + lâmpada emissiva + halo quente 3,4 u + poça de luz 7,4 u no chão.
- **Semáforo** de 3 lâmpadas em (4,62; 3,55; 9,75) com halo que muda de cor.
- **12 carros** (6 por sentido; cores sortidas; 2 táxis com letreiro): corpo 1,72×0,5×3,9, cabina em vidro escuro, 4 rodas, faróis brancos + halo 3,6 u, mata-fogos vermelhos + halo 2,4 u, feixe de luz no asfalto, sombra. Trajetórias **pré-simuladas** a 20 Hz durante 600 s com física de paragem no vermelho (vmax 8,2–10,0 u/s; aceleração 3,2; travagem 7,5 u/s²; distância de paragem antecipada).
- **Céu:** shader com gradiente de 3 cores + brilho de horizonte + estrelas procedurais; lua em (−44; 86; −182) com halo; skyline distante baixo (silhuetas azul-escuro com pontos de janelas) para não tapar o pôr-do-sol.
- **Chuva:** 1400 gotas (Points aditivos, textura de risco vertical), caixa x ∈ [−17, 17], y ∈ [0, 22], z ∈ [−36, 18], queda 13–17 u/s com deriva −0,6 u/s; opacidade = 0,55 × chuva.
- **Névoa:** `Fog` cuja cor acompanha o céu (far 122 → 96 durante a chuva).

---

## 4. Arco de luz (keyframes interpolados com smoothstep)

| t (s) | Céu topo / meio / horizonte | Névoa | Key light | Néon | Janelas | Chuva | Molhado | Candeeiros |
|---|---|---|---|---|---|---|---|---|
| 0 | `#1A1E4C` / `#6A3F72` / `#FF9C58` | `#3B2A4C` | `#FFB070` 1,30 | 0,72 | 0,75 | 0 | 0,05 | 0,55 |
| 45 | `#101A44` / `#3B2C64` / `#E06E50` | `#242346` | `#FF9A6A` 0,80 | 0,93 | 0,95 | 0 | 0,14 | 0,85 |
| 85 | `#050A20` / `#0A1334` / `#18265A` | `#0B1228` | `#9FB6FF` 0,60 | 1,00 | 1,00 | 0 | 0,38 | 1,00 |
| 350 | (noite, igual) | `#0B1228` | `#9FB6FF` 0,60 | 1,00 | 1,00 | 0 | 0,40 | 1,00 |
| 384–454 | `#040811` / `#091120` / `#14203A` | `#0D1626` | `#8FA6D8` 0,50 | 1,05 | 1,05 | **1** | **1,00** | 1,10 |
| 486 | `#0A1230` / `#2A2A5C` / `#B2546C` | `#2A2444` | `#FFA070` 0,85 | 0,82 | 0,85 | 0,10 | 0,80 | 0,80 |
| 530–600 | `#182A5C` / `#7A4A6A` / `#FFB262` | `#4A3550` | `#FFC070` 1,25 | 0,55 | 0,60 | 0 | 0,50 | 0,50 |

**Bloom por capítulo** (força, raio, threshold): Anoitecer 0,42 / 0,55 / 0,82 · A Avenida 0,50 / 0,58 / 0,78 · O Cinema 0,48 / 0,58 / 0,78 · A Chuva 0,56 / 0,62 / 0,74 · O Amanhecer 0,38 / 0,55 / 0,84. Bloom calculado a meia resolução (540×960) + `OutputPass` (ACES Filmic, exposure 1,05).

**Cintilação dos néons:** `fl = 0,82 + 0,18·sin(6,3t+φ)·sin(2,1t+1,7φ) + 0,06·sin(17t+3,1φ)` — determinística, sem ruído.

---

## 5. Estilo herdado do `estilo.md`

| Padrão | Como aparece em CIDADE AURUM |
|---|---|
| P1–P4 formato, fps, sem áudio | 1080×1920, 30 fps, 600 s, sem faixa de áudio |
| P3/P16 **planos de 3,000 s** | 200 planos exatos de 90 frames; dentro de cada plano o mundo é contínuo, os cortes são seco e só nas fronteiras 3 s |
| P5/P6/P7 **low-key de alto contraste** | noite azul-marinho `#050A20`, janelas e néons emissivos, bloom seletivo; pôr-do-sol e amanhecer em ouro/salmão; nunca há branco estourado |
| P8 **vinheta** | gradiente escuro nos cantos do céu + poças de luz radiais dos candeeiros; molduras escuras dos edifícios |
| P9/P10 **herói central** | em cada plano há um ponto focal no centro/terço central (carro com faróis, marquise, pessoa a atravessar, candeeiro) 2–4× mais brilhante que a média |
| P11/P12 **tríade cromática** | base navy + ciano/teal (`#37D5E9`, `#5CF2B8`, `#32D6B4` velas) + ouro/creme/âmbar (`#FFC35A`, `#FFB347`, `#EAC664`) + faísca rosa/magenta (`#FF5F9E`, `#D86A8A`, `#C8323C`) |
| P14/P17 **respiração e palco estável** | câmara fixa por plano com deriva suave (`sin` de 0,3–0,55 rad/s, ±0,05 u) — nada de pans bruscos; a vida vem das pessoas, carros, chuva e luz |
| P15/P19 **movimento contínuo** | dias inteiros sem um frame parado: 70 pessoas, 12 carros, 1400 gotas, néons, semáforo, candeeiros |
| P20 **texto mínimo** | apenas tabuletas de loja, letreiros verticais e a marquise “AURUM · CINEMA · ESTREIA 20H” |

**Números de referência:** 5 capítulos × 120 s · 200 planos × 3,000 s · 6 enquadramentos · 199 cortes · 70 pessoas · 12 carros · 1400 gotas · 10 letreiros · 18 candeeiros · 27 edifícios · 12 lojas · ciclo de semáforo 15 s (verde 7,6 s · âmbar 1,0 s · vermelho 6,4 s) · travessia 6,2 s.

---

## 6. Ficheiros

```
three-city/
├── index.html              preview (canvas 9:16)
├── src/
│   ├── main.js             renderer + bloom + timeline (600 s) + API de exportação
│   ├── metahuman.js        pessoa procedural articulada (cabeça, cabelo, guarda-roupa, poses walk/idle/strum)
│   ├── city.js             cidade inteira: estado de luz, texturas, edifícios, néons, carros, pessoas, chuva, câmara
│   └── lib.js              rng determinístico, canvasTex, glowTexture, valueNoise, ramp, clamp, smooth
├── showcase.html / src/showcase.js   estúdio de personagens (lineup | walk | face | rain | crowd)
├── public/models/          Xbot, Soldier, Michelle (.glb, exemplos do three.js) — alternativa riggada não usada por omissão
├── scripts/
│   ├── render.mjs          exportador: Vite → Chrome headless → PNG → pipe ffmpeg (ou frames em disco)
│   ├── stills.mjs          stills 1080×1920 em instantes-chave → out/stills/
│   ├── shot.mjs            still de qualquer página (ex.: showcase.html) → out/meta/
│   └── sheet.mjs           folha de contacto a partir do MP4
├── out/
│   ├── cidade.mp4          o filme (10 min)
│   ├── cidade-sheet.jpg    folha de contacto (60 frames, 1 a cada 10 s)
│   ├── stills/             stills por capítulo (1080×1920)
│   └── render.log          log do render (progresso, tempos)
├── filme.md                este documento
└── README.md               comandos
```

## 7. Comandos

```bash
cd ~/three-city

pnpm dev            # preview em tempo real (loop de 10 min)
pnpm export         # → out/cidade.mp4  (1080×1920, 30 fps, 600 s, H.264 CRF 17, preset fast, pipe)
pnpm export:test    # clipe de 12 s → out/teste.mp4
pnpm preview-sheet  # → out/cidade-sheet.jpg
node scripts/stills.mjs            # stills dos 12 instantes-chave
node scripts/stills.mjs 250 420    # stills em instantes específicos
node scripts/render.mjs --pipe --duration 60 --out out/trecho.mp4   # excerto de 60 s
node scripts/render.mjs --pipe --codec prores --out out/master.mov  # master
```

**Notas de render:** em pipe (`--pipe`) os PNGs vão para o `stdin` do ffmpeg (`-f image2pipe`), sem ficheiros temporários — 18 000 frames a 1080×1920 ocupariam dezenas de GB. Ritmo medido neste Mac (Apple M4): ≈ **0,05 s/frame** de captura (≈ 20 fps), codificação x264 `fast` CRF 17 a acompanhar em tempo real.

## 8. Limitações e ideias

- As pessoas são figuras estilizadas low-poly (sem rostos, sem articulação de joelhos); a leitura é de “multidão” e não de retrato.
- O trânsito é uma simulação pré-calculada determinística (sem colisões entre carros; apenas paragem no vermelho).
- A chuva é um sistema de pontos aditivos (não há salpicos nem ondas).
- Reflexos no asfalto são streaks aditivos posicionados sob cada néon, não reflexão real.
- Ideias: segundo passeio com esplanada de café, elétrico ao fundo, variação do número de pessoas por capítulo, diálogo visual entre dois personagens recorrentes, banda sonora.
