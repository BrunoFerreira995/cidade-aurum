# CIDADE AURUM — renderizador C++ + benchmark de 1 000 000 de frames

Porta nativa (C++17, **zero dependências**) do renderizador da cena CIDADE AURUM: um rasterizador
software (z-buffer + sprites aditivos + bloom + ACES) que desenha a avenida do filme —
céu com o arco de luz de 600 s, 27 edifícios com janelas acesas e montras, marquise AURUM,
10 letreiros de néon com cintilação, 18 candeeiros, 12 carros com semáforo de 15 s,
70 pessoas (40 transeuntes, 10 a atravessar, 15 parados, 1 músico), chuva e reflexos —
e mede o throughput num **benchmark de 1 000 000 de frames** (≈ 9,26 h de filme a 30 fps).

> É uma versão **simplificada e otimizada** da cena WebGL do `~/three-city`: mesma geometria de
> avenida, paletas, keyframes de luz, trajetórias de carros e regras das pessoas; o sombreado é
> flat/Gouraud (sem PBR, sem texto nos letreiros) e as pessoas são billboards 2D (sem os
> meta-humanos 3D). Serve para benchmark e como prova de conceito do pipeline nativo.

## Compilar e correr

```bash
cd ~/city-cpp
make                      # clang++ -O3 -ffast-math -mcpu=native -flto -std=c++17 → ./city_bench
make bench                # benchmark oficial: 1 000 000 frames · 270×480 · 10 threads → out/bench-270x480-1M.json
make bench-hd             # 300 frames em 1080×1920 → out/bench-1080x1920.json

./city_bench                                  # = 1 000 000 frames a 270×480
./city_bench --w 540 --h 960 --frames 1500    # outro tamanho
./city_bench --threads 1                      # escalabilidade
./city_bench --ppm out.ppm --at 150           # um frame (PPM) no instante 150 s do filme
./city_bench --seq out/tmp 90                 # 90 frames (3 s) → PPM numerados (para ffmpeg)
```

Opções: `--w --h --frames --threads --at --ppm --seq <dir> <n> --quiet`.

## Resultados medidos (Apple M4, 10 núcleos: 4P + 6E, clang 21)

### Benchmark oficial — 1 000 000 frames, 270×480 (1/4 de 1080×1920), 10 threads

| Métrica | Valor |
|---|---|
| Frames | **1,000,000** (≈ 9.26 h de filme a 30 fps · 55,6 loops do filme de 10 min) |
| Resolução | 270×480 (1/4 de 1080×1920) · 10 threads |
| Tempo total | **1181.7 s** (19 min 42 s) |
| Ritmo médio | **1.18 ms/frame** · **846 fps** · 110 Mpx/s |
| Inicialização | 1.9 ms (LUTs, paletas, 27 edifícios, trajetórias dos 12 carros, 70 pessoas) |
| Checksum | `ec3a4901ab3fee80` (idêntico com 1 e 10 threads) |

**Nota sobre o ritmo:** em rajadas curtas (5 000–6 000 frames) o mesmo binário faz **0,61–0,65 ms/frame
(1 550–1 650 fps)**; num milhão de frames seguidos a média estabiliza em **1,18 ms/frame (846 fps)** —
o M4 reduz frequência com o tempo (sustained load) e o loop completo de 600 s inclui os capítulos
mais pesados (chuva com 380 riscos + guarda-chuvas, amanhecer). O `render.log` do benchmark mostra a
progressão: 0,85 ms/frame nos primeiros 50 mil, ~1,1 ms/frame aos 300 mil, 1,18 ms/frame até ao fim.

### Throughput por resolução (10 threads)

| Resolução | ms/frame | fps | Mpx/s | 1 000 000 frames (extrapolado) |
|---|---|---|---|---|
| 270×480 (benchmark) | 0,61 (rajada) · 1,18 (sustentado) | **1 646** · 846 | 213 · 110 | **19 min 42 s (medido: 1 000 000 frames)** |
| 540×960 (1/2) | 1,75 | 570 | 296 | ≈ 29 min |
| 1080×1920 (Full HD) | 6,44 | **155** | 322 | ≈ 1 h 47 min |

Em Full HD o pipeline WebGL original (three.js no Chrome headless + ffmpeg, Apple M4) faz
≈ 0,05 s/frame (≈ 20 fps) — o renderizador C++ é **≈ 7,8× mais rápido** por frame (155 fps), e
noutra resolução (270×480) chega a 1 646 fps.

