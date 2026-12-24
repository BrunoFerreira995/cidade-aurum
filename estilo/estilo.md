# Análise de Estilo — Ouro-XAUUSD · Saturno · Visão-Computacional

> **Objetivo:** extrair os frames dos três vídeos, medir cor, iluminação, movimento, duração do plano e identificar os padrões em comum, com estimativas numéricas.
> **Método:** frames extraídos com `ffmpeg`; medições com Python + OpenCV 5.1 + NumPy (scripts `analise.py` … `analise6.py`; resultados em `analise*.json`). Todos os valores são médias sobre os 90 frames de cada vídeo, salvo indicação em contrário.

---

## 1. Sumário executivo

Os três vídeos são **peças curtas de 3,000 s, verticais (1080×1920), 30 fps, plano único sem cortes**, com **fundo escuro azul-marinho/quase preto**, **um único objeto herói ancorado no centro exato do quadro** e **paleta de contraste complementar** (base fria escura + acento ciano/teal + acento quente dourado/laranja + faísca vermelha/magenta). A iluminação é **low-key de alto contraste** (68–78 % dos pixels em sombra, 0 % de altas luzes estouradas) com **vinheta forte** (cantos 2,6–4,5× mais escuros que o centro) e sensação de **brilho/glow emissivo**. O movimento é **contínuo e cíclico**: em Saturno e Visão-Computacional tudo fecha num **loop de 3,0 s** (com uma “respiração” de câmara/zoom de 6–10 % no mesmo período); em Ouro a moeda gira a **≈140°/s (23,4 rpm, 1,17 voltas em 3 s, período ≈2,57 s)** — e por isso o clipe não fecha loop exato.

**Números-chave (médias dos 3):** duração 3,000 s · 90 frames · 1 plano · luma média 0,19 (p50 0,10 / p95 0,68) · sombras 68–78 % · clipping 0,00 % · vinheta 0,23–0,38 · hero em (≈540, ≈960) px · acento quente vs frio sempre em contraste · velocidade de movimento 2,6–10,4 px/frame.

---

## 2. Ficha técnica comparativa

| Parâmetro | Ouro-XAUUSD | Saturno | Visão-Computacional |
|---|---|---|---|
| Resolução | 1080×1920 (9:16) | 1080×1920 (9:16) | 1080×1920 (9:16) |
| FPS | 30/1 | 30/1 | 30/1 |
| Frames / duração | 90 / 3,000 s | 90 / 3,000 s | 90 / 3,000 s |
| Codec | H.264, yuv420p, BT.709 | H.264, yuv420p, BT.709 | H.264, yuv420p, BT.709 |
| Bitrate vídeo | 28,23 Mbps | 9,52 Mbps | 18,64 Mbps |
| Tamanho | 10,59 MB | 3,57 MB | 6,99 MB |
| Faixa de áudio | nenhuma | nenhuma | nenhuma |
| Nº de planos / cortes | 1 / 0 | 1 / 0 | 1 / 0 |
| Duração do plano | **3,000 s (90 frames)** | **3,000 s (90 frames)** | **3,000 s (90 frames)** |

> Nota: os três ficheiros têm `color_space=bt709`, mas `color_transfer` e `color_primaries` vêm **não especificados** (etiqueta incompleta). Os números de cor abaixo foram medidos no RGB descodificado, sem correção de gama adicional.

**Conteúdo de cada plano (1 frase):**
- **Ouro-XAUUSD** — moeda de ouro “Au 79 / XAU/USD 999.9” a rodar em torno do eixo vertical, ao centro, entre um gráfico de velas (teal = alta, rosa/vermelho = baixa) e linhas de tendência douradas, sobre fundo escuro com grelha e partículas douradas (bokeh).
- **Saturno** — Saturno com anéis (hemisfério esquerdo iluminado a creme/bege, polo norte teal, lado direito em sombra azul-escura) sobre nebulosa azul/magenta com estrelas; uma lua creme orbita o planeta descrevendo uma elipse; câmara faz “respiração” de zoom.
- **Visão-Computacional** — HUD/íris concêntrica e simétrica (anéis de vidro escuro, íris de fibras ciano, acentos laranja, centro octogonal), linhas de circuito curvas com pontos de dados ao fundo, uma linha laser vermelha que varre o quadro verticalmente e um pulso de brilho ciano.

