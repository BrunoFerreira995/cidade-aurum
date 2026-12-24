#!/usr/bin/env python3
"""ASCENDENTE — gera os áudios dos diálogos (TTS macOS `say`), valida-os com Whisper (whisper.cpp),
constrói a faixa de 3 h, legendas SRT, MP4 com voz e o guião Markdown com os diálogos.

    python3 audio/gerar_audios.py            # tudo (TTS + Whisper + faixa + srt + docs)
    python3 audio/gerar_audios.py --tts      # só TTS
    python3 audio/gerar_audios.py --whisper  # só Whisper (sobre WAVs existentes)
    python3 audio/gerar_audios.py --doc      # só guião + srt + relatório (a partir de verificacao.json)
"""
import json, os, re, subprocess, sys, unicodedata, wave, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent            # repo root
AUD = Path(__file__).resolve().parent                    # audio/
sys.path.insert(0, str(AUD))
from dialogos import DIALOGOS, VOZES

TMP = AUD / "tmp"; LINES = AUD / "lines"; TMP.mkdir(exist_ok=True); LINES.mkdir(exist_ok=True)
MODEL = AUD / "models" / "ggml-small.bin"
HANDY = "/Applications/Handy.app/Contents/MacOS/handy"
HANDY_MODEL = "handy-computer/whisper-medium-gguf/whisper-medium-Q8_0.gguf"
LINES16 = AUD / "lines16"
SR = 44100
DUR = 10800.0

def run(cmd, **kw):
    return subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, **kw)

def wav_dur(p):
    with wave.open(str(p), "rb") as w: return w.getnframes() / w.getframerate()

def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def wer(ref, hyp):
    r, h = norm(ref).split(), norm(hyp).split()
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]
            d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev = cur
    return d[len(h)], len(r)

def tc(t, sep=","):
    t = max(0.0, t); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{int(s):02d}{sep}{int(round((s - int(s)) * 1000)):03d}" if sep == "," else f"{h:02d}:{m:02d}:{int(s):02d}"

def build_timings(durs=None):
    """Devolve lista de dicts [t, end, who, text, note, dur, (trans, wer, wer_pct)] sem sobreposições."""
    out = []; prev_end = -1.0
    for k, (t, who, text, note) in enumerate(DIALOGOS):
        t = float(t)
        if prev_end >= 0 and t < prev_end + 0.15: t = prev_end + 0.15   # empurra se houver sobreposição
        d = durs[k] if durs else 0.0
        out.append(dict(i=k, t=round(t, 3), end=round(t + d, 3), who=who, text=text, note=note, dur=round(d, 3)))
        prev_end = t + d
    return out

# ───────────────────────────── 1) TTS ─────────────────────────────
def do_tts():
    durs = []
    for k, (t, who, text, note) in enumerate(DIALOGOS):
        voice, rate = VOZES[who]
        aiff = TMP / f"l{k:03d}.aiff"; wav = LINES / f"l{k:03d}.wav"
        if not wav.exists():
            r = run(["say", "-v", voice, "-r", str(rate), "-o", str(aiff), text])
            if r.returncode != 0: raise SystemExit(f"say falhou em {k}: {r.stderr}")
            r = run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(aiff), "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", str(wav)])
            aiff.unlink(missing_ok=True)
            if r.returncode != 0: raise SystemExit(f"ffmpeg falhou em {k}: {r.stderr}")
        durs.append(wav_dur(wav))
        if (k + 1) % 20 == 0: print(f"  TTS {k + 1}/{len(DIALOGOS)}", flush=True)
    tim = build_timings(durs)
    json.dump(tim, open(AUD / "timings.json", "w"), ensure_ascii=False, indent=1)
    shifts = sum(1 for k, d in enumerate(tim) if abs(d["t"] - DIALOGOS[k][0]) > 0.01)
    print(f"TTS: {len(DIALOGOS)} falas · duração total {sum(d['dur'] for d in tim):.0f}s · {shifts} ajustes de sobreposição · última termina em {tim[-1]['end']:.1f}s ({tc(tim[-1]['end'])})")
    return tim