### Escalabilidade por threads (270×480, 5 000 frames por medição)

| Threads | 1 | 2 | 4 | 8 | 10 |
|---|---|---|---|---|---|
| ms/frame | 1,69 | 0,93 | 0,69 | 0,63 | 0,61 |
| fps | 590 | 1 075 | 1 451 | 1 590 | 1 646 |
| speedup | 1,00× | 1,82× | 2,46× | 2,69× | 2,79× |

O ganho satura porque os núcleos de eficiência (6 dos 10) são mais lentos e porque cada frame tem
só ≈ 0,6 ms (o custo de sincronizar as barreiras do pool começa a pesar). O `checksum` do frame de
saída é **idêntico com 1 e com 10 threads** (determinismo verificado).

## Otimizações aplicadas

1. **Rasterizador próprio, sem GPU**: triângulos com edge functions incrementais (barycentric step por
   pixel), z-buffer `float` e Gouraud; nenhum estado global, nenhuma chamada de driver, zero alocação
   por frame (buffers, comandos e LUTs pré-alocados; só há `clear()` de vetores com capacidade fixa).
2. **Paralelismo por bandas horizontais** com pool de threads persistente (sem `pthread_create` por
   frame): cada thread desenha a sua faixa de linhas — céu, triângulos, sprites, chuva — e depois
   bloom e tonemap; barreira por contador atómico.
3. **Comando único por frame**: a cena é traduzida para ~2–3 mil triângulos + ~120 sprites + chuva
   (reutilizando `std::vector::clear()`), e o mesmo comando é consumido por todas as bandas.
4. **LOD e culling**: pessoas com menos de 11 px de altura desenham só 2 triângulos + 2 discos de 4
   segmentos; poças de luz de candeeiros além de z = −76 são ignoradas; sprites com raio < 0,6 px não
   entram; quads são recortados no plano *near* (Sutherland–Hodgman) antes de projetar.
5. **Sprites aditivos com LUT radial** de 257 entradas (`(1−d²)^2.4`) — halos de candeeiros, poças no
   asfalto, néons, faróis, marquise — em vez de `exp/pow` por pixel; restritos à bounding box do
   sprite e testadas só contra a banda da thread.
6. **Bloom a 1/4 de resolução**: bright-pass com threshold 0,70 → blur separável gaussiano 7-tap
   (H depois V) → upsample bilinear somado com força 0,30 no tonemap.
7. **Tonemap numa LUT**: ACES Filmic + gama 2,2 combinados numa tabela de 8 193 entradas
   (`ACE_LUT`, linear 0–16) + vinheta analítica — substitui 3 divisões `pow` por pixel.
8. **Céu pré-computado**: o mapa de estrelas e os pontinhos de janelas do skyline são estáticos e
   ficam em buffers (`STAR`, `SILWIN`); por frame só se multiplicam pelo fator do keyframe. A cor
   base do skyline é calculada uma vez por coluna (não por pixel).
9. **Simulação fora do loop**: trajetórias dos 12 carros são pré-simuladas a 20 Hz para 600 s
   (física de travagem no vermelho, como no filme); as pessoas são funções fechadas de `t`.
   O estado de luz (9 keyframes) é interpolado com `smoothstep` uma vez por frame.
10. **Compilação**: `-O3 -ffast-math -mcpu=native -flto` (Apple clang 21, arm64) — deixa o
    auto-vectorizer atuar nas passagens de preenchimento/tonemap.
11. **Determinismo**: PRNG mulberry32 (o mesmo do filme) e `hashf` inteiro; checksum XOR/FNV do
    buffer de saída para impedir eliminação de trabalho e validar reprodutibilidade.

## Estrutura

```
city-cpp/
├── src/main.cpp     renderer + benchmark (≈ 800 linhas, C++17, sem dependências)
├── Makefile         build + alvos bench / bench-hd
├── out/
│   ├── bench-270x480-1M.json / .log   benchmark oficial de 1 000 000 frames
│   ├── bench-1080x1920.json           medição em Full HD (300 frames)
│   ├── bench-540x960.json             medição em 540×960 (1 500 frames)
│   ├── bench-scale-t{1,2,4,8,10}.json escalabilidade por threads
│   ├── preview-cpp.mp4                prévia de 3 s (90 frames, 540×960, 30 fps) do renderer C++
│   └── stills/still-150.jpg, still-400.jpg (1080×1920: noite e chuva)
└── README.md
```