---

## 3. Imagens extraídas

```
Tres-Videos-3s/
├── estilo.md                      ← este relatório
├── frames/
│   ├── ouro-xauusd/frame_000.png … frame_029.png        (30 PNG, 10 fps, 1080×1920)
│   ├── saturno/frame_000.png … frame_029.png
│   └── visao-computacional/frame_000.png … frame_029.png
├── imagens/
│   ├── contact-<video>.jpg        folha de contacto 6×3 (18 frames, 1 a cada 1/6 s)
│   ├── <video>-frame_1..3.jpg     frames-chave em vídeo: t=0,00 s · 1,50 s · 2,97 s
│   ├── hud-momentes.jpg           HUD em t=0; 0,5; 1,0; 1,5; 2,0; 2,5 s (recorte)
│   ├── saturno-momentes.jpg       Saturno em t=0; 0,73; 1,50; 2,23; 2,97 s (recorte)
│   ├── avg-<video>.jpg            frame médio temporal (mostra cor/luz “assente”)
│   ├── motion-<video>.jpg         mapa de calor do movimento (|Δ| médio por pixel)
│   └── palette-<video>.png        tira de paleta dominante (k-means, k=6)
├── analise.py … analise6.py       scripts de medição
└── analise*.json                  resultados numéricos completos (séries por frame)
```

---

## 4. Análise por vídeo

### 4.1 Ouro-XAUUSD

**Cor e paleta** (k-means k=6, 18 frames amostrados, ~259 mil pixels)

| Cor | Hex | Peso | Papel |
|---|---|---|---|
| Verde-carvão quase preto | `#0E1313` | 54,5 % | fundo, sombras |
| Castanho-escuro | `#2A251D` | 25,9 % | penumbra do ouro, fundo quente |
| Ouro sombreado | `#784A1D` | 8,7 % | corpo da moeda em sombra |
| Ouro/cobre | `#C06D37` | 5,8 % | moeda, linhas de tendência |
| Ouro claro | `#EAC664` | 3,1 % | brilho especular da moeda |
| Teal/ciano | `#31D6B4` | 1,9 % | velas de alta, grelha |

- RGB médio **(48,4; 42,7; 30,2)** → R/B = **1,59** (vídeo quente).
- Saturação média **53,5 %** (mediana 57,5 %) · *colorfulness* (Hasler–Süsstrunk) **0,228**.
- Matiz (pixels coloridos): **quente 31,9 %** · ciano 9,6 % · verde 1,9 % · azul 0,5 % · magenta 0,0 %.
- Tinta das sombras `#0A0C0D` (9,7; 12,0; 13,0) · tinta das luzes `#A29659` (161,7; 149,7; 89,0) → luzes **douradas dessaturadas** (R≈G > B).
- Nitidez (variância do Laplaciano) **581** · densidade de bordas **3,56 %** (média dos 3) — a mais nítida dos três.

**Iluminação**
- Luma média **0,169** (varia de 0,119 em t=0,80 s a 0,230 em t=2,57 s; σ temporal 0,032).
- Distribuição: p5 **0,039** · p50 **0,102** · p95 **0,549** · p99 **0,788**.
- Zonas: escuro (<0,08) **35,7 %** · sombra (<0,20) **77,9 %** · médios 18,7 % · altas luzes (>0,70) 3,4 % · **clipping 0,00 %**.
- Grelha 3×3 de luma: centro **0,374** vs. vizinhos 0,126–0,162 → o herói é **2,3–3,0× mais brilhante** que o resto; cantos/centro **0,115/0,374 = 0,31** (vinheta 0,38 medido em média).
- Leitura: **key light frontal-superior esquerda** sobre metal (brilho especular da moeda oscila entre V=102 e V=205, ±33 % em torno de 155,6), **rim frio ciano** no fundo (velas/grelha/partículas) e partículas douradas emissivas (bokeh). O fundo é ~3× mais escuro que o sujeito.

