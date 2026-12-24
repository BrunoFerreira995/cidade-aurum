#!/usr/bin/env python3
"""Refino: rotação da moeda (ajuste de modelo), órbita da lua, rotação por correlação polar do HUD, ajuste sinusoidal do laser e do pulso."""
import cv2, numpy as np, json, os, math

BASE = os.path.dirname(os.path.abspath(__file__))
A1 = json.load(open(os.path.join(BASE, "analise.json")))
A2 = json.load(open(os.path.join(BASE, "analise2.json")))
OUT = {}

def load(fname):
    cap = cv2.VideoCapture(os.path.join(BASE, fname))
    fps = cap.get(cv2.CAP_PROP_FPS)
    fr = []
    while True:
        ok, b = cap.read()
        if not ok: break
        fr.append(b)
    cap.release()
    return fr, fps

def fit_sinusoid(sig, fps, Tmin=15, Tmax=120, step=0.5):
    """Ajusta y = A + B cos(2πt/T) + C sin(2πt/T); devolve T, amplitude, fase, erro."""
    t = np.arange(len(sig), dtype=float) / fps
    y = np.asarray(sig, float)
    best = None
    for T in np.arange(Tmin, Tmax + 1e-9, step):
        w = 2 * math.pi / T
        X = np.column_stack([np.ones_like(t), np.cos(w * t), np.sin(w * t)])
        coef, *_ = np.linalg.lstsq(X, y, rcond=None)
        pred = X @ coef
        rmse = float(np.sqrt(np.mean((y - pred) ** 2)))
        if best is None or rmse < best["rmse"]:
            amp = float(math.hypot(coef[1], coef[2]))
            ph = float(math.atan2(-coef[2], coef[1]))  # y = A + amp*cos(w t + ph)
            best = dict(T_frames=float(T), T_s=round(float(T / fps), 3), A=round(float(coef[0]), 2), amp=round(amp, 2),
                        phase_rad=round(ph, 3), rmse=round(rmse, 3), r2=round(1 - rmse ** 2 / max(np.var(y), 1e-9), 3))
    return best

# ───────── OURO: largura da moeda por máscara de luminância + ajuste do ângulo ─────────
frames, fps = load("Ouro-XAUUSD.mp4")
n = len(frames)
ws, areas, vs = [], [], []
for bgr in frames:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    Y = gray.astype(np.float32) / 255.0
    m = np.zeros(Y.shape, np.uint8)
    m[470:1270, :] = (Y[470:1270, :] > 0.20).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    num, labels, st, cent = cv2.connectedComponentsWithStats(m, 8)
    if num < 2:
        ws.append(0); areas.append(0); vs.append(0); continue
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    x, y, w, h, a = st[k]
    ws.append(int(w)); areas.append(int(a)); vs.append(round(float(gray[labels == k].mean()), 1))
ws = np.array(ws, float); D = ws.max()
ratio = ws / D
# varredura de omega (graus/frame) e phi0
best = None
for om in np.arange(1.0, 12.0, 0.02):
    for p0 in np.arange(0, 180, 1.0):
        pred = np.abs(np.cos(np.radians(p0 + om * np.arange(n))))
        err = float(np.mean((pred - ratio) ** 2))
        if best is None or err < best[0]:
            best = (err, om, p0)
err, om, p0 = best
rmse = math.sqrt(err)
# refinar
for om2 in np.arange(om - 0.05, om + 0.05, 0.002):
    for p02 in np.arange(p0 - 1, p0 + 1, 0.1):
        pred = np.abs(np.cos(np.radians(p02 + om2 * np.arange(n))))
        e = float(np.mean((pred - ratio) ** 2))
        if e < err: err, om, p0 = e, om2, p02