## AURUM: ÚLTIMA HORA — filme de ação de 3 h (`--action`)

Roteiro completo em [`ROTEIRO-3H.md`](ROTEIRO-3H.md). 3 h = 10 800 s = **324 000 frames**, 270×480, 30 fps, 3 atos / 9 sequências de 20 min, 7 enquadramentos com corte a cada 3 s, explosões (~60, com bola de fogo, onda de choque, estilhaços e destroços em chamas), giroflex de polícia, relâmpagos, apagões, carros em fuga (Táxi 07), pessoas que fogem mais depressa, arco de luz próprio (anoitecer → noite → chuva → tempestade → amanhecer → manhã) e fade final para ouro.

```bash
./city_bench --action --w 270 --h 480 --at 1050.5 --ppm still.ppm       # still num beat (ex.: explosão 17:30)
./city_bench --action --w 270 --h 480 --frames 324000 --raw --quiet 2> out/video-acao.log | \
  ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 270x480 -r 30 -i - \
    -vf "scale=out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 27 -g 60 -movflags +faststart out/acao-3h.mp4
```

| | |
|---|---|
| Ficheiro | `out/acao-3h.mp4` · **981,1 MB** · 727 kbps |
| Duração | **10 800,000 s = 3:00:00** · 324 000 frames |
| Produção | **583,4 s (9 min 43 s)** de ponta a ponta · 1,80 ms/frame · 555 fps efetivos (render 0,52 ms/frame em rajada = 1 900 fps; o encode e o throttling do M4 somam o resto) |
| Checksum | `baf96a6714029280` (324 000 frames) |
| Extras | `out/acao-sheet.jpg` (12 frames a cada 15 min) · `out/stills-acao/` (8 stills dos beats) |


## Otimização com DSA (data structures & algorithms) — rodada 2

Método: primeiro **medir** (`--profile`: tempos por passagem + contadores de triângulos/píxeis), depois atacar por ordem de custo, validando cada alteração com **A/B intercalado** (mesmas condições de carga da máquina) e **checksum** (saída bit-a-bit igual com 1 e 10 threads).

### Perfil single-thread (270×480) — antes → depois

| Passagem | Antes (ms/frame) | Depois (ms/frame) | Δ |
|---|---|---|---|
| buildFrame (comandos) | 0,023 | 0,027 | ~ |
| buckets (counting sort) | 0,008 | 0,009 | ~ |
| drawBand: céu | 0,088 | 0,088 | 0 |
| drawBand: **triângulos** | **0,692** | **0,491** | **−29 %** |
| drawBand: sprites + chuva | 0,154 | 0,160 | ~ |
| brightPass + blurH + blurV | 0,059 | 0,131 | +0,07 (bloom a meia res) |
| **tonemap** | **0,507** | **0,197** | **−61 %** |
| **TOTAL (1 thread)** | **1,53** | **1,10** | **−28 %** |

### Técnicas aplicadas

| Técnica DSA | Onde | Efeito medido |
|---|---|---|
| **Counting sort / bucket por banda** + **prefix sums** (*interval stabbing*): cada primitiva entra em todas as bandas cujas linhas intersectam a sua bbox em y; cada thread percorre só a sua lista | `buildBuckets` + `workerDrawBand` | sozinho ≈ 0–3 % (ficou por ser base das restantes e O(N) barato: 0,008 ms) |
| **Binary search** nos keyframes de luz (9 chaves) | `sampleState` | < 0,01 % (correção algorítmica: O(log n)) |
| **Memoização / LUT**: ACES+gama numa só tabela de 8 193 entradas; LUT radial para sprites; **cor pré-multiplicada por alpha** nos sprites (poupa 1 multiplicação e 3 loads por píxel) | `tonemap`, `addSprite` | tonemap −50 %; sprites+chuva 0,29 → 0,16 ms na 1.ª medição (**−45 %**) |
| **Hierarquia de LOD** por altura projetada (`hpx`): 3 níveis (LOD 0 < 9 px: 6 tris; LOD 1 < 30 px: ≈10 tris; detalhe total ≥ 30 px, braços só ≥ 42 px) | `buildFrame` (pessoas) | ≈ 40 % menos triângulos de pessoas; tris −29 % com o fast-path |
| **Fast-path de tipo** (cor plana vs Gouraud) + **loops branchless** (selects em vez de `if`) para o auto-vectorizer | `rasterTri` | incluído nos −29 % |
| **Pré-cálculo / tiras planas**: estrada, passeios, lancis e fachadas deixam de ser quads Gouraud (415 mil píxeis iterados para 98 mil escritos) e passam a tiras com névoa já calculada → usam o fast-path flat | `buildFrame` | A/B: **−11 %** (270×480) e **−15 %** (1080×1920) |
| **Bloom a meia resolução + upsample *nearest*** (2×2 píxeis) em vez de bilinear a 1/4 res: 3 loads em vez de 12 + 9 lerps por píxel | `brightPass`/`tonemap` | **−7 %** adicional; visualmente indistinguível (ver `out/stills/bloom-ab.jpg`) |
| **Amostragem única para triângulos sub-pixel** (1 amostra no centróide) | `rasterTri` | 154 tris/frame; evita setup de loop |