**Movimento**
- **Moeda:** largura aparente medida por frame (máscara de luminância, Θ>0,20 em y∈[470,1270]) → máx. **838 px** (de frente, t≈1,4 s) e mín. **112 px** (de perfil, frames 23–24 e 60) → razão 0,13.
- Ajuste robusto do modelo `largura = D·|cos(φ₀ + ω·t)|`: **ω = 4,68°/frame = 140,3°/s = 23,4 rpm**, **período ≈ 2,57 s**, **1,17 voltas em 3,0 s**, φ₀ = 165,4° (erro RMS 6,4 % na razão de largura). Confirmação independente pelos mínimos de largura: frames 23 e 60 → meio período de 37 frames → período 74 frames = **2,47 s** (≈146°/s). Adotar **140–146°/s (≈23–24 rpm, período ≈2,5 s)**.
- **Centro da moeda:** praticamente fixo — desvio total em 3 s de **−0,1 px** em x e **+4,1 px** em y; a oscilação aparente do centróide (x 510–576, y 916–1015) vem da face visível mudar com a rotação.
- **Fundo:** correlação de fase fraca (resposta 0,02–0,07) → **não há pan global**; o gráfico de velas e as linhas de tendência são **redesenhados/animados localmente** e as partículas de bokeh deslocam-se (fluxo óptico de fundo ≈ −1,2 px/frame em x, −0,7 em y).
- Métricas globais: MAD (diferença média absoluta entre frames consecutivos) **0,0477** (mín. 0,0333; máx. 0,0658 no frame 45); fluxo óptico médio **10,44 px/frame** (p95 11,39; máx. 22,36) → **o vídeo mais rápido dos três**.
- Velocidade angular → deslocamento tangencial no rebordo (r≈420 px): 140,3°/s × 420 px ≈ **1 030 px/s**.

**Duração do plano:** 1 plano de **3,000 s** (90 frames), sem cortes, sem fades. Loop: **não fecha** (1,17 voltas; o frame 89 está ~60° “à frente” do frame 0 — a auto-similaridade com o frame 0 tem pico apenas 0,73).

---

### 4.2 Saturno

**Cor e paleta**

| Cor | Hex | Peso | Papel |
|---|---|---|---|
| Azul-marinho quase preto | `#0A0F1C` | 46,5 % | espaço/nebulosa escura |
| Azul-índigo | `#1C1F35` | 24,1 % | nebulosa, lado noturno do planeta |
| Malva-acinzentado | `#4A3C4A` | 10,1 % | nebulosa magenta dessaturada, penumbra |
| Creme claro | `#E6DDC5` | 9,6 % | hemisfério iluminado, anéis, lua |
| Bege | `#C5B298` | 5,1 % | bandas do planeta |
| Cinza-quente | `#7B756E` | 4,7 % | transições/bandas em sombra |

- RGB médio **(56,8; 56,2; 65,0)** → R/B = **0,87** (globalmente neutro-frio; o calor vem só do sujeito).
- Saturação média **49,1 %** (mediana 50,5 %) · *colorfulness* **0,103** (o mais baixo — gradientes suaves, pouca cor saturada).
- Matiz: **azul 26,5 %** · quente 10,1 % · magenta 2,7 % · ciano 0,7 %.
- Sombras `#060A15` (5,8; 10,3; 21,4) — azul profundo · luzes `#E3D9C1` (227,2; 217,1; 193,3) — creme quente.
- Nitidez **258** (a mais baixa — superfícies suaves, sem textura fina) · bordas **1,62 %**.

**Iluminação**
- Luma média **0,224** (0,179 em t=2,07 s a 0,273 em t=0,43 s; σ 0,033).
- p5 **0,034** · p50 **0,101** · p95 **0,861** · p99 **0,915** → **o maior alcance dinâmico** dos três (p95/p50 = 8,5).
- Zonas: escuro **40,5 %** · sombra **71,7 %** · médios 15,6 % · **altas luzes 12,6 %** · clipping **0,00 %** (o p99=0,915 mostra exposição controlada para não estourar o creme).
- Grelha 3×3: esquerda-centro **0,502** > centro 0,432 > direita-centro 0,273 → **key light lateral-esquerda/alta** (rácio esquerda/direita = **1,84**); topo 0,056–0,247 e base 0,058–0,206 → muito escuro nas extremidades verticais.
- Cantos 0,096 / centro 0,432 = **0,22** (vinheta 0,23) → o planeta é **4,5× mais brilhante** que os cantos.
- Leitura: **key direcional dura** (terminador nítido entre o hemisfério creme e o lado noturno azul-escuro, sombra própria visível), **preenchimento ambiente azul** da nebulosa, **rim quente** nos anéis; polo norte com matiz teal (banda fria de luz). A lua usa o mesmo key (fica meio iluminada, fase crescente).

