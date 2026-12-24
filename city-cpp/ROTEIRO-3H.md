# AURUM: ÚLTIMA HORA — roteiro de 3 horas (ação)

> **Logline:** Durante três horas, uma avenida é o campo de batalha: um táxi amarelo fora de controlo, o fogo que se espalha, a polícia em sirene, uma tempestade e, no fim, o amanhecer. Ninguém fala. A cidade é o protagonista.
>
> **Formato:** 3 h (10 800 s = 324 000 frames · 30 fps) · 270×480 · animação procedural estilizada (renderer C++, estética navy + ciano + ouro + magenta) · **7 enquadramentos**, corte a cada **3,000 s** (3 600 planos) · 3 atos · 9 sequências de 20 min.

---

## 1. Elenco

| Papel | Quem é | Como se manifesta |
|---|---|---|
| **A Cidade** | a avenida, os 27 edifícios, os néons, os candeeiros, as 70 pessoas | presença constante; o seu estado de luz conta a história |
| **Táxi 07** | carro amarelo em fuga, sempre em excesso de velocidade | um dos 4 *speeders* (15–18,5 u/s × fator de intensidade), atravessa a avenida em loop |
| **Os Perseguidores** | 3 carros (preto, vermelho, creme) | os outros *speeders*, alternam sentido e faixa |
| **A Polícia** | giroflex vermelho/azul a ~6 Hz | 3 unidades em (−4,6; 3,3; −24), (4,6; 3,3; −58), (−4,6; 3,3; −92) |
| **O Fogo** | ~60 explosões + destroços em chamas | bola de fogo (3 sprites), onda de choque no asfalto, 10 estilhaços, destroços a arder 15–25 s com poça de luz |
| **A Tempestade** | chuva (até 1,0), 20 relâmpagos, apagões | flashes azul-branco, raios verticais no céu, néons a piscar a 12 Hz |
| **Os Transeuntes** | 70 pessoas | fogem mais depressa quando a intensidade sobe (`f(t) = 1 + 1,7·I(t)`) |

## 2. Estrutura — 3 atos, 9 sequências

| Ato | Seq. | Título | Tempo | Céu / clima | Função dramática |
|---|---|---|---|---|---|
| **I — A AMEAÇA** | 1 | **A Avenida** | 00:00–20:00 | Pôr-do-sol → noite estrelada | Apresentação: vida normal, Táxi 07 passa o vermelho, 1.ª explosão (17:30) |
| | 2 | **O Cerco** | 20:00–40:00 | Noite; chuva começa em 35:00 | Giroflex, 1.º apagão (27:00), cadeia de explosões (31:00), a chuva chega |
| | 3 | **A Fuga** | 40:00–60:00 | Noite de chuva | Perseguição contínua, explosões a cada ~2 min, clímax do ato em **59:00** |
| **II — A CAÇADA** | 4 | **Meia-Noite** | 60:00–80:00 | Noite de chuva fraca | Gato-e-rato: carros rápidos, explosões espaçadas, sirenes |
| | 5 | **O Cinema** | 80:00–100:00 | Noite | A marquise AURUM: explosão em frente ao cinema às **95:00** (6,0; −20) |
| | 6 | **Tempestade** | 100:00–120:00 | Tempestade: chuva 1,0, 20 relâmpagos, apagão geral | Caos máximo; **119:36** explosão-relâmpago, silêncio súbito |
| **III — O AMANHECER** | 7 | **Contagem** | 120:00–140:00 | A chuva pára (124:40); índigo → rosa-violeta | Calma tensa, o Táxi 07 regressa, o céu prepara-se |
| | 8 | **Confronto** | 140:00–160:00 | Amanhecer dourado | Perseguição + explosões a cada ~78 s; **clímax 158:30** |
| | 9 | **Aurora** | 160:00–180:00 | Manhã de ouro; fade para ouro-creme em 179:00–179:54 | Consequência: só destroços a arder, a cidade acalma, o dia nasce |

## 3. Beat sheet (timecodes implementados)