# ───────────────────────────── 2) transcrição/validação (Handy CLI ou whisper-cli) ─────────────────────────────
from concurrent.futures import ThreadPoolExecutor

def _handy_one(k):
    wav = LINES16 / f"l{k:03d}.wav"
    r = run([HANDY, "--transcribe-file", str(wav), "--model", HANDY_MODEL, "--json"])
    txt = ""
    try: txt = (json.loads(r.stdout.strip().splitlines()[-1]).get("text") or "").strip()
    except Exception:
        for line in r.stdout.splitlines():
            if line.strip().startswith("{"):
                try: txt = (json.loads(line).get("text") or "").strip()
                except Exception: pass
    return k, txt

def _whispercpp_one(k):
    wav = LINES / f"l{k:03d}.wav"; outbase = TMP / f"w{k:03d}"
    run(["whisper-cli", "-m", str(MODEL), "-f", str(wav), "-l", "pt", "-otxt", "-of", str(outbase), "-nt", "-np", "-t", "8"])
    p = Path(str(outbase) + ".txt"); txt = p.read_text(encoding="utf-8", errors="ignore").strip() if p.exists() else ""
    p.unlink(missing_ok=True); return k, txt

def do_whisper(tim, engine="handy"):
    cache_f = AUD / f"{engine}_cache.json"
    cache = json.load(open(cache_f)) if cache_f.exists() else {}
    todo = [k for k, d in enumerate(tim) if not (str(k) in cache and cache[str(k)].get("dur") == d["dur"])]
    print(f"transcrição com {'Handy CLI (whisper-medium, Metal)' if engine == 'handy' else 'whisper-cli (ggml-small)'}: {len(todo)} falas a processar", flush=True)
    if todo:
        fn = _handy_one if engine == "handy" else _whispercpp_one
        done = 0
        with ThreadPoolExecutor(max_workers=3 if engine == "handy" else 1) as ex:
            for k, txt in ex.map(fn, todo):
                err, nref = wer(tim[k]["text"], txt)
                cache[str(k)] = dict(trans=txt, wer_err=err, wer_n=nref, wer_pct=round(100.0 * err / max(1, nref), 1), exact=(norm(txt) == norm(tim[k]["text"])), dur=tim[k]["dur"])
                done += 1
                if done % 10 == 0 or done == len(todo):
                    cache_f.write_text(json.dumps(cache, ensure_ascii=False, indent=1)); print(f"  {engine}: {done}/{len(todo)}", flush=True)
    for k, d in enumerate(tim): d.update(cache[str(k)])
    cache_f.write_text(json.dumps(cache, ensure_ascii=False, indent=1))
    json.dump(tim, open(AUD / "verificacao.json", "w"), ensure_ascii=False, indent=1)
    tot_e = sum(d["wer_err"] for d in tim); tot_n = sum(d["wer_n"] for d in tim); ex = sum(d["exact"] for d in tim)
    print(f"{engine}: {len(tim)} falas · WER global {100.0 * tot_e / max(1, tot_n):.1f}% · {ex}/{len(tim)} transcrições exactas (após normalização)")
    return tim

