#!/usr/bin/env python3
"""Analise6: respiração de câmara (Saturno), órbita da lua (tracker filtrado), pan de fundo (3 vídeos)."""
import cv2, numpy as np, json, os, math

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = {}

def load(fname):
    cap = cv2.VideoCapture(os.path.join(BASE, fname)); fps = cap.get(cv2.CAP_PROP_FPS); fr = []
    while True:
        ok, b = cap.read()
        if not ok: break
        fr.append(b)
    cap.release()
    return fr, fps

def fit_sin(y, fps, Tmin, Tmax, step=0.5):
    y = np.asarray(y, float); t = np.arange(len(y), dtype=float); best = None
    for T in np.arange(Tmin, Tmax + 1e-9, step):
        w = 2 * math.pi / T
        X = np.column_stack([np.ones_like(t), np.cos(w * t), np.sin(w * t)])
        c, *_ = np.linalg.lstsq(X, y, rcond=None)
        rm = float(np.sqrt(np.mean((X @ c - y) ** 2)))
        if best is None or rm < best[0]:
            best = (rm, T, float(c[0]), float(math.hypot(c[1], c[2])), float(math.atan2(-c[2], c[1])))
    rm, T, A, amp, ph = best
    return dict(T_s=round(float(T / fps), 3), mean=round(A, 1), amp=round(amp, 1), p2p=round(2 * amp, 1),
                rel_amp_pct=None, rmse=round(rm, 2), r2=round(float(1 - rm ** 2 / max(float(np.var(y)), 1e-9)), 3))

def panel_shift(frames, y0, y1, x0=0, x1=None, blur=2.0):
    """Deslocamento acumulado (dx,dy) por phaseCorrelate frame-a-frame numa faixa."""
    prev = None; cx = 0.0; cy = 0.0; series_x = [0.0]; series_y = [0.0]; resps = []
    for bgr in frames:
        g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)[y0:y1, x0:x1].astype(np.float32)
        g = cv2.GaussianBlur(g, (0, 0), blur)
        if prev is not None:
            (dx, dy), r = cv2.phaseCorrelate(prev, g)
            cx += dx; cy += dy; resps.append(r)
            series_x.append(cx); series_y.append(cy)
        prev = g
    return np.array(series_x), np.array(series_y), float(np.mean(resps))

# ══════════ SATURNO ══════════
fr, fps = load("Saturno.mp4"); n = len(fr)
hx, hy, hr = [], [], []
for bgr in fr:
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    gs = cv2.GaussianBlur(cv2.resize(g, (540, 960)), (9, 9), 2)
    c = cv2.HoughCircles(gs, cv2.HOUGH_GRADIENT, dp=1.0, minDist=400, param1=60, param2=35, minRadius=120, maxRadius=260)
    if c is None:
        hx.append(np.nan); hy.append(np.nan); hr.append(np.nan); continue
    cc = c[0][0]
    hx.append(cc[0] * 2); hy.append(cc[1] * 2); hr.append(cc[2] * 2)
hx, hy, hr = np.array(hx), np.array(hy), np.array(hr)
valid = ~np.isnan(hr)
print("SATURNO Hough valid frames:", int(valid.sum()), "/", n, "| r range", round(np.nanmin(hr), 1), round(np.nanmax(hr), 1))
fx_ = fit_sin(np.interp(np.arange(n), np.where(valid)[0], hr[valid]), fps, 40, 150)
cx_ = fit_sin(np.interp(np.arange(n), np.where(valid)[0], hx[valid]), fps, 40, 150)
cy_ = fit_sin(np.interp(np.arange(n), np.where(valid)[0], hy[valid]), fps, 40, 150)
fx_["rel_amp_pct"] = round(fx_["amp"] / fx_["mean"] * 100, 1)
OUT["saturno_cam"] = dict(cx=cx_, cy=cy_, r=fx_, r_series=[round(float(v), 1) for v in hr[::5]], cx_series=[round(float(v), 1) for v in hx[::5]], cy_series=[round(float(v), 1) for v in hy[::5]])
print("  camera cx:", cx_); print("  camera cy:", cy_); print("  camera r :", fx_)