**Movimento**
- **Planeta (herói):** essencialmente **estático em rotação** — correlação de fase na faixa de bandas (x 130–640, y 840–1100) dá deslocamento horizontal total de **6,0 px em 3 s → 1,34° (0,45°/s)**; as bandas não giram de forma perceptível.
- **Câmara (respiração/dolly):** círculo de Hough ajustado em todos os 90 frames →
  - raio do disco: **368,5 px ± 36,2 px** → **±9,8 %** (mín. 328, máx. 408 px), **T = 3,03 s**, R² = 0,986;
  - centro x: **535,7 ± 21,9 px** (T = 2,90 s, R² = 0,962); centro y: **958,9 ± 13,7 px** (T = 2,98 s, R² = 0,967).
  - Ou seja, **zoom pulsante de ~10 % com o período exato do clipe**, acompanhado de uma deriva suave de ±22/±14 px em torno de (536, 959) ≈ centro do quadro.
- **Lua (órbita):** 70 frames rastreados (ausente nos frames 11–30, quando fica atrás dos anéis) → elipse **centro (514,6; 1547,2) px**, **semi-eixo maior 318,7 px**, **semi-eixo menor 166,7 px** (achatamento **1,91:1**), **T = 3,000 s (90 frames exatos)**, erro RMS **0,16 px**, **ω = 120,0°/s**, sentido **anti-horário** (topo → esquerda → base → direita).
  - Velocidades: média **521 px/s**, máxima **668 px/s** (nas pontas do eixo maior), mínima **349 px/s** (topo/base); perímetro ≈ **1 563 px** percorrido em 3 s; diâmetro aparente ≈ 100–120 px (cresce/encolhe com a perspetiva; área do crescente iluminado 5 819 → 1 224 → 4 327 px², do ponto mais próximo ao mais distante).
- **Fundo (céu):** deslocamento acumulado de apenas **−13,6 px (x) e +21,9 px (y)** em 3 s (amplitude ±24 px x, ±18 px y; resposta 0,65) → **parallax subtil**; o céu acompanha ligeiramente a respiração da câmara.
- Métricas globais: **MAD 0,0157** (mín. 0,0087; máx. 0,0236) · fluxo médio **2,59 px/frame** (p95 3,55) → **o mais lento e contemplativo dos três** (4× menos MAD que Ouro).

**Duração do plano:** 1 plano de **3,000 s**, sem cortes. **Loop perfeito:** a órbita da lua fecha em **90 frames exatos** (T = 3,000 s, erro 0,16 px) e a respiração da câmara tem T = 2,90–3,03 s → o frame 90 coincide com o frame 0.

---

### 4.3 Visão-Computacional

**Cor e paleta**

| Cor | Hex | Peso | Papel |
|---|---|---|---|
| Azul-petróleo quase preto | `#04101E` | 49,5 % | fundo, exterior do HUD |
| Azul-aço escuro | `#122E42` | 22,6 % | painéis de vidro do HUD |
| Azul-petróleo médio | `#185575` | 13,6 % | circuitos, anéis |
| Azul ciano | `#248AB7` | 7,8 % | íris, brilho |
| Ciano claro | `#37D5E9` | 5,4 % | realces emissivos, íris |
| Laranja-poeira | `#BE7F6E` | 1,2 % | acentos laranja + laser vermelho |

