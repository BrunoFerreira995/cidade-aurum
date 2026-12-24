#!/usr/bin/env python3
"""Análise dirigida: movimento do sujeito principal em cada vídeo."""
import cv2, numpy as np, json, os, math

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = {}

def load(fname):
    cap = cv2.VideoCapture(os.path.join(BASE, fname))
    fps = cap.get(cv2.CAP_PROP_FPS)
    frames = []
    while True:
        ok, bgr = cap.read()
        if not ok: break
        frames.append(bgr)
    cap.release()
    return frames, fps

def autocorr(sig, min_lag=3):
    s = np.asarray(sig, float); s = s - s.mean(); den = (s * s).sum()
    if den <= 1e-9: return []
    ac = [1.0] + [float((s[:-k] * s[k:]).sum() / den) for k in range(1, len(s))]
    peaks = [(k, round(ac[k], 3)) for k in range(min_lag, len(s) - 1) if ac[k] > ac[k - 1] and ac[k] >= ac[k + 1] and ac[k] > 0.1]
    peaks.sort(key=lambda p: -p[1])
    return peaks[:6], [round(x, 3) for x in ac]

def linfit(y):
    x = np.arange(len(y), dtype=float)
    m, b = np.polyfit(x, y, 1)
    return float(m), float(b)

def pct(a, p): return float(np.percentile(np.asarray(a, float), p))

# ───────────────────────── 1. OURO ─────────────────────────
def ouro():
    frames, fps = load("Ouro-XAUUSD.mp4")
    n = len(frames); H, W = frames[0].shape[:2]
    series = []
    for i, bgr in enumerate(frames):
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        Hh, Ss, Vv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        gold = ((Hh >= 8) & (Hh <= 32) & (Ss > 90) & (Vv > 90)).astype(np.uint8)
        gold[:250] = 0; gold[1700:] = 0
        num, labels, st, cent = cv2.connectedComponentsWithStats(gold, 8)
        if num < 2:
            series.append(dict(frame=i, area=0, w=0, h=0, cx=0, cy=0, v=0)); continue
        k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
        x, y, w, h, area = st[k]
        vmean = float(Vv[labels == k].mean())
        series.append(dict(frame=i, area=int(area), x=int(x), y=int(y), w=int(w), h=int(h),
                           cx=float(cent[k][0]), cy=float(cent[k][1]), v=round(vmean, 1)))
    w = np.array([s["w"] for s in series], float)
    area = np.array([s["area"] for s in series], float)
    v = np.array([s["v"] for s in series], float)
    # mínimos locais da largura = moeda de perfil (edge-on)
    mins = [i for i in range(2, n - 2) if w[i] <= w[i - 1] and w[i] <= w[i + 1] and w[i] < 0.55 * w.max()]
    # agrupar mínimos consecutivos
    groups = []
    for i in mins:
        if not groups or i - groups[-1][-1] > 3: groups.append([i])
        else: groups[-1].append(i)
    edge_frames = [int(np.mean(g)) for g in groups]
    # máximos locais de largura = moeda de frente
    maxs = [i for i in range(2, n - 2) if w[i] >= w[i - 1] and w[i] >= w[i + 1] and w[i] > 0.85 * w.max()]
    g2 = []
    for i in maxs:
        if not g2 or i - g2[-1][-1] > 3: g2.append([i])
        else: g2[-1].append(i)
    front_frames = [int(np.mean(g)) for g in g2]
    ac = autocorr(w)
    va = autocorr(v)
    slope_v, _ = linfit(v)
    # posição do centro da moeda
    cx = np.array([s["cx"] for s in series]); cy = np.array([s["cy"] for s in series])
    OUT["ouro"] = dict(
        width_series=[int(x) for x in w], area_series=[int(a) for a in area], v_series=[float(x) for x in v],
        width_max=int(w.max()), width_min=int(w.min()), width_ratio=round(float(w.min() / w.max()), 3),
        diameter_max_px=int(w.max()), edge_frames=edge_frames, front_frames=front_frames,
        rotations_est=len(edge_frames), half_turns=len(front_frames),
        period_frames_ac=ac[0] if ac else [], period_frames_width=ac[1] if ac else [],
        period_frames_v=va[0] if va else [],
        v_slope_per_s=round(slope_v * fps, 2), v_mean=round(float(v.mean()), 1), v_min=float(v.min()), v_max=float(v.max()),
        cx_range=[round(float(cx.min()), 1), round(float(cx.max()), 1)], cy_range=[round(float(cy.min()), 1), round(float(cy.max()), 1)],
        cx_drift=round(float(cx[-1] - cx[0]), 1), cy_drift=round(float(cy[-1] - cy[0]), 1),
    )