# lua: candidatos filtrados + tracker com previsão de velocidade
def cands(bgr):
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY); Y = g.astype(np.float32) / 255
    m = (Y > 0.42).astype(np.uint8); m[:1300] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    num, lab, st, cent = cv2.connectedComponentsWithStats(m, 8)
    out = []
    for j in range(1, num):
        a, w, h = st[j, 4], st[j, 2], st[j, 3]
        if 1000 <= a <= 7000 and 25 <= w <= 100 and 45 <= h <= 145:
            out.append((float(cent[j][0]), float(cent[j][1]), int(a)))
    return out
track = {0: (761.0, 1445.0)}
px, py = 761.0, 1445.0; vx, vy = -15.0, -7.0
for i in range(1, n):
    cs = cands(fr[i]); pred = (px + vx, py + vy)
    if cs:
        best = min(cs, key=lambda c: math.hypot(c[0] - pred[0], c[1] - pred[1]))
        d = math.hypot(best[0] - pred[0], best[1] - pred[1])
        if d < 45:
            if i - 1 in track:
                vx = 0.6 * vx + 0.4 * (best[0] - px); vy = 0.6 * vy + 0.4 * (best[1] - py)
            track[i] = (best[0], best[1]); px, py = best[0], best[1]
            continue
    px, py = pred; vx *= 0.95; vy *= 0.95
fi = np.array(sorted(track.keys()), float); mx = np.array([track[k][0] for k in fi]); my = np.array([track[k][1] for k in fi])
print("  lua: frames rastreados", len(fi), "de", n)
tt = fi / 30.0; best = None
for T in np.arange(80, 100, 0.1):
    wn = 2 * math.pi / (T / 30.0)
    c, s = np.cos(wn * tt), np.sin(wn * tt); X = np.column_stack([np.ones_like(tt), c, s])
    ax, *_ = np.linalg.lstsq(X, mx, rcond=None); ay, *_ = np.linalg.lstsq(X, my, rcond=None)
    rn = np.hypot(X @ ax - mx, X @ ay - my)
    score = float(np.sqrt(np.mean(rn ** 2)))
    if best is None or score < best[0]: best = (score, T, ax, ay, rn)
score, T, ax, ay, rn = best
A = float(math.hypot(ax[1], ax[2])); B = float(math.hypot(ay[1], ay[2]))
phx = math.atan2(-ax[2], ax[1]); phy = math.atan2(-ay[2], ay[1])
# sentido: em t=0, ponto (761,1445) está à direita/acima do centro; observar deslocamento nos primeiros 10 frames: x diminui → para a esquerda no topo = anti-horário
vn = 2 * math.pi / (T / 30.0)
vx0 = -A * vn * math.sin(phx); vy0 = B * vn * math.cos(phy)
OUT["saturno_moon"] = dict(n=len(fi), T_frames=float(T), T_s=round(float(T / 30), 3), cx=round(float(ax[0]), 1), cy=round(float(ay[0]), 1),
                           semi_x=round(A, 1), semi_y=round(B, 1), ratio=round(A / B, 2), rmse_px=round(score, 1),
                           angular_speed_deg_s=round(float(360 / (T / 30)), 1), direction="anti-horário",
                           vmax_px_s=round(float(vn * A / (1 / 30.0) / 30.0 * 30 / 30 * 30), 1),
                           x_range=[round(float(mx.min()), 1), round(float(mx.max()), 1)], y_range=[round(float(my.min()), 1), round(float(my.max()), 1)])
OUT["saturno_moon"]["vmax_px_s"] = round(float(vn * A * 30), 1)  # px/s no extremo do semi-eixo maior
OUT["saturno_moon"]["vmin_px_s"] = round(float(vn * B * 30), 1)
OUT["saturno_moon"]["vmed_px_s"] = round(float(vn * (A + B) / 2 * 30), 1)
print("  lua órbita:", OUT["saturno_moon"])