### Resultado final (A/B intercalado, 10 threads)

| Cenário | Antes (base) | Depois (final) | Ganho |
|---|---|---|---|
| 270×480, 8 000 frames (7 rondas) | min **0,731 ms** · mediana 0,828 ms | min **0,594 ms** · mediana 0,692 ms | **−18,7 %** (min) · −16,4 % (mediana) |
| 1080×1920, 150 frames (4 rondas) | min **16,13 ms** | min **13,26 ms** | **−17,8 %** |
| 1080×1920, 300 frames (medição única) | 13,21 ms (75,7 fps) | **9,64 ms (103,7 fps)** | −27 % |
| Sustentado 270×480, 200 000 frames | — | **184,5 s · 0,922 ms/frame · 1 084 fps** | (máquina com carga externa ~6–7) |

> Nota: as medições desta ronda foram feitas com a máquina carregada por aplicações externas (load average 5–11), por isso os valores absolutos são mais altos que os da tabela original (0,61 ms em repouso); o que conta é o A/B aos pares, sempre na mesma ronda. Checksum final: `74ead35a25749ef0` (3 000 frames) e `5f91ec7e20b6fb00` (200 000 frames), **iguais com 1 e 10 threads**.

### Experiências que não compensaram (registadas)

- **Framebuffer planar** (R, G, B em buffers separados) para ajudar o vectorizer: 0,581 → 0,644 ms (**pior**; o interleaved já servia bem o cache e o planar aumentou a pressão sobre 3 streams). Revertido.
- **Bucket sort sozinho** sem as restantes mudanças: dentro do ruído.

Ficheiros: `out/dsa-ab.txt` (dados brutos do A/B), `out/bench-dsa-*.json`, `out/dsa-steps/` (fontes intermédias), `out/stills/bloom-ab.jpg` (comparação visual do bloom). Opção nova: `--profile` mostra o perfil por passagem.

## Vídeo de 9 horas — `out/cidade-9h.mp4`

O benchmark em bruto não guarda imagem; com `--raw` os frames RGB24 seguem em pipe para o ffmpeg:

```bash
./city_bench --w 270 --h 480 --frames 1000000 --raw --quiet 2> out/video-9h.log | \
  ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 270x480 -r 30 -i - \
    -vf "scale=out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 27 -g 60 -movflags +faststart out/cidade-9h.mp4
```

| | |
|---|---|
| Duração | **33 333,333 s = 9 h 15 min 33 s** (1 000 000 frames a 30 fps = 55,56 loops do filme de 10 min) |
| Imagem | 270×480 · H.264 yuv420p BT.709 · CRF 27, preset veryfast · keyframe a cada 2 s |
| Ficheiro | **1 159 146 624 bytes (1,16 GB)** · 278 kbps |
| Tempo de produção | **1 759,8 s = 29 min 20 s** de ponta a ponta (render 1,76 ms/frame + encode em simultâneo → 568 fps efetivos; o encode acrescenta ~49 % ao tempo do benchmark em bruto) |
| Checksum | `ec3a4901ab3fee80` — **igual ao do benchmark em bruto** → frames bit-a-bit idênticos |

Prévia curta do mesmo pipeline: `out/preview-cpp-60s.mp4` (60 s, 1,33 MB).

## Limitações

- Sombreado simplificado (sem PBR/reflexos, sem o texto dos letreiros nem os meta-humanos 3D).
- Câmara fixa no enquadramento “avenida” (o filme WebGL tem 6 enquadramentos por corte).
- O benchmark oficial corre a 270×480 para caber em ~10 min; a tabela por resolução dá a medição
  real em 540×960 e 1080×1920 e a extrapolação linear para 1 000 000 de frames.
