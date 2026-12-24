#!/usr/bin/env python3
"""Ajustes finais: moeda (robusto), órbita da lua (elipse), rotação por correlação polar (Saturno e HUD), senóides (laser/pulso)."""
import cv2, numpy as np, json, os, math

BASE = os.path.dirname(os.path.abspath(__file__))
A2 = json.load(open(os.path.join(BASE, "analise2.json")))
A3 = json.load(open(os.path.join(BASE, "analise3.json")))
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

def fit_sin_frames(y, fps, Tmin, Tmax, step=0.25):
    y = np.asarray(y, float); t = np.arange(len(y), dtype=float); best = None
    for T in np.arange(Tmin, Tmax + 1e-9, step):
        w = 2 * math.pi / T
        X = np.column_stack([np.ones_like(t), np.cos(w * t), np.sin(w * t)])
        coef, *_ = np.linalg.lstsq(X, y, rcond=None)
        rmse = float(np.sqrt(np.mean((X @ coef - y) ** 2)))
        if best is None or rmse < best[0]:
            amp = float(math.hypot(coef[1], coef[2]))
            ph = float(math.atan2(-coef[2], coef[1]))
            best = (rmse, T, float(coef[0]), amp, ph)
    rmse, T, A, amp, ph = best
    r2 = 1 - rmse ** 2 / max(float(np.var(y)), 1e-9)
    return dict(T_frames=float(T), T_s=round(float(T / fps), 3), mean=round(A, 2), amp=round(amp, 2),
                peak_to_peak=round(2 * amp, 2), phase_rad=round(ph, 3), rmse=round(rmse, 2), r2=round(float(r2), 3))

# ── 1. OURO: ajuste robusto (descarta 15% piores resíduos) ──
w = np.array(A3["ouro"]["width_series"], float); n = len(w); D = w.max()
ratio = w / D
def loss(om, p0):
    pred = np.abs(np.cos(np.radians(p0 + om * np.arange(n))))
    r = np.sort(np.abs(pred - ratio))
    return float(np.mean(r[: int(len(r) * 0.85)] ** 2))
best = None
for om in np.arange(2.0, 8.0, 0.02):
    for p0 in np.arange(0, 180, 1.0):
        e = loss(om, p0)
        if best is None or e < best[0]: best = (e, om, p0)
e, om, p0 = best
for om2 in np.arange(om - 0.04, om + 0.04, 0.002):
    for p02 in np.arange(p0 - 1, p0 + 1, 0.1):
        ee = loss(om2, p02)
        if ee < e: e, om, p0 = ee, om2, p02
fps = 30.0
fit_pred = np.abs(np.cos(np.radians(p0 + om * np.arange(n))))
rmse_all = float(np.sqrt(np.mean((fit_pred - ratio) ** 2)))
# rotação estimada pelos cruzamentos de zero (perfil): frames 23 e 60 → meio período
OUT["ouro_fit"] = dict(omega_deg_frame=round(float(om), 2), omega_deg_s=round(float(om * fps), 1),
                       rpm=round(float(om * fps * 60 / 360), 1), revs_3s=round(float(om * n / 360), 2),
                       periodo_s=round(float(360 / (om * fps)), 2), p0_deg=round(float(p0), 1),
                       rmse_ratio_robusto=round(math.sqrt(e), 3), rmse_ratio_total=round(rmse_all, 3),
                       edge_frames=A3["ouro"]["edge_frames"], front_frames=A3["ouro"]["front_frames"],
                       D_px=int(D), w_min=int(w.min()), w_max=int(w.max()))
print("OURO fit robusto:", OUT["ouro_fit"])

# ── 2. SATURNO: órbita da lua (elipse) ──
moon = [(f, x, y) for f, x, y in A2["saturno"]["moon_xy"] if y > 1200]  # remove outlier em y<1200
fps = 30.0
t = np.array([m[0] for m in moon], float) / fps
mx = np.array([m[1] for m in moon]); my = np.array([m[2] for m in moon])
best = None
for T in np.arange(60, 120, 0.25):
    wv = 2 * math.pi * T / 30.0  # rad por frame (T em frames)
    wn = 2 * math.pi / T
    c, s = np.cos(wn * t * fps / fps), np.sin(wn * t)  # t em segundos → wn rad/s
    X = np.column_stack([np.ones_like(t), c, s]); X2 = np.column_stack([np.ones_like(t), c, s])
    cx_, *_ = np.linalg.lstsq(X, mx, rcond=None); cy_, *_ = np.linalg.lstsq(X2, my, rcond=None)
    r = float(np.sqrt(np.mean((X @ cx_ - mx) ** 2 + (X @ cy_ - my) ** 2)))
    if best is None or r < best[0]: best = (r, T, cx_, cy_)