| Tempo | Seq. | Beat | No ecrã | No renderer |
|---|---|---|---|---|
| 00:00 | 1 | Abertura | Fade-in do negro; pôr-do-sol rosa/laranja sobre a avenida | `fadeIn = smoothstep(0, 1.8 s)`; keyframes 0–130 s |
| 00:02 | 1 | A cidade acende-se | Néons, janelas e candeeiros a 100 %; trânsito normal no semáforo de 15 s | estado de luz (tabela §4) |
| 12:00 | 1 | Táxi 07 | Carro amarelo a rasgar a avenida em contramão de velocidade | speeders + intensidade a subir (I≈0,12) |
| 17:30 | 1 | 1.ª explosão | Bola de fogo na faixa central (x=2,0; z=−12); destroços ficam a arder ~19 s | `EXPLS`: 1050, S=1,0 |
| 21:00–28:00 | 2 | Cerco policial | Giroflex vermelho/azul nas três unidades | `STROBE_WIN` (1260–1680) |
| 27:00–29:00 | 2 | 1.º apagão | Luzes a piscar a 12 Hz; néons a 8–100 % | `POWER_WIN` (1620–1740), `actionPower` |
| 31:00 | 2 | Cadeia de explosões | Três explosões em 18 s (x=−2,4; 2,6; 2,9) | `EXPLS`: 1860, 1868, 1878 |
| 35:00 | 2 | Chega a chuva | Chuva 0 → 0,6 → 0,85; asfalto molhado, reflexos, guarda-chuvas | keyframes 2080–2900 (rain), `umbOn = rain > 0,32` |
| 40:00–60:00 | 3 | **A Fuga** | Perseguição (carros ignoram o vermelho, vmax ×1,4) + explosões a cada ~125 s | `CHASE_WIN` (2400–3600); `CARS_CHASE` |
| 59:00 | 3 | Clímax do Ato I | Explosão grande (0,6; −14), S=2,2; ecrã em flash | `EXPLS`: 3540 |
| 60:00–80:00 | 4 | Meia-Noite | Gato-e-rato: perseguição 62:00–79:00, giroflex 63:00–78:20, explosões ~170 s | `CHASE_WIN` (3720–4740); `EXPLS` 3780–4700 |
| 83:00 / 87:20 / 92:00 | 5 | Escaramuças | Explosões na avenida (x≈−2,9; 2,8; −3,0) | `EXPLS` |
| 95:00 | 5 | **Explosão no cinema** | Em frente à marquise AURUM (6,0; −20), S=1,9; giroflex 95:00–98:20 | `EXPLS`: 5700 |
| 100:00–120:00 | 6 | **Tempestade** | Chuva 1,0, céu fechado, ~20 relâmpagos, apagão geral, explosões a cada ~112 s | keyframes 6100–7150; `LIGHTNINGS` 6060–7150; `POWER_WIN` 6060–7200 |
| 119:36 | 6 | Explosão-relâmpago | S=2,4 no centro da avenida + relâmpago final (7168) | `EXPLS`: 7176; `LIGHTNINGS` 7168 |
| 120:00–124:40 | 7 | Silêncio | A tempestade acalma; a chuva pára (rain → 0,08 → 0) | keyframes 7200–8050 |
| 124:00–137:00 | 7 | Rastos | 4 explosões isoladas (2,8;−36), (−2,8;−12), (2,6;−52), (−2,7;−24) | `EXPLS` 7440, 7660, 7940, 8220 |
| 134:10 | 7 | Céu violeta | Índigo → rosa-violeta no horizonte | keyframes 7480–8480 |
| 140:00–160:00 | 8 | **Confronto** | Perseguição total + giroflex + explosões a cada ~78 s; amanhecer dourado | `CHASE_WIN` 8400–9600; `STROBE_WIN` 8460–9540 |
| 158:30 | 8 | **Clímax** | A maior explosão do filme (0,8; −16), S=2,6, contra o céu de ouro | `EXPLS`: 9510 |
| 160:00–180:00 | 9 | **Aurora** | Sem novas explosões: destroços a arder apagam-se (até ~159:40 já só restam os últimos); manhã de ouro; menos néons, mais luz natural | keyframes 9600–10800; `SPEEDINT` acalma |
| 179:00–179:54 | 9 | Fecho | Fade lento para ouro-creme (1,0; 0,84; 0,58) | `fade = smoothstep(10740, 10794, t)` |

## 4. Arco de luz (keyframes do estado)

