#!/usr/bin/env python3
"""2.ª passagem Handy com padding de silêncio (0,6 s + áudio + 0,8 s) nas falas com WER > 0; fica o melhor resultado."""
import json, subprocess, unicodedata, re, sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
AUD = Path(__file__).resolve().parent
HANDY = "/Applications/Handy.app/Contents/MacOS/handy"; MODEL = "handy-computer/whisper-medium-gguf/whisper-medium-Q8_0.gguf"
PAD = AUD / "tmp" / "pad"; PAD.mkdir(parents=True, exist_ok=True)
def norm(s):
    s = unicodedata.normalize("NFD", s.lower()); s = "".join(c for c in s if unicodedata.category(c) != "Mn"); s = re.sub(r"[^a-z0-9 ]", " ", s); return re.sub(r"\s+", " ", s).strip()
def wer(ref, hyp):
    r, h = norm(ref).split(), norm(hyp).split(); d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]; d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev = cur
    return d[len(h)], len(r)
tim = json.load(open(AUD / "verificacao.json")); cache = json.load(open(AUD / "handy_cache.json"))
todo = [d["i"] for d in tim if not d["exact"]]
def one(k):
    wav = PAD / f"l{k:03d}.wav"
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-t", "0.6", "-i", "anullsrc=r=16000:cl=mono", "-i", str(AUD / "lines16" / f"l{k:03d}.wav"), "-f", "lavfi", "-t", "0.8", "-i", "anullsrc=r=16000:cl=mono", "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1", str(wav)], check=True)
    r = subprocess.run([HANDY, "--transcribe-file", str(wav), "--model", MODEL, "--json"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    txt = ""
    try: txt = (json.loads(r.stdout.strip().splitlines()[-1]).get("text") or "").strip()
    except Exception: pass
    wav.unlink(missing_ok=True); return k, txt
improved = 0
with ThreadPoolExecutor(max_workers=3) as ex:
    for k, txt in ex.map(one, todo):
        err, nref = wer(tim[k]["text"], txt); old = cache[str(k)]
        if err < old["wer_err"]:
            cache[str(k)] = dict(trans=txt, wer_err=err, wer_n=nref, wer_pct=round(100.0 * err / max(1, nref), 1), exact=(norm(txt) == norm(tim[k]["text"])), dur=old["dur"]); improved += 1
json.dump(cache, open(AUD / "handy_cache.json", "w"), ensure_ascii=False, indent=1)
for d in tim: d.update(cache[str(d["i"])])
json.dump(tim, open(AUD / "verificacao.json", "w"), ensure_ascii=False, indent=1)
print(f"retry com padding: {len(todo)} falas · melhoraram {improved} · WER global {100.0 * sum(d['wer_err'] for d in tim) / sum(d['wer_n'] for d in tim):.1f}% · exact {sum(d['exact'] for d in tim)}/{len(tim)} · vazias {sum(1 for d in tim if not d['trans'])}")