rmse = math.sqrt(err)
# fase não-absoluta: 0..180 resolve |cos|; rotações completas em 3s:
revs = om * n / 360.0
OUT["ouro"] = dict(
    width_series=[int(x) for x in ws], width_max=int(D), width_min=int(ws.min()),
    omega_deg_frame=round(float(om), 2), omega_deg_s=round(float(om * fps), 1), rpm=round(float(om * fps * 60 / 360), 1),
    revs_in_clip=round(float(revs), 2), full_turn_s=round(float(360 / (om * fps)), 2),
    fit_rmse=round(float(rmse), 3), fit_p0_deg=round(float(p0), 1),
    area_mean=int(np.mean(areas)), v_mean=round(float(np.mean(vs)), 1),
    edge_frames=[int(i) for i in range(1, n - 1) if ratio[i] <= ratio[i - 1] and ratio[i] <= ratio[i + 1] and ratio[i] < 0.25],
    front_frames=[int(i) for i in range(1, n - 1) if ratio[i] >= ratio[i - 1] and ratio[i] >= ratio[i + 1] and ratio[i] > 0.9],
)
print("OURO omega", OUT["ouro"]["omega_deg_s"], "deg/s | rpm", OUT["ouro"]["rpm"], "| revs", OUT["ouro"]["revs_in_clip"],
      "| full turn", OUT["ouro"]["full_turn_s"], "s | rmse", OUT["ouro"]["fit_rmse"], "| p0", OUT["ouro"]["fit_p0_deg"])
print("  width:", OUT["ouro"]["width_series"])
print("  edge frames:", OUT["ouro"]["edge_frames"], "front frames:", OUT["ouro"]["front_frames"])

# ───────── SATURNO: trajetória da lua (ajuste de órbita) + planeta ─────────
mxy = A2["saturno"]["moon_xy"]
moon = [(f, x, y) for f, x, y in mxy]
print("\nSATURNO moon xy (todos):")
print("  " + " ".join(f"f{f}:({x:.0f},{y:.0f})" for f, x, y in moon[::4]))
fx = np.array([m[0] for m in moon], float); mx = np.array([m[1] for m in moon]); my = np.array([m[2] for m in moon])
# limpar outliers (saltos > 120 px/frame)
good = [True] * len(moon)
for i in range(1, len(moon)):
    if moon[i][0] != moon[i - 1][0] + 1 or math.hypot(moon[i][1] - moon[i - 1][1], moon[i][2] - moon[i - 1][2]) > 120:
        good[i] = False
fx, mx, my = fx[good], mx[good], my[good]
# ajuste elíptico: x = x0 + A cos(w t + p), y = y0 + B sin(w t + p) → busca w
t = fx / fps
best = None
for T in np.arange(20, 200, 0.25):
    w = 2 * math.pi / T
    c, s = np.cos(w * t), np.sin(w * t)
    X = np.column_stack([np.ones_like(t), c, s])
    cx_, *_ = np.linalg.lstsq(X, mx, rcond=None)
    cy_, *_ = np.linalg.lstsq(X, my, rcond=None)
    r = float(np.sqrt(np.mean((X @ cx_ - mx) ** 2 + (X @ cy_ - my) ** 2)))
    if best is None or r < best[0]:
        best = (r, T, cx_, cy_)
r, T, cx_, cy_ = best
ampx = float(math.hypot(cx_[1], cx_[2])); ampy = float(math.hypot(cy_[1], cy_[2]))
phx = math.atan2(-cx_[2], cx_[1]); phy = math.atan2(-cy_[2], cy_[1])
print("  moon orbit fit: T_s", round(T / fps, 2), "center", round(cx_[0], 1), round(cy_[0], 1), "semi-axes", round(ampx, 1), round(ampy, 1), "rmse", round(r, 1), "n", len(fx), "phase diff deg", round(math.degrees(phy - phx), 1))
OUT["saturno_moon"] = dict(T_s=round(T / fps, 2), cx=round(float(cx_[0]), 1), cy=round(float(cy_[0]), 1),
                           semi_x=round(ampx, 1), semi_y=round(ampy, 1), rmse_px=round(r, 1), n=len(fx),
                           x_range=[round(float(mx.min()), 1), round(float(mx.max()), 1)], y_range=[round(float(my.min()), 1), round(float(my.max()), 1)])
# planeta: posição da "borda" superior do disco iluminado e do limbo: detectar círculo por Hough em 3 frames
pframes = [0, 30, 60, 89]
pl = []
for fi in pframes:
    bgr = frames[fi] if False else None
