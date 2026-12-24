#!/usr/bin/env python3
"""Análise quantitativa de cor, luz, movimento e ritmo dos 3 vídeos.
Gera analise.json + imagens auxiliares (paletas, frame médio, mapa de movimento)."""
import cv2, numpy as np, json, os, math

BASE = os.path.dirname(os.path.abspath(__file__))
VIDEOS = [
    ("ouro-xauusd", "Ouro-XAUUSD.mp4"),
    ("saturno", "Saturno.mp4"),
    ("visao-computacional", "Visao-Computacional.mp4"),
]
os.makedirs(os.path.join(BASE, "imagens"), exist_ok=True)

def hexc(rgb):
    return "#%02X%02X%02X" % tuple(int(round(max(0, min(255, c)))) for c in rgb)

def stats(a):
    a = np.asarray(a, dtype=np.float64)
    return dict(mean=float(a.mean()), std=float(a.std()), min=float(a.min()), max=float(a.max()),
                p5=float(np.percentile(a, 5)), p50=float(np.percentile(a, 50)), p95=float(np.percentile(a, 95)))

def autocorr_peaks(sig, min_lag=3):
    s = np.asarray(sig, dtype=np.float64); s = s - s.mean()
    den = (s * s).sum()
    if den <= 1e-12: return []
    ac = np.array([1.0] + [float((s[:-k] * s[k:]).sum() / den) for k in range(1, len(s))])
    peaks = []
    for k in range(min_lag, len(ac) - 1):
        if ac[k] > ac[k - 1] and ac[k] >= ac[k + 1] and ac[k] > 0.15:
            peaks.append((k, round(float(ac[k]), 3)))
    peaks.sort(key=lambda p: -p[1])
    return peaks[:6]

def palette(samples, k=6):
    data = np.float32(samples)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    _, labels, centers = cv2.kmeans(data, k, None, crit, 4, cv2.KMEANS_PP_CENTERS)
    labels = labels.ravel()
    out = []
    for j in range(k):
        w = float((labels == j).mean())
        c = centers[j]
        hsv = cv2.cvtColor(np.uint8([[c[::-1]]]), cv2.COLOR_BGR2HSV)[0, 0]
        out.append(dict(hex=hexc(c), rgb=[int(round(x)) for x in c], weight=round(w, 4),
                        hsv=[int(hsv[0] * 2), int(hsv[1] / 2.55), int(hsv[2] / 2.55)]))
    out.sort(key=lambda d: -d["weight"])
    return out

def save_palette_strip(pal, path, w=1200, h=180):
    img = np.zeros((h, w, 3), np.uint8)
    x = 0
    for p in pal:
        x2 = x + int(round(p["weight"] * w))
        if x2 <= x: continue
        img[:, x:x2] = p["rgb"][::-1]
        x = x2
    img[:, x:] = pal[-1]["rgb"][::-1]
    cv2.imwrite(path, img)