# ───────────────────────── 2. SATURNO ─────────────────────────
def saturno():
    frames, fps = load("Saturno.mp4")
    n = len(frames); H, W = frames[0].shape[:2]
    planet, moon = [], []
    pan = [0.0, 0.0]; prev_top = None
    for i, bgr in enumerate(frames):
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        Y = gray.astype(np.float32) / 255.0
        # planeta+anéis: pixels claros e pouco saturados
        S = hsv[..., 1].astype(np.float32) / 255.0
        bright = ((Y > 0.50) & (S < 0.60)).astype(np.uint8)
        bright = cv2.morphologyEx(bright, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        num, labels, st, cent = cv2.connectedComponentsWithStats(bright, 8)
        if num > 1:
            k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            px, py, pw, ph, parea = st[k]
            pcx, pcy = cent[k]
            cands = []
            for j in range(1, num):
                if j == k: continue
                a = st[j, cv2.CC_STAT_AREA]
                if 120 <= a <= 6000:
                    d = math.hypot(cent[j][0] - pcx, cent[j][1] - pcy)
                    if d > 180: cands.append((d, j, a))
            planet.append(dict(frame=i, x=int(px), y=int(py), w=int(pw), h=int(ph), area=int(parea), cx=float(pcx), cy=float(pcy)))
            if cands:
                cands.sort(reverse=True)
                j = cands[0][1]
                moon.append(dict(frame=i, x=float(cent[j][0]), y=float(cent[j][1]), area=int(cands[0][2])))
        # pan de fundo: faixa superior (céu) via phaseCorrelate
        top = gray[:420, :].astype(np.float32)
        top = cv2.GaussianBlur(top, (0, 0), 3)
        if prev_top is not None:
            (dx, dy), resp = cv2.phaseCorrelate(prev_top, top)
            pan[0] += dx; pan[1] += dy
        prev_top = top
    pcx = np.array([p["cx"] for p in planet]); pcy = np.array([p["cy"] for p in planet])
    pw = np.array([p["w"] for p in planet]); ph = np.array([p["h"] for p in planet])
    mp = [(m["frame"], round(m["x"], 1), round(m["y"], 1)) for m in moon]
    if len(moon) > 2:
        mx = np.array([m["x"] for m in moon]); my = np.array([m["y"] for m in moon])
        moon_span = [round(float(mx.min()), 1), round(float(mx.max()), 1), round(float(my.min()), 1), round(float(my.max()), 1)]
        moon_disp = round(float(math.hypot(mx[-1] - mx[0], my[-1] - my[0])), 1)
        moon_speed = round(float(np.mean(np.hypot(np.diff(mx), np.diff(my))) * fps), 1)
    else:
        moon_span = moon_disp = moon_speed = None
    OUT["saturno"] = dict(
        planet_cx=[round(float(x), 1) for x in pcx], planet_cy=[round(float(y), 1) for y in pcy],
        planet_w=[int(x) for x in pw], planet_h=[int(x) for x in ph],
        planet_cx_range=[round(float(pcx.min()), 1), round(float(pcx.max()), 1)],
        planet_cy_range=[round(float(pcy.min()), 1), round(float(pcy.max()), 1)],
        planet_dx=round(float(pcx[-1] - pcx[0]), 1), planet_dy=round(float(pcy[-1] - pcy[0]), 1),
        planet_area_first=planet[0]["area"], planet_area_last=planet[-1]["area"],
        moon_frames=[m[0] for m in mp], moon_xy=mp, moon_n=len(moon), moon_span=moon_span,
        moon_disp_px=moon_disp, moon_speed_px_s=moon_speed,
        bg_pan_dx=round(pan[0], 1), bg_pan_dy=round(pan[1], 1),
    )

# ───────────────────────── 3. VISÃO COMPUTACIONAL ─────────────────────────
def visao():
    frames, fps = load("Visao-Computacional.mp4")
    n = len(frames); H, W = frames[0].shape[:2]
    laser_y, laser_n, pulse, cyan = [], [], [], []
    rot = {"inner": [], "ring": [], "outer": []}
    prev_half = None
    yy, xx = np.mgrid[0:H // 2, 0:W // 2].astype(np.float32)
    cx, cy = (W / 2) / 2, (H / 2) / 2
    dx = xx - cx; dy = yy - cy; r = np.hypot(dx, dy)
    annuli = {"inner": (r > 45) & (r < 125), "ring": (r > 125) & (r < 205), "outer": (r > 230) & (r < 330)}
    for i, bgr in enumerate(frames):
        half = cv2.resize(bgr, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        b, g, rr = [half[..., k].astype(np.float32) for k in range(3)]
        gray = cv2.cvtColor(half, cv2.COLOR_BGR2GRAY)
        # linha laser vermelha: R alto, G/B baixos
        red = (rr > 170) & (rr - g > 55) & (rr - b > 55) & (g < 150)
        red_u8 = red.astype(np.uint8)
        rows = red_u8.sum(axis=1).astype(np.float32)
        rows_s = cv2.GaussianBlur(rows.reshape(-1, 1), (1, 0), 0).ravel() if False else rows
        py = int(np.argmax(rows)); peak = float(rows[py]); total = float(red.sum())
        # média ponderada das linhas em torno do pico (±40 px half-res)
        lo, hi = max(0, py - 60), min(rows.shape[0], py + 61)
        yc = float((np.arange(lo, hi) * rows[lo:hi]).sum() / max(rows[lo:hi].sum(), 1e-6)) * 2
        laser_y.append(round(yc, 1)); laser_n.append(int(total)); pulse.append(peak * 2)
        # brilho ciano central (pulso): raio 90 px half-res
        m = r < 90
        cyan.append(float(gray[m].mean()))
        if prev_half is not None:
            flow = cv2.calcOpticalFlowFarneback(prev_half, gray, None, 0.5, 4, 25, 4, 7, 1.5, 0)
            fx, fy = flow[..., 0], flow[..., 1]
            tx = -dy / np.maximum(r, 1e-6); ty = dx / np.maximum(r, 1e-6)
            tan = fx * tx + fy * ty
            for name, ann in annuli.items():
                rot[name].append(float(tan[ann].mean() * 2 * fps * 180 / math.pi / np.mean(r[ann]) * 2))
            prev_half = gray
        else:
            prev_half = gray
    ly = np.array(laser_y)
    jumps = [int(i) for i in range(1, n) if abs(ly[i] - ly[i - 1]) > 350]
    sweeps = []
    bounds = [0] + jumps + [n - 1]
    for a, b in zip(bounds[:-1], bounds[1:]):
        if b - a < 3: continue
        seg = ly[a:b + 1]
        slope = float(np.polyfit(np.arange(len(seg)), seg, 1)[0])
        sweeps.append(dict(f0=int(a), f1=int(b), y0=float(seg[0]), y1=float(seg[-1]), slope_px_frame=round(slope, 1), speed_px_s=round(slope * fps, 1)))
    cyan = np.array(cyan)
    ac = autocorr(cyan)
    OUT["visao"] = dict(
        laser_y=[float(x) for x in laser_y], laser_pixels=laser_n, red_pixels_mean=int(np.mean(laser_n)),
        red_pixels_max=int(np.max(laser_n)), sweeps=sweeps, n_sweeps=len(sweeps),
        jump_frames=[int(j) for j in jumps],
        laser_speed_mean_px_s=round(float(np.mean([abs(s["speed_px_s"]) for s in sweeps])), 1) if sweeps else None,
        laser_y_range=[float(ly.min()), float(ly.max())],
        cyan_series=[round(float(x), 2) for x in cyan], cyan_mean=round(float(cyan.mean()), 2),
        cyan_min=float(cyan.min()), cyan_max=float(cyan.max()),
        cyan_peaks=ac[0] if ac else [], cyan_ac=ac[1] if ac else [],
        rot_deg_s={k: round(float(np.mean(v)), 2) for k, v in rot.items()},
        rot_deg_s_abs={k: round(float(np.mean(np.abs(v))), 2) for k, v in rot.items()},
    )

ouro(); saturno(); visao()
with open(os.path.join(BASE, "analise2.json"), "w") as fh:
    json.dump(OUT, fh, ensure_ascii=False)

o = OUT["ouro"]
print("OURO: width max/min", o["width_max"], o["width_min"], "ratio", o["width_ratio"])
print("  edge frames (perfil):", o["edge_frames"], "| front frames:", o["front_frames"])
print("  autocorr width:", o["period_frames_ac"], "| autocorr V:", o["period_frames_v"])
print("  V mean/min/max:", o["v_mean"], o["v_min"], o["v_max"], "slope/s", o["v_slope_per_s"])
print("  centro cx/cy range:", o["cx_range"], o["cy_range"], "drift", o["cx_drift"], o["cy_drift"])
print("  width series:", o["width_series"])
print("  v series:", o["v_series"])

s = OUT["saturno"]
print("\nSATURNO: planet cx range", s["planet_cx_range"], "cy range", s["planet_cy_range"], "dx/dy", s["planet_dx"], s["planet_dy"])
print("  w", s["planet_w"][0], "->", s["planet_w"][-1], "h", s["planet_h"][0], "->", s["planet_h"][-1], "area", s["planet_area_first"], "->", s["planet_area_last"])
print("  moon n", s["moon_n"], "span", s["moon_span"], "disp", s["moon_disp_px"], "speed px/s", s["moon_speed_px_s"])
print("  moon xy sample:", s["moon_xy"][:4], "...", s["moon_xy"][-4:])
print("  bg pan dx/dy:", s["bg_pan_dx"], s["bg_pan_dy"])
print("  planet cx:", s["planet_cx"][::10], "\n  planet cy:", s["planet_cy"][::10])

v = OUT["visao"]
print("\nVISÃO: sweeps", v["n_sweeps"], "jumps", v["jump_frames"], "speed mean", v["laser_speed_mean_px_s"], "y range", v["laser_y_range"])
for sw in v["sweeps"]: print("   ", sw)
print("  laser_y every 3:", v["laser_y"][::3])
print("  red pixels mean/max:", v["red_pixels_mean"], v["red_pixels_max"])
print("  cyan mean/min/max:", v["cyan_mean"], v["cyan_min"], v["cyan_max"], "peaks", v["cyan_peaks"])
print("  cyan every 3:", v["cyan_series"][::3])
print("  rot deg/s (mean signed):", v["rot_deg_s"], "| abs:", v["rot_deg_s_abs"])