fr_sat, _ = load("Saturno.mp4")
for fi in pframes:
    g = cv2.cvtColor(fr_sat[fi], cv2.COLOR_BGR2GRAY)
    gs = cv2.GaussianBlur(cv2.resize(g, (540, 960)), (9, 9), 2)
    cir = cv2.HoughCircles(gs, cv2.HOUGH_GRADIENT, dp=1.2, minDist=200, param1=80, param2=40, minRadius=100, maxRadius=260)
    if cir is not None:
        c = cir[0][0] * 2
        pl.append(dict(frame=fi, cx=round(float(c[0]), 1), cy=round(float(c[1]), 1), r=round(float(c[2]), 1)))
print("  planet Hough circles:", pl)
OUT["saturno_planet_hough"] = pl

# ───────── VISÃO: centro, rotação por correlação polar, laser, pulso ─────────
frames_v, fps = load("Visao-Computacional.mp4")
n = len(frames_v); H, W = frames_v[0].shape[:2]
# centro = centróide da máscara ciano brilhante
acc = None
for bgr in frames_v[::5]:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 0] > 75) & (hsv[..., 0] < 110) & (hsv[..., 1] > 90) & (hsv[..., 2] > 110))
    acc = m if acc is None else acc | m
ys, xs = np.nonzero(acc)
cx, cy = float(xs.mean()), float(ys.mean())
print("\nVISÃO centro ciano:", round(cx, 1), round(cy, 1))
# perfil polar em meio-res
scale = 0.5
els = []
angles = np.deg2rad(np.arange(0, 360, 0.5))
radii = np.arange(40, 520, 2.0)  # full-res
cxh, cyh = cx * scale, cy * scale
mapx = (cxh + radii[None, :] * np.cos(angles[:, None]) * scale).astype(np.float32)
mapy = (cyh + radii[None, :] * np.sin(angles[:, None]) * scale).astype(np.float32)
bands = {"iris_interno": (60, 240), "anel_medio": (250, 380), "anel_externo": (390, 500)}
shift_series = {k: [0.0] for k in bands}
prev = {k: None for k in bands}
for bgr in frames_v:
    half = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (W // 2, H // 2), interpolation=cv2.INTER_AREA).astype(np.float32)
    pol = cv2.remap(half, mapx, mapy, cv2.INTER_LINEAR)
    for name, (r0, r1) in bands.items():
        sel = (radii >= r0) & (radii <= r1)
        prof = pol[:, sel].mean(axis=1)
        prof = prof - prof.mean()
        if prev[name] is not None:
            # correlação circular → deslocamento angular em passos de 0.5°
            f = np.fft.rfft(prof) * np.conj(np.fft.rfft(prev[name]))
            cc = np.fft.irfft(f / (np.abs(f) + 1e-9), n=len(prof))
            k = int(np.argmax(cc))
            if k > len(prof) // 2: k -= len(prof)
            shift_series[name].append(float(k * 0.5))
        prev[name] = prof
rot = {}
for name, sh in shift_series.items():
    sh = np.array(sh)
    # acumular com unwrap simples (shifts pequenos por frame)
    rot[name] = dict(deg_frame_mean=round(float(sh.mean()), 3), deg_s_mean=round(float(sh.mean() * fps), 2),
                     deg_frame_std=round(float(sh.std()), 3), abs_deg_s=round(float(np.abs(sh).mean() * fps), 2),
                     total_deg=round(float(sh.sum()), 1))
    print(f"  rotação {name}: {rot[name]}")
# laser: série y já calculada em analise2 (centro antigo) → recalcular com centro novo não é necessário; ajustar sinusóide
ly = A2["visao"]["laser_y"]
laser_fit = fit_sinusoid(ly, fps, 40, 130)
cyan_fit = fit_sinusoid(A2["visao"]["cyan_series"], fps, 20, 90)
print("  laser fit:", laser_fit)
print("  pulso ciano fit:", cyan_fit)
OUT["visao"] = dict(center=[round(cx, 1), round(cy, 1)], bands=bands, rot=rot, laser_fit=laser_fit, cyan_fit=cyan_fit)

with open(os.path.join(BASE, "analise3.json"), "w") as fh:
    json.dump(OUT, fh, ensure_ascii=False, indent=1)