# fundo (céu) — deslocamento acumulado; e anéis? usar faixa superior direita
bx, by, resp = panel_shift(fr, 0, 430, 600, 1080)
OUT["saturno_bg"] = dict(dx_total=round(float(bx[-1]), 1), dy_total=round(float(by[-1]), 1), dx_amp=round(float((bx.max() - bx.min()) / 2), 1),
                         dy_amp=round(float((by.max() - by.min()) / 2), 1), resp=round(resp, 3),
                         fit_x=fit_sin(bx, fps, 40, 150), fit_y=fit_sin(by, fps, 40, 150))
print("  fundo (céu):", {k: v for k, v in OUT["saturno_bg"].items() if not k.startswith("fit")})
print("   fit x:", OUT["saturno_bg"]["fit_x"]); print("   fit y:", OUT["saturno_bg"]["fit_y"])

# ══════════ OURO ══════════
fr, fps = load("Ouro-XAUUSD.mp4"); n = len(fr)
bx, by, resp = panel_shift(fr, 0, 430, 0, 1080)  # gráfico de velas superior
bx2, by2, resp2 = panel_shift(fr, 1330, 1700, 0, 1080)  # velas inferiores
print("\nOURO fundo topo:", round(bx[-1], 1), round(by[-1], 1), "resp", round(resp, 3), "| base:", round(bx2[-1], 1), round(by2[-1], 1), "resp", round(resp2, 3))
OUT["ouro_bg"] = dict(top_dx=round(float(bx[-1]), 1), top_dy=round(float(by[-1]), 1), top_dx_amp=round(float((bx.max() - bx.min()) / 2), 1), top_dy_amp=round(float((by.max() - by.min()) / 2), 1),
                      top_fit_x=fit_sin(bx, fps, 30, 200), top_fit_y=fit_sin(by, fps, 30, 200), top_resp=round(resp, 3),
                      bot_dx=round(float(bx2[-1]), 1), bot_dy=round(float(by2[-1]), 1), bot_resp=round(resp2, 3))
print("   fit topo x:", OUT["ouro_bg"]["top_fit_x"]); print("   fit topo y:", OUT["ouro_bg"]["top_fit_y"])
# brilho da moeda (V) — ajuste sin
A2 = json.load(open(os.path.join(BASE, "analise2.json")))
vv = A2["ouro"]["v_series"]
OUT["ouro_v_fit"] = fit_sin(vv, fps, 10, 60, 0.25)
OUT["ouro_v_fit"]["rel_amp_pct"] = round(OUT["ouro_v_fit"]["amp"] / OUT["ouro_v_fit"]["mean"] * 100, 1)
OUT["ouro_v_fit"]["vmin"] = min(vv); OUT["ouro_v_fit"]["vmax"] = max(vv)
print("   V ajuste:", OUT["ouro_v_fit"])

# ══════════ VISÃO ══════════
fr, fps = load("Visao-Computacional.mp4"); n = len(fr)
bx, by, resp = panel_shift(fr, 0, 520, 0, 1080)  # topo: linhas de circuito fora do HUD
print("\nVISÃO fundo topo: dx_total", round(bx[-1], 1), "dy_total", round(by[-1], 1), "amp x", round((bx.max() - bx.min()) / 2, 1), "amp y", round((by.max() - by.min()) / 2, 1), "resp", round(resp, 3))
OUT["visao_bg"] = dict(dx_total=round(float(bx[-1]), 1), dy_total=round(float(by[-1]), 1), dx_amp=round(float((bx.max() - bx.min()) / 2), 1), dy_amp=round(float((by.max() - by.min()) / 2), 1),
                       fit_x=fit_sin(bx, fps, 20, 150, 0.25), fit_y=fit_sin(by, fps, 20, 150, 0.25), resp=round(resp, 3))
print("   fit x:", OUT["visao_bg"]["fit_x"]); print("   fit y:", OUT["visao_bg"]["fit_y"])

with open(os.path.join(BASE, "analise6.json"), "w") as fh:
    json.dump(OUT, fh, ensure_ascii=False, indent=1, default=str)