- RGB médio **(17,3; 53,7; 73,6)** → R/B = **0,23** (o vídeo mais frio; dominante azul-ciano).
- Saturação média **81,3 %** (mediana 87,5 %) · *colorfulness* **0,276** → **o mais saturado e colorido**.
- Matiz: **azul 41,8 %** · ciano 17,7 % · quente 1,6 % · magenta 0,2 % → 59,5 % em ciano+azul; o quente é uma **faísca de 1,6 %** (acentos laranja, laser vermelho).
- Sombras `#020A14` (2,0; 9,8; 20,3) · luzes `#3CB9D3` (60,1; 185,4; 211,3) — ciano luminoso.
- Nitidez **404** · **bordas 9,02 %** → **2,5–5,6× mais bordas** que os outros: estética de linha/contorno (circuitos, anéis, ticks).

**Iluminação**
- Luma média **0,186**, muito estável (**σ temporal 0,008**, variação 0,174–0,199).
- p5 **0,028** · p50 **0,110** · p95 **0,618** · p99 **0,780**.
- Zonas: escuro **38,8 %** · sombra **68,2 %** · **médios 28,5 %** (o maior dos três) · altas luzes 3,2 % · clipping **0,00 %**.
- Grelha 3×3: centro **0,363**, esquerda-centro 0,254, direita-centro 0,227, restantes 0,12–0,16 → distribuição **radialmente simétrica**; cantos 0,083 / centro 0,363 = **0,23** (vinheta 0,23).
- Leitura: iluminação **auto-emissiva** (HUD e circuitos emitem luz ciano; glow/bloom à volta dos traços), **sem sombras projetadas**; o laser vermelho e os acentos laranja funcionam como **luz de acento quente** sobre a base fria. Brilho ciano central (r<90 px) pulsa **81,3 ± 24,7** (pico-a-pico 49,5, **±30 %**), **T = 1,50 s** (R² = 0,876 → 2 pulos por clipe).

**Movimento**
- **HUD — “respiração” de câmara (rastreio do anel ciano brilhante em 90 frames, ajustes sinusoidais com R² = 1,000):**
  - centro x: **539,5 ± 28,6 px**, **T = 1,50 s** (2 ciclos) → 2 oscilações por clipe;
  - centro y: **959,3 ± 51,3 px**, **T = 3,00 s** (1 ciclo);
  - raio aparente do anel: **310,6 ± 19,1 px → ±6,1 %** (291,8–330,2 px), **T = 3,00 s**.
  - Resultado: o HUD descreve um **“8” de Lissajous** (x a 2× a frequência de y) enquanto **pulsa de escala ±6 %** — câmara a flutuar/zoom, não o objeto a rodar.
- **Rotação rígida dos anéis:** ≈ **zero** — correlação polar normalizada (centro e raio por frame) no anel médio (0,50–0,86 R): **−1,1° em 3 s (0,04°/s, desvio máx. 1,2°)**; íris e borda dão séries ruidosas (RMSE 93° e 17°) por serem radiais/flicker, sem tendência de rotação. **Os anéis não giram**; a sensação de rotação vem do zoom/deriva + cintilação dos glints.
- **Laser vermelho:** posição vertical do traço ajustada a uma senóide: **y(t) = 945,1 + 426,1·cos(2πt/2,958 + 0,675) px** → **T = 2,958 s**, amplitude **±426 px** (pico-a-pico **852 px**, de y=507 a y=1 361; cobre 44 % da altura do quadro), **R² = 0,998** (erro 11,8 px), **velocidade máxima 905 px/s** no ponto central (≈30 px/frame), 0 no extremo. Um único varrimento “ida e volta” por clipe (começa em baixo, y≈1 286, sobe até 507 em t≈1,1 s, desce até 1 361 em t≈2,7 s, regressa a ~1 319).
- **Linha de laser em pixels vermelhos:** ~**2 072 px** acesos por frame (máx. 2 608) — traço fino com dois “nós” brilhantes nas laterais.
- Métricas globais: **MAD 0,0440** (0,0314–0,0562) · fluxo médio **4,98 px/frame** (p95 6,12) → **médio** (≈ metade de Ouro, ≈ 2× Saturno).
- Fundo (topo, y<520): deslocamento acumulado −18 px x, +43 px y, amplitudes ±20/±79 px, resposta de correlação fraca (0,25) → **parallax subtil**; o grosso do movimento está no HUD, no laser e nos pontos de dados que percorrem as linhas.

