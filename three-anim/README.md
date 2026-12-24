# Three Anim 🎬

Estúdio mínimo para criar animações em **three.js** e exportá-las para **MP4** (ou GIF, WebM, ProRes) com **ffmpeg**.

A cena é renderizada **frame a frame** no Chrome headless (com GPU/WebGL por Metal no Mac), portanto o vídeo sai perfeito, sem frames perdidos nem variação de velocidade, independentemente do desempenho do computador.

## Requisitos (já instalados nesta máquina)

| Ferramenta | Versão | Nota |
|---|---|---|
| Node.js | 24.x | via nvm |
| pnpm / bun | — | opcionais |
| ffmpeg + ffprobe | 9.x | Homebrew (`/opt/homebrew/bin/ffmpeg`) com `libx264`, `libx265`, `vp9`, `prores_ks`, `aac` |
| Google Chrome | 159 | usado pelo exportador (não é preciso descarregar Chromium) |

## Uso rápido

```bash
cd ~/three-anim

pnpm dev          # preview em tempo real → http://localhost:5173
pnpm export       # gera out/animacao.mp4 (1920x1080, 30 fps, H.264)
```

O vídeo de exemplo já está em `out/animacao.mp4` (8 s, loop perfeito).

## Exportar

```bash
pnpm export                                   # Full HD 30 fps, H.264, 8 s → out/animacao.mp4
pnpm export -- --width 3840 --height 2160     # 4K
pnpm export -- --fps 60                       # 60 fps
pnpm export -- --duration 12                  # outra duração (o loop adapta-se)
pnpm export -- --codec prores --out out/master.mov   # master com alpha/10-bit p/ edição
pnpm export -- --codec h265 --out out/h265.mp4       # HEVC (ficheiro menor)
pnpm export -- --codec vp9  --out out/anim.webm      # WebM VP9
pnpm export -- --codec gif  --width 960 --height 540 --fps 24 --out out/anim.gif
pnpm export -- --audio public/trilha.mp3      # junta uma faixa de áudio (AAC)
pnpm export -- --frames-dir frames            # guarda os PNGs em vez de os apagar
pnpm export -- --preset fast                  # testes rápidos (menor compressão)
pnpm export -- --help                         # todas as opções
```

| Codec | Saída | Qualidade padrão | Para quê |
|---|---|---|---|
| `h264` | `.mp4` (yuv420p, bt709, faststart) | `--crf 16` | Instagram, YouTube, WhatsApp, web |
| `h265` | `.mp4` (hvc1) | `--crf 18` | ficheiros mais pequenos |
| `vp9` | `.webm` | `--crf 24` | web aberta |
| `prores` | `.mov` (ProRes 4444) | `--crf 3` | master para Premiere/DaVinci/Final Cut |
| `gif` | `.gif` | — | GIF animado em loop |

> `--width` e `--height` têm de ser pares para h264/h265/vp9 (exigência do formato yuv420p).

## Como funciona

```
src/main.js         A cena three.js + a função update(t)
scripts/render.mjs  Exportador: Vite → Chrome headless → PNGs → ffmpeg
index.html          Página do preview
out/                Vídeos exportados
public/             Os teus assets (áudio, texturas, modelos…)
```

1. `scripts/render.mjs` arranca o Vite e abre `src/main.js` no Chrome headless em modo `?export=1`, com o tamanho e fps pedidos.
2. `main.js` expõe `window.__anim.captureAt(t)`, que posiciona a cena no instante `t` e devolve o frame como PNG.
3. O exportador percorre `t = 0, 1/fps, 2/fps, …` e guarda os PNGs numa pasta temporária.
4. O `ffmpeg` junta os frames num vídeo (`-framerate fps -i frame_%05d.png …`), com cor BT.709 e `+faststart` para tocar logo na web.

### A regra de ouro: animação determinística

Em `src/main.js`, **tudo tem de ser função de `t`** (segundos) — sem `Date.now()`, `Math.random()`, `requestAnimationFrame` nem física com acumulador dentro de `update(t)`. Assim o frame 137 é sempre igual, e podes interromper e retomar a exportação.

O exemplo usa velocidades múltiplas inteiras de `2π / duração`, por isso o último frame liga-se perfeitamente ao primeiro (loop).

### Criar a tua animação

Edita `update(t)` e a secção "Objetos" em `src/main.js`. Para adicionar um objeto:

```js
const cubo = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshPhysicalMaterial({ color: 0x7cf5c4, metalness: 0.9, roughness: 0.2 }),
);
cubo.castShadow = true;
scene.add(cubo);

// dentro de update(t):
const a = (t / CONFIG.duration) * Math.PI * 2;
cubo.rotation.set(a, a * 2, 0);
cubo.position.y = 1.5 + Math.sin(a * 2) * 0.4;
```

Para mudar a duração, tamanho ou fps padrão, altera `CONFIG` no topo de `src/main.js` (a CLI sobrescreve).

### Carregar modelos, texturas, áudio ou fontes

Coloca os ficheiros em `public/` e referencia-os com caminho absoluto (`/modelo.glb`). Se o carregamento for assíncrono, **espera antes de marcar `ready`**: move o bloco `if (EXPORT) { window.__anim = … }` para dentro do callback de carregamento (ex.: `loader.load('/modelo.glb', () => { … })`), garantindo que `window.__anim.ready = true` só é definido quando tudo estiver pronto.

### Notas úteis

- **Alpha/transparência:** para vídeo com canal alfa usa `--codec prores` (`.mov`, ProRes 4444) e `renderer` com `alpha: true` e `scene.background = null`. MP4/H.264 não suporta transparência.
- **Desempenho:** neste Mac (Apple M4) 240 frames a 1080p renderizam em ~10 s; a codificação H.264 acrescenta ~4 s. O gargalo costuma ser o `crf`/`preset`, não a cena.
- **Fontes de vídeo:** o Chrome é detetado automaticamente; se usares outro browser, passa `--chrome "/caminho/do/chrome"` ou define `CHROME_PATH`.
- **Sem áudio no vídeo?** O `--audio` aceita mp3, wav, m4a, aac, etc.

## Atalhos npm equivalentes

```bash
pnpm export:low    # 1280x720, 30 fps → out/animacao.mp4
pnpm export:gif    # 960x540, 24 fps → out/animacao.gif
```
