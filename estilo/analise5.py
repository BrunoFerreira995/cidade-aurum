#!/usr/bin/env python3
"""Analise5: rastreio de centro/escala do HUD + rotacao normalizada; Saturno: raio do disco, lua (vizinho mais proximo), rotacao das bandas; Ouro: derivas."""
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

def fit_sin(y, fps, Tmin, Tmax, step=0.25):
    y = np.asarray(y, float); t = np.arange(len(y), dtype=float); best = None
    for T in np.arange(Tmin, Tmax + 1e-9, step):
        w = 2 * math.pi / T
        X = np.column_stack([np.ones_like(t), np.cos(w * t), np.sin(w * t)])
        c, *_ = np.linalg.lstsq(X, y, rcond=None)
        rm = float(np.sqrt(np.mean((X @ c - y) ** 2)))
        if best is None or rm < best[0]:
            best = (rm, T, float(c[0]), float(math.hypot(c[1], c[2])), float(math.atan2(-c[2], c[1])))
    rm, T, A, amp, ph = best
    return dict(T_frames=float(T), T_s=round(T / fps, 3), mean=round(A, 1), amp=round(amp, 1), p2p=round(2 * amp, 1),
                phase=round(ph, 3), rmse=round(rm, 2), r2=round(1 - rm ** 2 / max(float(np.var(y)), 1e-9), 3))

def polar_shift_series(frames, centers, radii_norm, bands, ang_step=0.5, nrad=200):
    """Perfil polar com raio normalizado (0..1 do raio do objeto) em torno do centro de cada frame."""
    H, W = frames[0].shape[:2]; ang = np.deg2rad(np.arange(0, 360, ang_step)); fr = np.linspace(0, 1, nrad)
    profs = {k: [] for k in bands}
    for bgr, (cx, cy, R) in zip(frames, centers):
        half = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (W // 2, H // 2), interpolation=cv2.INTER_AREA).astype(np.float32)
        rr = fr * R * 0.5
        mapx = (cx * 0.5 + rr[None, :] * np.cos(ang[:, None])).astype(np.float32)
        mapy = (cy * 0.5 + rr[None, :] * np.sin(ang[:, None])).astype(np.float32)
        pol = cv2.remap(half, mapx, mapy, cv2.INTER_LINEAR)
        for name, (a, b) in bands.items():
            sel = (fr >= a) & (fr <= b)
            p = pol[:, sel].mean(axis=1); p = p - p.mean()
            profs[name].append(p)
    res = {}
    for name, ps in profs.items():
        F0 = np.fft.rfft(ps[0]); n = len(ps[0])
        sh = [0.0]
        for k in range(1, len(ps)):
            F = np.fft.rfft(ps[k]) * np.conj(np.fft.rfft(ps[k - 1]))
            cc = np.fft.irfft(F / (np.abs(F) + 1e-9), n=n)
            j = int(np.argmax(cc))
            y0, y1, y2 = cc[(j - 1) % n], cc[j], cc[(j + 1) % n]
            d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2) if (y0 - 2 * y1 + y2) != 0 else 0.0
            kk = j + d
            if kk > n / 2: kk -= n
            sh.append(float(kk * ang_step))
        sh = np.unwrap(np.radians(sh)) * 180 / math.pi
        x = np.arange(len(sh)); slope, icpt = np.polyfit(x, sh, 1)
        resid = sh - (slope * x + icpt)
        res[name] = dict(total_deg=round(float(sh[-1]), 1), deg_s=round(float(slope * 30), 2), deg_frame=round(float(slope), 3),
                         max_dev_deg=round(float(np.abs(resid).max()), 1), rmse_deg=round(float(np.sqrt(np.mean(resid ** 2))), 1),
                         series=[round(float(v), 1) for v in sh[::10]])
    return res

# ───────────────── VISÃO ─────────────────
fr, fps = load("Visao-Computacional.mp4"); n = len(fr)
cen = []
for bgr in fr:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 0] >= 80) & (hsv[..., 0] <= 108) & (hsv[..., 1] > 110) & (hsv[..., 2] > 170)).astype(np.uint8)
    m[:520] = 0; m[1480:] = 0
    m = cv2.dilate(m, np.ones((9, 9), np.uint8))
    num, labels, st, cent = cv2.connectedComponentsWithStats(m, 8)
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    x, y, w, h, a = st[k]
    cen.append((x + w / 2, y + h / 2, (w + h) / 4))