**Duração do plano:** 1 plano de **3,000 s**, sem cortes. **Loop quase perfeito:** respiração do HUD (x, y, R) fecha em 3,00 s (e 1,50 s); pulso ciano em 1,50 s (2 ciclos); laser em 2,958 s (−1,4 % de 3,0 s → pequena emenda no fim).

---

## 5. Padrões em comum (com evidência numérica)

| # | Padrão | Ouro-XAUUSD | Saturno | Visão-Computacional | Leitura |
|---|---|---|---|---|---|
| P1 | **Formato vertical 9:16, 1080×1920** | ✔ | ✔ | ✔ | 100 % dos vídeos |
| P2 | **30 fps, 90 frames, 3,000 s exatos** | ✔ | ✔ | ✔ | 100 % |
| P3 | **Plano único, zero cortes** | 1 plano / 0 cortes | 1 / 0 | 1 / 0 | Duração do plano = 3,000 s em todos; p95 = 3,000 s |
| P4 | **Sem áudio** | ✔ | ✔ | ✔ | 100 % |
| P5 | **Fundo escuro azul-marinho/quase preto** | `#0E1313` (54,5 %) | `#0A0F1C` (46,5 %) | `#04101E` (49,5 %) | 46–55 % dos pixels num só tom quase preto; sombras com viés azul (exceto Ouro, neutro-quente) |
| P6 | **Low-key de alto contraste** | luma 0,169; p95 0,549 | 0,224; 0,861 | 0,186; 0,618 | Média **0,19**; p50 0,10; p95/p50 = **5,4–8,5×** |
| P7 | **Sombras dominam, altas luzes protegidas** | 77,9 % sombra / 3,4 % luz | 71,7 % / 12,6 % | 68,2 % / 3,2 % | **clipping 0,00 %** nos três; p99 0,78–0,92 |
| P8 | **Vinheta forte** (luma cantos ÷ centro) | 0,31–0,38 | 0,22–0,23 | 0,23 | Cantos **2,6–4,5×** mais escuros |
| P9 | **Objeto herói único, ancorado no centro do quadro** | moeda; centro ≈ (543, 966) | planeta; (535,7; 958,9) ±22/±14 | HUD; (539,5; 959,3) ±29/±51 | Âncora média ≈ **(540, 960) px = centro exato de 1080×1920** |
| P10 | **Sujeito 2–4× mais brilhante que o fundo** | centro 0,374 vs. 0,13–0,16 | 0,50 vs. 0,06–0,12 | 0,36 vs. 0,12–0,16 | Grelha 3×3: célula do herói é sempre o máximo (ou topo-2) |
| P11 | **Paleta em tríade: base naval + ciano/teal + dourado/creme + faísca vermelha/laranja/magenta** | base + ouro `#EAC664` + teal `#31D6B4` + velas rosa/vermelho | base + creme `#E6DDC5` + azul/cinza + nebulosa magenta + lua creme | base + ciano `#37D5E9` + acentos laranja `#BE7F6E` + laser vermelho | Ciano/teal e dourado/creme aparecem nos 3; contraste quente-frio é estrutural |
| P12 | **Contraste complementar quente ↔ frio** | quente 31,9 % vs. frio 10,1 % | frio 27,2 % vs. quente 10,1 % (+magenta 2,7 %) | frio 59,5 % vs. quente 1,6 % | Em cada vídeo, o acento é a família oposta ao dominante |
| P13 | **Saturação alta** | 53,5 % | 49,1 % | 81,3 % | Média 61,3 %; o fundo escuro faz a cor “saltar” |
| P14 | **Câmara/objeto em “respiração” com período = duração** | — (câmara fixa; herói roda 140°/s) | zoom ±9,8 %, T 3,03 s; deriva ±22 px | escala ±6,1 %, T 3,00 s; deriva ±29/±51 px | 2 de 3 têm zoom pulsante de **6–10 %** com T ≈ 3,0 s |
| P15 | **Movimento contínuo, nunca parado** | MAD 0,0477 | 0,0157 | 0,0440 | MAD mínimos 0,033 / 0,009 / 0,031 → sempre há movimento |
| P16 | **Loop temporal** | não fecha (1,17 voltas; período 2,57 s) | **fecha exato** (T = 3,000 s; lua + zoom) | fecha quase (3,00 s; laser 2,958 s) | 2 de 3 são loops de 3,0 s; motion graphics “cíclicos” |
| P17 | **Câmara travada / palco estável** | sim | essencialmente sim (só respira) | essencialmente sim | Sem cortes, sem pans rápidos, sem mudança de enquadramento |
| P18 | **Luz: um key forte + ambiente escuro + acentos emissivos** | key quente especular; rim ciano | key lateral-esq. (rácio 1,84:1) + ambiente azul | auto-emissivo ciano + acentos quentes | Iluminação “de estúdio escuro”, alto contraste, glow |
| P19 | **Performance / suavidade** | fluxo 10,4 px/frame | 2,6 px/frame | 5,0 px/frame | Todos a 30 fps constantes; a diferença é de intensidade de movimento, não de ritmo de montagem |
| P20 | **Texto mínimo** | só o texto gravado na moeda | nenhum | nenhum | Sem legendas, sem UI, sem títulos |

