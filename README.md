# CIDADE AURUM — filmes procedurais (three.js + C++)

Coleção de projetos que fazem **filmes inteiramente por código**: cada frame é função pura do tempo (`t`),
sem atores, sem footage, sem GPU dedicada — e com exportação determinística para MP4.

| Projeto | O que é | Tecnologia | Vídeo pré-feito no repo |
|---|---|---|---|
| [`city-cpp/`](city-cpp/) | Renderizador software nativo da avenida **CIDADE AURUM** + benchmarks + **filme de ação de 3 h** | C++17, zero dependências | `out/preview-cpp.mp4` (3 s), `out/preview-cpp-60s.mp4` (60 s), stills e folhas de contacto |
| [`three-city/`](three-city/) | **CIDADE AURUM** (10 min): 5 capítulos, 200 planos de 3 s, 70 meta-humanos procedurais, chuva, cinema AURUM | three.js + Vite + Playwright + ffmpeg | `out/previa-45s.mp4`, `out/cidade-sheet.jpg`, `out/stills/` |
| [`three-movie/`](three-movie/) | Curta **AURUM** (12 s): 4 planos de 3 s em loop (moeda, Saturno, HUD, título) | three.js + bloom | `out/filme.mp4`, `out/filme-sheet.jpg`, `out/stills/` |
| [`three-anim/`](three-anim/) | Projeto-base de animação three.js com exportador MP4 | three.js + Vite | `out/animacao.mp4` |
| [`estilo/`](estilo/) | **Análise de estilo** de 3 vídeos de referência (cor, luz, movimento, ritmo, padrões) + scripts de medição | Python + OpenCV | `estilo.md`, `analise*.py`, `analise*.json` |
| [`roteiros/`](roteiros/) | **ASCENDENTE** — roteiro de longa-metragem de **3 horas** (3 dias, 9 movimentos de 20 min) num spa de montanha de astrologia e tarot, com o movimento de câmara “entrar no ator” (6 travessias) | guião + notas de realização | [`ROTEIRO-MONTANHA-SPA.md`](roteiros/ROTEIRO-MONTANHA-SPA.md) |

## Destaques numéricos (Apple M4, 10 núcleos)

**Renderer C++ (`city-cpp/`)** — rasterizador software com z-buffer, sprites aditivos, bloom e ACES:

| | |
|---|---|
| 270×480, 10 threads | **0,52–0,59 ms/frame** (≈1 700–1 900 fps em rajada) |
| 1080×1920, 10 threads | ≈ 5–6 ms/frame em repouso (≈ 150–155 fps) |
| Benchmark de **1 000 000 frames** (270×480) | **1 181,7 s = 19 min 42 s** · 1,18 ms/frame · 846 fps sustentados |
| Otimização com DSA (counting sort por banda, LOD, fast-path flat, tiras planas, bloom ½ res nearest) | **−16 a −19 %** (270×480) e **−18 a −27 %** (1080×1920) em A/B intercalado, checksum idêntico |
| Vídeo de **9 h 15 min** (270×480, 1 M frames) | 29 min 20 s de ponta a ponta · 1,16 GB |
| Filme de ação de **3 h** (`AURUM: ÚLTIMA HORA`, 324 000 frames) | **9 min 43 s** de ponta a ponta · 981 MB |

**CIADE AURUM em three.js (`three-city/`)** — 1080×1920, 30 fps, 600 s, 200 planos de 3 s, 70 pessoas, 12 carros, chuva:
312,5 MB · H.264 CRF 17 · exportado com Chrome headless (GPU Metal) + ffmpeg.

## Estrutura do repositório

```
cidade-aurum/
├── README.md · LICENSE (MIT) · .gitignore · cidade-aurum.code-workspace
├── .vscode/             tarefas (build, benchmarks, exports), launch (lldb), extensões, settings
├── estilo/              análise de estilo (estilo.md + scripts + dados)
├── roteiros/            roteiros: ASCENDENTE (longa de 3 h) + ASCENDENTE-DIALOGOS.md (158 falas com timecodes)
├── audio/               diálogos (dialogos.py), pipeline TTS+Handy (gerar_audios.py), verificacao.json, SRT
├── three-anim/          base three.js → MP4
├── three-movie/         curta AURUM (12 s)
├── three-city/          CIDADE AURUM (10 min, WebGL)
└── city-cpp/            renderer C++ (benchmark, DSA, ação 3 h) + ROTEIRO-3H.md
```