r, T, cx_, cy_ = best
ampx = float(math.hypot(cx_[1], cx_[2])); ampy = float(math.hypot(cy_[1], cy_[2]))
phx = math.atan2(-cx_[2], cx_[1]); phy = math.atan2(-cy_[2], cy_[1])
# sentido: derivada no ponto médio
tm = t.mean(); wn = 2 * math.pi / (T / fps)
vx = -ampx * wn * math.sin(wn * tm + phx); vy = ampy * wn * math.cos(wn * tm + phy)
cross = (mx - cx_[0]) * vy - (my - cy_[0]) * vx
OUT["saturno_moon"] = dict(T_frames=float(T), T_s=round(float(T / 30), 3), cx=round(float(cx_[0]), 1), cy=round(float(cy_[0]), 1),
                           semi_x=round(ampx, 1), semi_y=round(ampy, 1), ratio_xy=round(ampx / ampy, 2),
                           rmse_px=round(r, 1), n=len(mx), angular_speed_deg_s=round(float(360 / (T / 30)), 1),
                           direction="anti-horário" if cross.mean() > 0 else "horário",
                           x_range=[float(mx.min()), float(mx.max())], y_range=[float(my.min()), float(my.max())],
                           dist_traveled_px=round(float(np.sum(np.hypot(np.diff(mx), np.diff(my)))), 0),
                           speed_px_s=round(float(np.sum(np.hypot(np.diff(mx), np.diff(my))) / (t[-1] - t[0])), 1))
print("SATURNO lua:", OUT["saturno_moon"])

# ── correlação polar (frame i vs frame 0) para Saturno e HUD ──
def polar_rotation(frames, cx, cy, bands, band_step=2.0, ang_step=0.5):
    H, W = frames[0].shape[:2]; scale = 0.5
    ang = np.deg2rad(np.arange(0, 360, ang_step)); radii = np.arange(20, 520, band_step)
    mapx = (cx * scale + radii[None, :] * np.cos(ang[:, None]) * scale).astype(np.float32)
    mapy = (cy * scale + radii[None, :] * np.sin(ang[:, None]) * scale).astype(np.float32)
    profs = {k: [] for k in bands}
    for bgr in frames:
        half = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (W // 2, H // 2), interpolation=cv2.INTER_AREA).astype(np.float32)
        pol = cv2.remap(half, mapx, mapy, cv2.INTER_LINEAR)
        for name, (r0, r1) in bands.items():
            sel = (radii >= r0) & (radii <= r1)
            p = pol[:, sel].mean(axis=1); p = p - p.mean()
            profs[name].append(p)
    res = {}
    for name, ps in profs.items():
        p0 = ps[0]; F0 = np.fft.rfft(p0); norm = np.linalg.norm(p0) + 1e-9
        shift = [0.0]; corr = [1.0]
        for p in ps[1:]:
            F = np.fft.rfft(p) * np.conj(F0)
            cc = np.fft.irfft(F / (np.abs(F) + 1e-9), n=len(p0))
            k = int(np.argmax(cc))
            # parabólica p/ subpixel
            y0, y1, y2 = cc[(k - 1) % len(cc)], cc[k], cc[(k + 1) % len(cc)]
            d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2) if (y0 - 2 * y1 + y2) != 0 else 0
            kk = k + d
            if kk > len(p0) / 2: kk -= len(p0)
            shift.append(float(kk * ang_step)); corr.append(float(y1 / norm / (np.linalg.norm(p) + 1e-9)))
        shift = np.array(shift);
        # unwrap simples
        sh = np.unwrap(np.radians(shift)) * 180 / math.pi
        slope = float(np.polyfit(np.arange(len(sh)), sh, 1)[0])
        resid = sh - np.polyval(np.polyfit(np.arange(len(sh)), sh, 1), np.arange(len(sh)))
        res[name] = dict(total_deg=round(float(sh[-1]), 1), deg_s=round(slope * 30, 2), deg_frame=round(slope, 3),
                         max_dev_deg=round(float(np.abs(resid).max()), 1), corr_mean=round(float(np.mean(corr[1:])), 2),
                         series=[round(float(x), 1) for x in sh[::10]])
    return res

fr_sat, _ = load("Saturno.mp4")
rot_sat = polar_rotation(fr_sat, 530, 960, {"disco_planeta_r100_330": (100, 330), "aneis_r350_500": (350, 500)})
OUT["saturno_rot"] = rot_sat
print("SATURNO rot:", json.dumps(rot_sat))

fr_vis, _ = load("Visao-Computacional.mp4")
rot_vis = polar_rotation(fr_vis, 539.7, 958.9, {"iris_interno_r70_240": (70, 240), "anel_medio_r250_390": (250, 390), "anel_externo_r390_480": (390, 480)})
OUT["visao_rot"] = rot_vis
print("VISÃO rot:", json.dumps(rot_vis))

# ── 3. VISÃO: senóides ──
ly = A2["visao"]["laser_y"]
OUT["visao_laser_fit"] = fit_sin_frames(ly, 30, 50, 130, 0.25)
OUT["visao_cyan_fit"] = fit_sin_frames(A2["visao"]["cyan_series"], 30, 20, 100, 0.25)
print("VISÃO laser fit:", OUT["visao_laser_fit"])
print("VISÃO pulso ciano fit:", OUT["visao_cyan_fit"])
# velocidade máxima do laser = amp * 2π/T  (px/frame → px/s)
lf = OUT["visao_laser_fit"]
OUT["visao_laser_fit"]["vmax_px_s"] = round(float(lf["amp"] * 2 * math.pi / lf["T_frames"] * 30), 1)

with open(os.path.join(BASE, "analise4.json"), "w") as fh:
    json.dump(OUT, fh, ensure_ascii=False, indent=1)