### 5.1 Os cinco padrões mais fortes (resumo)

1. **“Cartão de 3 segundos, 9:16, 30 fps, um plano”** — P1+P2+P3+P4: três peças com metadados idênticos (90 frames, 3,000 s, sem áudio, zero cortes). Se isto for um formato, cada plano tem exatamente 3,0 s.
2. **“Palco escuro, herói central a brilhar”** — P5+P6+P7+P8+P9+P10: fundo ~50 % quase preto, herói em (540, 960), 2–4× mais claro que o fundo, vinheta 0,22–0,38, sombras 68–78 %, zero clipping.
3. **“Tríade cromática: navy + ciano/teal + ouro/creme (+ faísca quente)”** — P11+P12+P13: a mesma família de acentos (ciano `#31D6B4`/`#37D5E9`; creme/ouro `#E6DDC5`/`#EAC664`) em contextos diferentes (finanças, espaço, tecnologia), sempre com contraste quente-frio.
4. **“Loop de 3 s com respiração de câmara”** — P14+P16: zoom pulsante de 6–10 % e órbitas/pulsos com T = 3,0 s (ou 1,5 s, metade) → o clipe liga-se a si mesmo; Ouro é a exceção (rotação de 2,57 s → 1,17 voltas).
5. **“Movimento contínuo e suave, câmara quase parada”** — P15+P17+P19: MAD 0,016–0,048, fluxo 2,6–10,4 px/frame; a energia vem do herói (moeda a 140°/s, lua a 521 px/s, laser a 905 px/s), não da câmara.

---

## 6. Receita numérica para replicar o estilo (em three.js)

Parâmetros derivados diretamente das medições (para um gerador de animações):