# ───────────────────────────── 3) faixa completa + SRT + MP4 ─────────────────────────────
def do_track(tim):
    full = AUD / "dialogos-full.wav"
    with wave.open(str(full), "wb") as out:
        out.setnchannels(1); out.setsampwidth(2); out.setframerate(SR)
        pos = 0
        for d in tim:
            start = int(d["t"] * SR)
            if start > pos: out.writeframes(b"\x00\x00" * (start - pos)); pos = start
            with wave.open(str(LINES / f"l{d['i']:03d}.wav"), "rb") as w: frames = w.readframes(w.getnframes())
            out.writeframes(frames); pos += len(frames) // 2
        total = int(DUR * SR)
        if total > pos: out.writeframes(b"\x00\x00" * (total - pos))
    print(f"faixa: {tc(DUR)} · {full.stat().st_size / 1048576:.0f} MB")
    # MP3 (para ouvir/partilhar)
    mp3 = ROOT / "out" / "ascendente-dialogos.mp3"; mp3.parent.mkdir(exist_ok=True)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(full), "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "96k", "-metadata", "title=ASCENDENTE — diálogos", "-metadata", "artist=Bruno Ferreira Pedraça", str(mp3)])
    # MP4 com voz (copia o vídeo, acrescenta AAC)
    vid = ROOT / "out" / "ascendente-3h.mp4"; mp4 = ROOT / "out" / "ascendente-3h-com-voz.mp4"
    if vid.exists():
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(vid), "-i", str(full), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "112k", "-ac", "2", "-ar", "44100", "-shortest", "-movflags", "+faststart", str(mp4)])
    full.unlink(missing_ok=True)
    for p in (mp3, mp4):
        if p.exists(): print(f"  {p.name}: {p.stat().st_size / 1048576:.1f} MB")
    # SRT
    srt = ROOT / "out" / "ascendente-legendas.srt"
    with open(srt, "w", encoding="utf-8") as f:
        for n, d in enumerate(tim, 1):
            f.write(f"{n}\n{tc(d['t'], ',')} --> {tc(d['end'] + 0.15, ',')}\n{d['who']}: {d['text']}\n\n")
    print(f"  {srt.name}: {len(tim)} legendas")

# ───────────────────────────── 4) guião Markdown com diálogos ─────────────────────────────
SECOES = [
    (0, "PRÓLOGO · MOVIMENTO 1 — A ESTRADA (00:00–00:20)"),
    (1200, "ATO I · MOVIMENTO 2 — A CASA (00:20–00:40)"),
    (2400, "ATO I · MOVIMENTO 3 — A MESA DAS CARTAS (00:40–01:00)"),
    (3600, "ATO II · MOVIMENTO 4 — A ÁGUA (01:00–01:20)"),
    (4800, "ATO II · MOVIMENTO 5 — A TEMPESTADE (01:20–01:40)"),
    (6000, "ATO II · MOVIMENTO 6 — O CÉU FECHADO (01:40–02:00)"),
    (7200, "ATO III · MOVIMENTO 7 — A NOITE MAIS LONGA (02:00–02:20)"),
    (8400, "ATO III · MOVIMENTO 8 — O RITUAL DO SOLSTÍCIO (02:20–02:40)"),
    (9600, "ATO III · MOVIMENTO 9 — ASCENDENTE (02:40–03:00)"),
]