cen = np.array(cen)
cx_s, cy_s, R_s = cen[:, 0], cen[:, 1], cen[:, 2]
print("VISÃO centro/R (cada 10):")
for i in range(0, n, 10): print(f"  f{i}: c=({cx_s[i]:.0f},{cy_s[i]:.0f}) R={R_s[i]:.0f}")
OUT["visao_rig"] = dict(cx=fit_sin(cx_s, 30, 40, 180), cy=fit_sin(cy_s, 30, 40, 180), R=fit_sin(R_s, 30, 40, 180),
                        cx_range=[round(float(cx_s.min()), 1), round(float(cx_s.max()), 1)],
                        cy_range=[round(float(cy_s.min()), 1), round(float(cy_s.max()), 1)],
                        R_range=[round(float(R_s.min()), 1), round(float(R_s.max()), 1)],
                        cx_series=[round(float(v), 1) for v in cx_s[::5]], cy_series=[round(float(v), 1) for v in cy_s[::5]],
                        R_series=[round(float(v), 1) for v in R_s[::5]])
print("  cx fit:", OUT["visao_rig"]["cx"]); print("  cy fit:", OUT["visao_rig"]["cy"]); print("  R fit:", OUT["visao_rig"]["R"])
rot = polar_shift_series(fr, cen, None, {"iris_0.12_0.44": (0.12, 0.44), "anel_0.50_0.86": (0.50, 0.86), "borda_0.88_0.985": (0.88, 0.985)})
OUT["visao_rot"] = rot
print("VISÃO rot:", json.dumps(rot))

# ───────────────── SATURNO ─────────────────
fr, fps = load("Saturno.mp4"); n = len(fr)
radii, pc = [], []
for bgr in fr:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY); Y = gray.astype(np.float32) / 255
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    Hh, Ss, Vv = hsv[..., 0], hsv[..., 1].astype(np.float32) / 255, hsv[..., 2].astype(np.float32) / 255
    # disco iluminado: quente (creme/bege), claro, saturação baixa-média
    m = ((Y > 0.55) & (Ss < 0.55) & (Hh < 35) & (Vv > 0.6)).astype(np.uint8)
    m[:430] = 0; m[1500:] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    num, labels, st, cent = cv2.connectedComponentsWithStats(m, 8)
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    a = st[k, cv2.CC_STAT_AREA]; r = math.sqrt(a / math.pi)
    radii.append(r); pc.append((cent[k][0], cent[k][1]))
radii = np.array(radii); pc = np.array(pc)
print("\nSATURNO disco: raio min/max/mean", round(radii.min(), 1), round(radii.max(), 1), round(radii.mean(), 1),
      "| centro", round(pc[:, 0].min()), round(pc[:, 0].max()), round(pc[:, 1].min()), round(pc[:, 1].max()))
print("  raio cada 10:", [round(float(x), 1) for x in radii[::10]])
OUT["saturno_disc"] = dict(r_min=round(float(radii.min()), 1), r_max=round(float(radii.max()), 1), r_mean=round(float(radii.mean()), 1),
                           r_series=[round(float(x), 1) for x in radii[::3]],
                           cx=round(float(pc[:, 0].mean()), 1), cy=round(float(pc[:, 1].mean()), 1),
                           cx_range=[round(float(pc[:, 0].min()), 1), round(float(pc[:, 0].max()), 1)],
                           cy_range=[round(float(pc[:, 1].min()), 1), round(float(pc[:, 1].max()), 1)],
                           r_fit=fit_sin(radii, 30, 30, 180, 0.5))

# lua: rastreio por proximidade
def moon_candidates(bgr):
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY); Y = gray.astype(np.float32) / 255
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV); Ss = hsv[..., 1].astype(np.float32) / 255
    m = ((Y > 0.42) & (Ss < 0.5)).astype(np.uint8)
    m[:1250] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    num, labels, st, cent = cv2.connectedComponentsWithStats(m, 8)
    out = []
    for j in range(1, num):
        a = st[j, cv2.CC_STAT_AREA]
        if 400 <= a <= 9000:
            out.append((float(cent[j][0]), float(cent[j][1]), int(a)))
    return out
track = [(758.0, 1445.0, 0)]
for i in range(1, n):
    cands = moon_candidates(fr[i]); px, py, _ = track[-1]
    if cands:
        best = min(cands, key=lambda c: math.hypot(c[0] - px, c[1] - py))
        if math.hypot(best[0] - px, best[1] - py) < 90:
            track.append((best[0], best[1], i))
fx = np.array([t[2] for t in track], float); mx = np.array([t[0] for t in track]); my = np.array([t[1] for t in track])
print("  lua rastreada:", len(track), "frames de", n, "| x", round(mx.min()), "-", round(mx.max()), "| y", round(my.min()), "-", round(my.max()))
# ajuste elíptico robusto
t = fx / 30.0
best = None
for T in np.arange(70, 110, 0.25):
    wn = 2 * math.pi / (T / 30.0)
    c, s = np.cos(wn * t), np.sin(wn * t); X = np.column_stack([np.ones_like(t), c, s])
    ax, *_ = np.linalg.lstsq(X, mx, rcond=None); ay, *_ = np.linalg.lstsq(X, my, rcond=None)
    r = X @ ax - mx, X @ ay - my; rn = np.hypot(r[0], r[1])
    score = float(np.mean(np.sort(rn)[: int(len(rn) * 0.9)] ** 2))
    if best is None or score < best[0]: best = (score, T, ax, ay, rn)