| Parâmetro | Valor alvo |
|---|---|
| Canvas / export | 1080×1920, 30 fps, **90 frames = 3,000 s**, H.264 CRF 16–18, yuv420p BT.709, sem áudio |
| Fundo | gradiente radial de `#04101E` (centro) para `#020A14`–`#0A0F1C` (bordas); nebulosa/partículas opcionais com opacidade ≤ 0,15 |
| Enquadramento | herói em (540, 960) px; câmara 35–50 mm equivalente; sujeito ocupa 35–65 % da largura |
| Luz | ambiente escuro (hemisfério 0,3–0,5); 1 key directional intensidade 2–3 (Saturno: da esquerda, rácio esq/dir 1,84:1; Ouro: frontal-superior esquerda); 2 point lights de rim (ciano `#35D6FF` e magenta `#FF3D8B`, intensidade 50–80, decaimento 2) |
| Materiais | metais PBR (metalness 0,9–1,0; roughness 0,05–0,2; clearcoat 1); emissivos para HUD/linhas (bloom/glow com raio 4–8 px equivalentes) |
| Paleta | base `#04101E`/`#0A0F1C`/`#0E1313`; ciano `#37D5E9`/`#31D6B4`/`#35D6FF`; ouro/creme `#EAC664`/`#E6DDC5`/`#C5B298`; faísca `#FF3D8B`/`#BE7F6E`/`#FF5A3C`; acentos quentes ≤ 2–10 % da área |
| Exposição | ACES Filmic, exposure ≈ 1,0–1,1; luma média alvo 0,17–0,22; p50 ≈ 0,10; p95 0,55–0,86; clipping 0 % |
| Vinheta | multiplicar cantos por 0,22–0,31 relativamente ao centro (ou pós-processo radial) |
| Movimento (ciclos por clipe, `u = t/3`) | usar múltiplos inteiros de 2π: rotação do herói 2,5–4 ciclos (Ouro ≈ 2,3 ciclos = 140°/s), órbita 1 ciclo (Saturno), respiração de escala 1 ciclo ±6–10 %, oscilação x 2 ciclos ±29 px / y 1 ciclo ±51 px (Visão), pulso de brilho 2 ciclos ±30 %, varrimento de laser 1 ciclo ±426 px |
| Câmara | estática ou “breathing”: `escala = 1 ± 0,06…0,10·sin(2πu)`, `posição = centro ± (29 px·sin(4πu), 51 px·sin(2πu))` |
| Loop | fechar todos os ciclos em `u=1` para loop perfeito (como Saturno/Visão); se quiser Ouro, usar ω = 2 voltas/clipe (240°/s) para fechar |

---

## 7. Limitações e incertezas

- **Fluxo óptico (Farneback)** e **correlação de fase** têm erro típico de ±5–10 % em movimento; a rotação da moeda foi estimada por dois métodos independentes (ajuste de largura 140,3°/s vs. cruzamentos de perfil ≈146°/s) → adotar **140–146°/s**.
- A direção da órbita da lua foi determinada pela sequência de posições (topo → esquerda → base → direita = **anti-horário** em tela); o sinal automático do produto vetorial foi descartado por convenção de eixo y.
- A “não-rotação” dos anéis do HUD foi confirmada no anel médio (desvio ≤ 1,2° após normalizar centro e escala); nas faixas radialmente estriadas (íris/borda) os números são ruidosos e não permitem afirmar rotação rígida — a leitura visual (glints e fibras a cintilar) é compatível com ausência de rotação.
- Luma em gama de vídeo descodificada (0–1), sem linearização; paleta por k-means k=6 (pesos em fração de pixels amostrados a cada 5 frames).
- O parâmetro “respiração” de Saturno foi medido por círculo de Hough (raio 328–408 px, R² 0,986) e confirmado pelo tamanho do disco iluminado (raio 181–318 px, R² 0,938).
- O fundo de Ouro (gráfico de velas) anima localmente, mas não foi possível medir um pan global fiável (resposta de correlação 0,02–0,07).
- Bitrates e tamanhos variam com a textura/grão do conteúdo — não são um padrão de estilo.

---

## 8. Anexos

- Frames: `frames/<video>/frame_000.png` … `frame_029.png` (3 × 30 = 90 PNG, 10 fps, 1080×1920).
- Folhas de contacto: `imagens/contact-ouro-xauusd.jpg`, `contact-saturno.jpg`, `contact-visao-computacional.jpg` (18 frames cada, 1 a cada 1/6 s).
- Frames-chave: `imagens/<video>-frame_1.jpg` (t=0,00 s), `-frame_2.jpg` (t=1,50 s), `-frame_3.jpg` (t=2,97 s).
- Recortes comparativos: `imagens/hud-momentes.jpg`, `imagens/saturno-momentes.jpg`.
- Derivados: `imagens/avg-*.jpg` (frame médio), `imagens/motion-*.jpg` (mapa de movimento), `imagens/palette-*.png` (paletas).
- Dados: `analise.json` (métricas por frame), `analise2.json` (largura da moeda, lua, laser, HUD), `analise3.json` (ajustes), `analise4.json` (ajustes finais), `analise5.json` (rig do HUD, disco de Saturno, rotação), `analise6.json` + `analise6_moon.json` (respiração de câmara, órbita da lua, fundo).
- Scripts: `analise.py`, `analise2.py`, `analise3.py`, `analise4.py`, `analise5.py`, `analise6.py`.