def analyze(slug, fname):
    path = os.path.join(BASE, fname)
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS)
    rows = []
    prev_small = None
    small_grays = []
    samples = []
    flow_mag, flow_dx, flow_dy, flow_tan = [], [], [], []
    mad_list = []
    avg_acc = None
    motion_acc = None
    i = 0
    W = H = None
    while True:
        ok, bgr = cap.read()
        if not ok: break
        if W is None:
            H, W = bgr.shape[:2]
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        f = rgb.astype(np.float32) / 255.0
        R, G, B = f[..., 0], f[..., 1], f[..., 2]
        Y = 0.2126 * R + 0.7152 * G + 0.0722 * B
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
        Hh, Ss, Vv = hsv[..., 0] * 2.0, hsv[..., 1] / 255.0, hsv[..., 2] / 255.0  # H em graus 0..360

        Ys = Y[::4, ::4]
        p1, p5, p50, p95, p99 = np.percentile(Ys, [1, 5, 50, 95, 99])
        # grid 3x3
        gh, gw = H // 3, W // 3
        grid = [[float(Y[r * gh:(r + 1) * gh, c * gw:(c + 1) * gw].mean()) for c in range(3)] for r in range(3)]
        center = float(Y[gh:2 * gh, gw:2 * gw].mean())
        corners = float(np.mean([Y[:gh // 2, :gw // 2].mean(), Y[:gh // 2, -gw // 2:].mean(),
                                 Y[-gh // 2:, :gw // 2].mean(), Y[-gh // 2:, -gw // 2:].mean()]))
        # tintas por zona de luminância
        sh_mask = Y < np.percentile(Ys, 20)
        hi_mask = Y > np.percentile(Ys, 90)
        sh_tint = (R[sh_mask].mean(), G[sh_mask].mean(), B[sh_mask].mean())
        hi_tint = (R[hi_mask].mean(), G[hi_mask].mean(), B[hi_mask].mean())
        # matiz
        sat_mask = (Ss > 0.2) & (Vv > 0.15)
        warm = float((sat_mask & ((Hh < 60) | (Hh >= 320))).mean())
        green = float((sat_mask & (Hh >= 60) & (Hh < 150)).mean())
        cyan = float((sat_mask & (Hh >= 150) & (Hh < 200)).mean())
        blue = float((sat_mask & (Hh >= 200) & (Hh < 270)).mean())
        magenta = float((sat_mask & (Hh >= 270) & (Hh < 320)).mean())
        # nitidez / bordas
        lap = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        edges = cv2.Canny(gray, 80, 160)
        edge_density = float((edges > 0).mean())
        # colorfulness (Hasler & Süsstrunk)
        rg = R - G; yb = 0.5 * (R + G) - B
        colorful = float(math.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * math.sqrt(rg.mean() ** 2 + yb.mean() ** 2))

        rows.append(dict(
            frame=i, t=round(i / fps, 4),
            luma_mean=float(Y.mean()), luma_std=float(Y.std()),
            luma_p1=float(p1), luma_p5=float(p5), luma_p50=float(p50), luma_p95=float(p95), luma_p99=float(p99),
            dark_pct=float((Ys < 0.08).mean()), shadow_pct=float((Ys < 0.20).mean()),
            mid_pct=float(((Ys >= 0.20) & (Ys < 0.70)).mean()), highlight_pct=float((Ys >= 0.70).mean()),
            clipped_pct=float((Ys > 0.96).mean()),
            r_mean=float(R.mean()), g_mean=float(G.mean()), b_mean=float(B.mean()),
            rb_ratio=float(R.mean() / max(B.mean(), 1e-6)),
            sat_mean=float(Ss.mean()), sat_median=float(np.median(Ss)), val_mean=float(Vv.mean()),
            colorfulness=colorful, sharpness_lap=lap, edge_density=edge_density,
            grid=grid, center_luma=center, corners_luma=corners, vignette=float(corners / max(center, 1e-6)),
            shadow_tint=[float(x) for x in sh_tint], highlight_tint=[float(x) for x in hi_tint],
            warm=warm, green=green, cyan=cyan, blue=blue, magenta=magenta,
        ))

        # amostras p/ paleta
        if i % 5 == 0:
            samples.append(rgb[::12, ::12].reshape(-1, 3))
        # frame médio
        if avg_acc is None:
            avg_acc = np.zeros_like(f); motion_acc = np.zeros(Y.shape, np.float32)
        avg_acc += f

        # movimento
        small = cv2.resize(gray, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
        tiny = cv2.resize(gray, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
        small_grays.append(tiny)
        if prev_small is not None:
            mad = float(np.abs(small.astype(np.float32) - prev_small.astype(np.float32)).mean() / 255.0)
            mad_list.append(mad)
            motion_acc += np.abs(Y - prev_Y)
            flow = cv2.calcOpticalFlowFarneback(prev_small, small, None, 0.5, 3, 21, 3, 5, 1.2, 0)
            fx, fy = flow[..., 0], flow[..., 1]
            mag = np.hypot(fx, fy)
            flow_mag.append(float(mag.mean() * 4))  # px/frame em resolução completa
            flow_dx.append(float(np.median(fx) * 4)); flow_dy.append(float(np.median(fy) * 4))
            # componente tangencial (rotação em torno do centro)
            cy, cx = small.shape[0] / 2, small.shape[1] / 2
            yy, xx = np.mgrid[0:small.shape[0], 0:small.shape[1]].astype(np.float32)
            dx, dy = xx - cx, yy - cy
            r = np.hypot(dx, dy)
            ann = (r > 40) & (r < 115)
            tx, ty = -dy / np.maximum(r, 1e-6), dx / np.maximum(r, 1e-6)
            tan = fx * tx + fy * ty
            flow_tan.append(float(tan[ann].mean() * 4))
        prev_small = small
        prev_Y = Y
        i += 1
    cap.release()
    n = len(rows)
    avg_frame = (avg_acc / n * 255).astype(np.uint8)
    cv2.imwrite(os.path.join(BASE, "imagens", f"avg-{slug}.jpg"), cv2.cvtColor(avg_frame, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
    mm = motion_acc / max(n - 1, 1)
    mm = np.clip(mm / max(np.percentile(mm, 99.5), 1e-6) * 255, 0, 255).astype(np.uint8)
    mm = cv2.applyColorMap(mm, cv2.COLORMAP_INFERNO)
    cv2.imwrite(os.path.join(BASE, "imagens", f"motion-{slug}.jpg"), mm, [cv2.IMWRITE_JPEG_QUALITY, 90])

    # ── agregação ──
    keys = ["luma_mean", "luma_std", "luma_p1", "luma_p5", "luma_p50", "luma_p95", "luma_p99", "dark_pct", "shadow_pct",
            "mid_pct", "highlight_pct", "clipped_pct", "r_mean", "g_mean", "b_mean", "rb_ratio", "sat_mean", "sat_median",
            "val_mean", "colorfulness", "sharpness_lap", "edge_density", "center_luma", "corners_luma", "vignette",
            "warm", "green", "cyan", "blue", "magenta"]
    agg = {k: stats([r[k] for r in rows]) for k in keys}
    grid_mean = np.mean(np.array([r["grid"] for r in rows]), axis=0)
    sh = np.mean(np.array([r["shadow_tint"] for r in rows]), axis=0) * 255
    hi = np.mean(np.array([r["highlight_tint"] for r in rows]), axis=0) * 255

    pal = palette(np.concatenate(samples, axis=0), k=6)
    save_palette_strip(pal, os.path.join(BASE, "imagens", f"palette-{slug}.png"))

    # cortes / planos
    mad = np.array(mad_list)
    cuts = [int(k + 1) for k in range(len(mad)) if mad[k] > max(0.20, mad.mean() + 6 * mad.std())]
    # auto-similaridade com o frame 0
    g0 = small_grays[0].astype(np.float32).ravel(); g0 = g0 - g0.mean()
    sim = []
    for g in small_grays:
        gg = g.astype(np.float32).ravel(); gg = gg - gg.mean()
        sim.append(float((g0 * gg).sum() / (np.linalg.norm(g0) * np.linalg.norm(gg) + 1e-9)))
    sim_peaks = [(k, round(sim[k], 3)) for k in range(3, n - 1) if sim[k] > sim[k - 1] and sim[k] >= sim[k + 1]]
    sim_peaks.sort(key=lambda p: -p[1])

    out = dict(slug=slug, file=fname, width=W, height=H, fps=fps, frames=n, duration=n / fps,
               bitrate=None, agg=agg, grid_mean=grid_mean.tolist(),
               shadow_tint_hex=hexc(sh), shadow_tint_rgb=[round(float(x), 1) for x in sh],
               highlight_tint_hex=hexc(hi), highlight_tint_rgb=[round(float(x), 1) for x in hi],
               palette=pal,
               motion=dict(mad_mean=float(mad.mean()), mad_max=float(mad.max()), mad_max_frame=int(mad.argmax() + 1),
                           mad_min=float(mad.min()), mad_std=float(mad.std()),
                           flow_mag_mean=float(np.mean(flow_mag)), flow_mag_max=float(np.max(flow_mag)),
                           flow_mag_p95=float(np.percentile(flow_mag, 95)),
                           flow_dx_mean=float(np.mean(flow_dx)), flow_dy_mean=float(np.mean(flow_dy)),
                           flow_dx_total=float(np.sum(flow_dx)), flow_dy_total=float(np.sum(flow_dy)),
                           flow_tan_mean=float(np.mean(flow_tan)),
                           flow_tan_deg_s=float(np.degrees(np.mean(flow_tan) / 4 / 90) * fps) if False else float(np.degrees(np.mean(flow_tan) / 90) * fps),
                           mad_series=[round(float(x), 4) for x in mad]),
               cuts=cuts, shots=len(cuts) + 1, shot_durations=[round(n / fps / (len(cuts) + 1), 3)] * (len(cuts) + 1),
               sim_frame0=[round(x, 3) for x in sim], sim_peaks=sim_peaks[:8],
               luma_series=[round(r["luma_mean"], 4) for r in rows],
               luma_autocorr=autocorr_peaks([r["luma_mean"] for r in rows]),
               rows=rows)
    return out

results = {}
for slug, fname in VIDEOS:
    print("Analisando", fname, "...", flush=True)
    results[slug] = analyze(slug, fname)

with open(os.path.join(BASE, "analise.json"), "w") as fh:
    json.dump(results, fh, ensure_ascii=False)

# ── resumo no terminal ──
for slug, r in results.items():
    a = r["agg"]
    print(f"\n=== {slug} ({r['width']}x{r['height']}, {r['fps']} fps, {r['frames']} frames, {r['duration']:.3f}s)")
    print(f"  luma mean {a['luma_mean']['mean']:.3f} std {a['luma_mean']['std']:.3f} | p5 {a['luma_p5']['mean']:.3f} p50 {a['luma_p50']['mean']:.3f} p95 {a['luma_p95']['mean']:.3f} p99 {a['luma_p99']['mean']:.3f}")
    print(f"  dark {a['dark_pct']['mean']*100:.1f}% shadow {a['shadow_pct']['mean']*100:.1f}% mid {a['mid_pct']['mean']*100:.1f}% high {a['highlight_pct']['mean']*100:.1f}% clip {a['clipped_pct']['mean']*100:.2f}%")
    print(f"  RGB mean ({a['r_mean']['mean']*255:.1f},{a['g_mean']['mean']*255:.1f},{a['b_mean']['mean']*255:.1f}) R/B {a['rb_ratio']['mean']:.2f} | sat {a['sat_mean']['mean']*100:.1f}% med {a['sat_median']['mean']*100:.1f}% | colorfulness {a['colorfulness']['mean']:.3f}")
    print(f"  sharp lap {a['sharpness_lap']['mean']:.0f} | edges {a['edge_density']['mean']*100:.2f}% | vignette {a['vignette']['mean']:.2f} | center {a['center_luma']['mean']:.3f} corners {a['corners_luma']['mean']:.3f}")
    print(f"  hue shares: warm {a['warm']['mean']*100:.1f}% green {a['green']['mean']*100:.1f}% cyan {a['cyan']['mean']*100:.1f}% blue {a['blue']['mean']*100:.1f}% magenta {a['magenta']['mean']*100:.1f}%")
    print(f"  shadow tint {r['shadow_tint_hex']} {r['shadow_tint_rgb']} | highlight tint {r['highlight_tint_hex']} {r['highlight_tint_rgb']}")
    print(f"  palette: " + ", ".join(f"{p['hex']}({p['weight']*100:.0f}%)" for p in r["palette"]))
    print(f"  grid luma: " + " / ".join(" ".join(f"{v:.3f}" for v in row) for row in r["grid_mean"]))
    m = r["motion"]
    print(f"  MAD mean {m['mad_mean']:.4f} max {m['mad_max']:.4f}@{m['mad_max_frame']} | flow mag mean {m['flow_mag_mean']:.2f}px/f max {m['flow_mag_max']:.2f} p95 {m['flow_mag_p95']:.2f}")
    print(f"  flow global dx {m['flow_dx_mean']:.2f} dy {m['flow_dy_mean']:.2f} px/f | total dx {m['flow_dx_total']:.1f} dy {m['flow_dy_total']:.1f} | tan {m['flow_tan_mean']:.2f}px/f ({m['flow_tan_deg_s']:.1f} deg/s)")
    print(f"  cuts {r['cuts']} shots {r['shots']} | sim peaks {r['sim_peaks']} | luma autocorr {r['luma_autocorr']}")