score, T, ax, ay, rn = best
Ax = float(math.hypot(ax[1], ax[2])); Ay = float(math.hypot(ay[1], ay[2]))
phx = math.atan2(-ax[2], ax[1]); phy = math.atan2(-ay[2], ay[1])
# sentido: produto vetorial (x-cx) x v no instante médio
wn = 2 * math.pi / (T / 30); tm = float(np.median(t))
vx = -Ax * wn * math.sin(wn * tm + phx); vy = Ay * wn * math.cos(wn * tm + phy)
cross = (mx - ax[0]) * vy - (my - ay[0]) * vx
OUT["saturno_moon"] = dict(tracked=len(track), T_frames=float(T), T_s=round(float(T / 30), 3), cx=round(float(ax[0]), 1), cy=round(float(ay[0]), 1),
                           semi_x=round(Ax, 1), semi_y=round(Ay, 1), ratio=round(Ax / Ay, 2), rmse_robusto=round(math.sqrt(score), 1),
                           rmse_mediana=round(float(np.median(rn)), 1), angular_speed_deg_s=round(float(360 / (T / 30)), 1),
                           direction="anti-horário" if cross.mean() > 0 else "horário",
                           x_range=[round(float(mx.min()), 1), round(float(mx.max()), 1)], y_range=[round(float(my.min()), 1), round(float(my.max()), 1)],
                           path_px=round(float(np.sum(np.hypot(np.diff(mx), np.diff(my)))), 0))
print("  lua ajuste:", OUT["saturno_moon"])

# rotação das bandas do planeta: phaseCorrelate de faixa horizontal central (y 860..1060, x 150..600)
prev = None; dxs = []; dys = []
for bgr in fr:
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    strip = cv2.GaussianBlur(g[840:1100, 130:640], (0, 0), 2)
    if prev is not None:
        (dx, dy), resp = cv2.phaseCorrelate(prev, strip)
        dxs.append(float(dx)); dys.append(float(dy))
    prev = strip
dxs = np.array(dxs); dys = np.array(dys)
# deslocamento horizontal acumulado (px) → graus com raio médio do disco
Rmean = float(radii.mean())
csum = np.cumsum(dxs)
OUT["saturno_planet_rot"] = dict(dx_mean_px_frame=round(float(dxs.mean()), 3), dy_mean_px_frame=round(float(dys.mean()), 3),
                                 dx_total_px=round(float(dxs.sum()), 1), deg_total=round(float(math.degrees(dxs.sum() / Rmean)), 2),
                                 deg_s=round(float(math.degrees(dxs.mean() / Rmean) * 30), 2), R_mean=round(Rmean, 1),
                                 dx_series=[round(float(v), 2) for v in dxs[::10]], dy_series=[round(float(v), 2) for v in dys[::10]])
print("  rotação bandas planeta:", OUT["saturno_planet_rot"])
# pan de fundo: phaseCorrelate na faixa de céu (y 0..430) entre frame 0 e frame i (acumulado)
g0 = cv2.GaussianBlur(cv2.cvtColor(fr[0], cv2.COLOR_BGR2GRAY)[:430].astype(np.float32), (0, 0), 2)
prev = g0; pans = []
for bgr in fr[1:]:
    g = cv2.GaussianBlur(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)[:430].astype(np.float32), (0, 0), 2)
    # limitar a região à direita (x 600..1080) para fugir do planeta/anéis
    (dx, dy), resp = cv2.phaseCorrelate(prev[:, 600:], g[:, 600:])
    pans.append((dx, dy, resp)); prev = g
pans = np.array(pans)
OUT["saturno_bg"] = dict(dx_total=round(float(pans[:, 0].sum()), 1), dy_total=round(float(pans[:, 1].sum()), 1),
                         resp_mean=round(float(pans[:, 2].mean()), 3), dx_step_mean=round(float(pans[:, 0].mean()), 3), dy_step_mean=round(float(pans[:, 1].mean()), 3))
print("  pan fundo:", OUT["saturno_bg"])

# ───────────────── OURO: deriva do centro e área ─────────────────
A3 = json.load(open(os.path.join(BASE, "analise3.json")))
OUT["ouro"] = dict(omega_deg_s=A3["ouro"]["omega_deg_s"], rpm=A3["ouro"]["rpm"], revs=A3["ouro"]["revs_in_clip"],
                   full_turn_s=A3["ouro"]["full_turn_s"], width_max=A3["ouro"]["width_max"], width_min=A3["ouro"]["width_min"])

with open(os.path.join(BASE, "analise5.json"), "w") as fh:
    json.dump(OUT, fh, ensure_ascii=False, indent=1, default=str)