## Começar

Pré-requisitos: **Node 20+** (npm), **Google Chrome**, **ffmpeg/ffprobe**, **clang++** (macOS/Linux) para o C++.

```bash
# C++ renderer
cd city-cpp && make
./city_bench --w 270 --h 480 --frames 20000                 # benchmark curto (~12 s)
./city_bench --action --w 540 --h 960 --at 1050.5 --ppm x.ppm  # still da explosão das 17:30
# filme de ação de 3 h (~10 min num M4; ver README de city-cpp para o comando completo com ffmpeg)

# three-city (10 min)
cd three-city && npm install && npm run dev                 # preview em tempo real
npm run export                                              # → out/cidade.mp4 (1080×1920, 30 fps)

# three-movie (12 s)
cd three-movie && npm install && npm run dev && npm run export
```

### No VS Code

Abre a pasta `cidade-aurum` (ou o ficheiro `cidade-aurum.code-workspace`).
`Terminal → Run Task…` lista tarefas prontas:

- **C++: compilar renderer** · **C++: benchmark curto (20k frames)** · **C++: benchmark 1 000 000 frames**
- **C++: still de ação (explosão 17:30)** · **C++: still de ação (clímax 158:30)**
- **three-city: instalar dependências / preview / exportar**
- **three-movie: instalar dependências / preview / exportar**
- **three-anim: instalar dependências / preview / exportar**

`F5` com a extensão **CodeLLDB** depura o renderer C++ (configurações em `.vscode/launch.json`).

### Publicar no GitHub (a partir do VS Code)

1. Abre a pasta `cidade-aurum` no VS Code.
2. Ícone **Source Control** (Ctrl+Shift+G) → **Publish to GitHub**.
3. Inicia sessão no GitHub quando pedido e escolhe **“cidade-aurum”** → **Publish to GitHub public repository**.

O commit inicial já está feito (branch `main`). Alternativa por terminal: `gh auth login` e depois
`gh repo create cidade-aurum --public --source=. --remote=origin --push`.

## Vídeos grandes (não incluídos no git)

Para manter o repositório leve, os ficheiros grandes não são versionados (ver `.gitignore`) e podem ser
regenerados com os comandos de cada README:

| Ficheiro | Tamanho | Como gerar |
|---|---|---|
| `city-cpp/out/acao-3h.mp4` (3:00:00) | 981 MB | `city-cpp/README.md` § “AURUM: ÚLTIMA HORA” |
| `city-cpp/out/cidade-9h.mp4` (9:15:33) | 1,16 GB | `city-cpp/README.md` § “Vídeo de 9 horas” |
| `three-city/out/cidade.mp4` (10:00) | 312 MB | `cd three-city && npm run export` |
| `three-city/out/cidade-sheet.jpg` | 1 MB | já incluído |

## Licença

Código e documentação sob licença **MIT** — vê [`LICENSE`](LICENSE). Podes usar, modificar, publicar e
vender, mantendo o aviso de copyright.

## Créditos

- [three.js](https://threejs.org/) (MIT) — `RoomEnvironment`, pós-processamento (EffectComposer, UnrealBloomPass, OutputPass), `GLTFLoader`.
- [Vite](https://vite.dev/) (MIT) · [Playwright](https://playwright.dev/) (Apache-2.0) · [ffmpeg](https://ffmpeg.org/).
- Os personagens GLB de exemplo do three.js (*Xbot*, *Soldier*, *Michelle* — Mixamo/Adobe) **não** estão incluídos; o filme usa exclusivamente os meta-humanos procedurais de `three-city/src/metahuman.js`.
- A análise em `estilo/` foi feita sobre três vídeos de referência de terceiros; os vídeos originais não são redistribuídos — apenas as medições e imagens derivadas.