def do_doc(tim):
    md = []
    md.append("# ASCENDENTE — guião com diálogos (3 h)\n")
    md.append("> Complemento do [roteiro principal](ROTEIRO-MONTANHA-SPA.md): **todas as falas** do filme, com timecode de início, personagem, voz TTS e nota de cena.\n> "
              "Os áudios são gerados por TTS (`say`, macOS) — uma voz por personagem — e **validados com o Handy** (app open-source de speech-to-text; CLI `handy --transcribe-file … --json`, modelo `whisper-medium` Q8 em Metal, língua `pt`): a transcrição de cada fala é comparada com o texto do guião (WER) e gera as **legendas SRT** alinhadas.\n> "
              f"**{len(tim)} falas** · **{sum(d['dur'] for d in tim):.0f} s de voz** (≈ {100 * sum(d['dur'] for d in tim) / DUR:.1f} % dos 10 800 s) · 15 personagens · 10 vozes.\n")
    md.append("## Vozes (TTS → Whisper)\n")
    md.append("| Personagem | Voz (`say -v`) | Ritmo (wpm) | Falas | WER médio |\n|---|---|---|---|---|\n")
    for who in VOZES:
        ds = [d for d in tim if d["who"] == who]
        if not ds: continue
        w = sum(d.get("wer_err", 0) for d in ds) / max(1, sum(d.get("wer_n", 1) for d in ds)) * 100
        md.append(f"| **{who}** | {VOZES[who][0]} | {VOZES[who][1]} | {len(ds)} | {w:.1f} % |\n")
    md.append("\n> WER = *word error rate* da transcrição Whisper em relação ao texto do guião (0 % = transcrição perfeita; valores baixos vêm de contrações, nomes próprios e pontuação).\n\n---\n")
    for start, title in SECOES:
        md.append(f"\n## {title}\n")
        for d in [x for x in tim if start <= x["t"] < start + 1200]:
            note = f" *({d['note']})*" if d["note"] else ""
            md.append(f"\n**`{tc(d['t'])}` · {d['who']}** — {d['text']}{note}\n")
    # relatório
    tot_e = sum(d.get("wer_err", 0) for d in tim); tot_n = sum(d.get("wer_n", 1) for d in tim); ex = sum(1 for d in tim if d.get("exact"))
    md.append("\n---\n\n## Relatório de verificação (Handy · Whisper Medium)\n")
    md.append(f"- **Falas:** {len(tim)} · **transcrições exactas (após normalizar acentos/pontuação):** {ex} ({100 * ex / len(tim):.1f} %) · **WER global:** {100 * tot_e / max(1, tot_n):.1f} %\n")
    md.append(f"- **Duração total de voz:** {sum(d['dur'] for d in tim):.1f} s · **mais longa:** {max(tim, key=lambda d: d['dur'])['dur']:.1f} s ({max(tim, key=lambda d: d['dur'])['who']}) · **média:** {sum(d['dur'] for d in tim) / len(tim):.2f} s\n")
    md.append("- **Ficheiros:** `audio/dialogos.py` (texto + timecodes + vozes) · `audio/timings.json` (tempos finais, sem sobreposições) · `audio/verificacao.json` (texto do guião vs transcrição Whisper, WER por fala) · `audio/whisper_cache.json` · `audio/lines/lNNN.wav` (158 WAV 44,1 kHz mono) · `out/ascendente-dialogos.mp3` (faixa de 3 h) · `out/ascendente-3h-com-voz.mp4` (filme + voz) · `out/ascendente-legendas.srt`\n")
    md.append("- **Regenerar:** `python3 audio/gerar_audios.py` (requer `say`, `ffmpeg` e `whisper-cli` + `audio/models/ggml-small.bin`).\n")
    md.append("\n### Falas com maior desvio de transcrição\n\n| # | Tempo | Personagem | Guião | Handy ouviu | WER |\n|---|---|---|---|---|---|\n")
    worst = sorted([d for d in tim if d.get("wer_err", 0) > 0], key=lambda d: -d["wer_pct"])[:12]
    for d in worst:
        md.append(f"| {d['i']} | {tc(d['t'])} | {d['who']} | {d['text']} | {d.get('trans', '')} | {d['wer_pct']:.0f} % |\n")
    out = ROOT / "roteiros" / "ASCENDENTE-DIALOGOS.md"
    out.write_text("".join(md), encoding="utf-8")
    print(f"guião: {out.relative_to(ROOT)} ({len(tim)} falas)")

if __name__ == "__main__":
    args = set(sys.argv[1:])
    if "--doc" in args:
        tim = json.load(open(AUD / "verificacao.json")); do_doc(tim); sys.exit(0)
    engine = "whispercpp" if "--engine" in args and "whispercpp" in args else "handy"
    tim = do_tts()
    if "--tts" not in args:
        tim = do_whisper(tim, engine)
    if not args or "--track" in args:
        do_track(tim)
    do_doc(tim)