| t (s) | Céu topo / meio / horizonte | Névoa | Néon | Janelas | Chuva | Estrelas | Candeeiros | Molhado |
|---|---|---|---|---|---|---|---|---|
| 0 | `#1A1E4C` / `#6A3F72` / `#FF9C58` | `#3B2A4C` | 0,72 | 0,75 | 0 | 0,35 | 0,55 | 0,05 |
| 130 | `#050A20` / `#0A1334` / `#18265A` | `#0B1228` | 1,00 | 1,00 | 0 | 1,00 | 1,00 | 0,38 |
| 2200 | `#040811` / `#091120` / `#14203A` | `#0D1626` | 1,05 | 1,05 | 0,60 | 0,12 | 1,10 | 1,00 |
| 6100–7150 | `#03060E` / `#070D1A` / `#0E1828` | `#0A101C` | 1,05 | 1,05 | 1,00 | 0,05 | 1,15 | 1,00 |
| 7480 | `#0A1230` / `#2A2A5C` / `#B2546C` | `#2A2444` | 0,85 | 0,85 | 0,08 | 0,35 | 0,80 | 0,80 |
| 8480 | `#182A5C` / `#7A4A6A` / `#FFB262` | `#4A3550` | 0,55 | 0,60 | 0 | 0,10 | 0,50 | 0,50 |
| 9600 | `#2A3A70` / `#C07A58` / `#FFD28A` | `#6A5248` | 0,32 | 0,42 | 0 | 0,03 | 0,32 | 0,42 |
| 10440–10800 | `#3A4C86` / `#E0A070` / `#FFE0A8` | `#8A6A58` | 0,22 | 0,32 | 0 | 0 | 0,22 | 0,38 |

**Curva de intensidade I(t)** (para tremor de câmara, velocidade dos carros e fuga das pessoas): 0,04 (0 s) → 0,5 (17:10) → 0,14 → 0,55 (30:40) → 0,22 → 0,42 (39:40) → 0,7 → **0,95 (59:00)** → 0,55 → 0,42 → 0,8 (94:50) → 0,42 → 0,6 → 0,78 → **0,95 (119:36)** → 0,22 → 0,1 (126:40) → 0,16 → 0,45 → 0,8 → **1,0 (158:30)** → 0,3 → 0,12 → 0,05 (174:00) → 0,03 (180:00).
Shake da câmara: `0,012 + 0,1·I(t) + Σ 0,06·S·e^(−Δt/0,3)` (ondas de choque das explosões recentes, até 1,2 s).

## 5. Enquadramentos (7) e mixagem por sequência

| ID | Nome | Posição (x,y,z) | Olha para | FOV | Uso |
|---|---|---|---|---|---|
| 0 | Avenida | (0; 2,9; 14,2) | (0; 2,3; −42) | 40° | plano geral do eixo |
| 1 | Rasteira | (−0,4; 0,55; 10,8) | (0,2; 1,7; −22) | 44° | carros e explosões ao nível do asfalto |
| 2 | Passeio direito | (4,45; 1,6; 10,2) | (−1,6; 1,8; −18) | 44° | diagonal sobre a avenida |
| 3 | Cinema | (−1,9; 1,25; −3,4) | (8,3; 5,2; −18,8) | 44° | marquise AURUM |
| 4 | Grua | (0,9; 7,4; 16,5) | (0; 1,4; −32) | 42° | visão alta do caos |
| 5 | Passadeira | (3,95; 1,32; 11,7) | (−3,7; 0,85; 5,2) | 40° | peões em fuga |
| 6 | Rasteira junto à faixa | (2,7; 0,95; 8,6) | (−0,8; 1,5; −16) | 46° | Táxi 07 a passar perto |

Cada sequência tem um ciclo de 16 planos (48 s) que se repete com pequenas variações (par/ímpar: ±0,45 u em x, +0,12 u em y, desvio do alvo) — ex.: Seq 3 (A Fuga) `[1,4,0,6,2,1,4,0,1,5,4,2,1,0,6,4]`; Seq 6 (Tempestade) `[1,4,0,2,1,6,4,1,0,2,4,1,5,0,4,2]`; Seq 8 (Confronto) `[1,6,4,0,1,2,6,4,1,0,6,2,4,1,0,6]`; Seq 9 (Aurora) `[0,4,0,5,2,0,4,2,0,5,0,4,2,0,3,0]`.

## 6. Ficha técnica do render

- `./city_bench --action --w 270 --h 480 --frames 324000 --raw --quiet | ffmpeg … out/acao-3h.mp4`
- **Ficheiro:** `out/acao-3h.mp4` — **981,1 MB** (981 091 731 bytes) · 727 kbps · H.264 High yuv420p BT.709 · CRF 27 veryfast · keyframe a cada 2 s
- **Duração:** 10 800,000 s = **3:00:00** · 324 000 frames · 30 fps
- **Produção:** **583,4 s = 9 min 43 s** de ponta a ponta (render 1,80 ms/frame + encode em paralelo → 555 fps efetivos; checksum `baf96a6714029280`)
- Contacto: `out/acao-sheet.jpg` (12 frames, um a cada 15 min) · stills em `out/stills-acao/`
- Determinístico: tudo é função pura de `t`; checksum do dump de 20 000 frames: `fb5480fdebcd1f00`.
