#!/usr/bin/env python3
"""One plot set per CSV: route map, speed trace, rpm/gear, accel vs speed.

Writes figures/per_run/<run>/ and an index README.md.
Run: python plot_each.py
"""
import os, re, glob
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
import nfsu_analyze as A

LABELS = {
    "5speed-fullbuild-nowide-downhill":            "5-sp full-build downhill A",
    "5speed-fullbuild-nowide-downhill2":           "5-sp full-build downhill B",
    "loosy-5speed-downhill-noaero":                "5-sp downhill old (no aero)",
    "loosy-5speed-downhill-noaero-2":              "5-sp downhill old #2 (no aero)",
    "loosy-5speed-uphill-noaero":                  "5-sp uphill old (no aero)",
    "loosy-6speed-accel-downhill-noaero":          "6-sp accel downhill old (no aero)",
    "loosy-6speed-accel-uphill-noaero":            "6-sp accel uphill old (no aero)",
    "blackbox-20261212_103948-749-mikk-corolla-deadfall-junction-downhill": "6-sp downhill A",
    "blackbox-20261212_104752-646-mikk-corolla-deadfall-junction-downhill-2m16s840ms": "6-sp downhill B",
    "blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill": "6-sp uphill A",
    "blackbox-20261212_105159-222-mikk-corolla-deadfall-junction-uphill": "6-sp uphill B",
}

def slug(name):
    s = name.lower()
    m = re.search(r'blackbox-\d{8}_(\d{6})-\d+-mikk-corolla-(.*)', s)
    if m:
        s = m.group(1) + "-" + m.group(2)
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s[:70]

def merge_hits(hits, gap=1.5):
    """Collapse hits that belong to one crash into the hardest one."""
    out = []
    for im in sorted(hits, key=lambda z: z['t']):
        if out and im['t'] - out[-1]['t'] < gap:
            if im['dv'] > out[-1]['dv']:
                out[-1] = im
        else:
            out.append(im)
    return out

def route_breaks(P, V, jump=5.0):
    br = []
    for i in range(len(P)-1):
        d = float(np.linalg.norm(P[i+1] - P[i]))
        if d > jump or (V[i] > 5 and V[i+1] < 0.5):
            br.append(i)
    return br

def route_segments(P, V, jump=5.0):
    """Index runs of consecutive samples, split where a fall/teleport skips the car."""
    segs, cur = [], []
    for i in range(len(P)-1):
        d = float(np.linalg.norm(P[i+1] - P[i]))
        cut = d > jump or (V[i] > 5 and V[i+1] < 0.5)
        if cut:
            if len(cur) > 1: segs.append(np.array(cur))
            cur = []
        else:
            if not cur: cur = [i]
            cur.append(i+1)
    if len(cur) > 1: segs.append(np.array(cur))
    return segs

def close_points(a, im, tag):
    i = int(np.argmin(np.abs(a['T'] - im['t'])))
    return a['T'][i], a['V'][i], a['P'][i]

def plot_run(path, outdir):
    a = A.analyse(path)
    key = os.path.splitext(os.path.basename(path))[0]
    label = LABELS.get(key, key)
    T, V, P = a['T'], a['V'], a['P']
    t0 = T[0]; te = T - t0; kmh = V * 3.6
    hard = merge_hits([im for im in a['impacts'] if im['dv'] > 6])
    os.makedirs(outdir, exist_ok=True)

    # 1) route coloured by speed
    x, y = P[:, 0], P[:, 1]
    segs, cols = [], []
    for idx in route_segments(P, V):
        segs += [P[idx[i:i+2], :2] for i in range(len(idx)-1)]
        cols += [(kmh[idx[i]]+kmh[idx[i+1]])/2 for i in range(len(idx)-1)]
    fig, ax = plt.subplots(figsize=(7.2, 7.2))
    lc = LineCollection(segs, array=np.array(cols), cmap="viridis", linewidth=2.6)
    ax.add_collection(lc); cb = fig.colorbar(lc, ax=ax, shrink=.85); cb.set_label("km/h")
    ax.plot(x[0], y[0], "o", color="k", ms=8)
    ax.annotate("Start", (x[0], y[0]), xytext=(6, 6), textcoords="offset points", fontsize=9)
    offsets = [(9, -16), (9, 12), (-9, 14), (-9, -18)]
    for k, im in enumerate(hard):
        t, v, p = close_points(a, im, "hit")
        big = im['dv'] > 30
        ax.plot(p[0], p[1], "X", color="crimson" if big else "orange", ms=11)
        right = p[0] > (x.min()+x.max())/2
        dx, dy = offsets[k % len(offsets)]
        if right: dx = -dx
        ax.annotate("%s %.1f m/s\n%.0f km/h" % ("Crash" if big else "Hit", im['dv'], v*3.6),
                    (p[0], p[1]), xytext=(dx, dy), textcoords="offset points",
                    fontsize=8, ha="right" if right else "left")
    for f in a['falls']:
        i = int(np.argmin(np.abs(T - f['t'])))
        ax.plot(P[i,0], P[i,1], "v", color="deepskyblue", ms=9)
    # Mark the skipped (teleported) bits of the route explicitly
    br = route_breaks(P, V)
    for k, i in enumerate(br):
        ax.plot([P[i,0], P[i+1,0]], [P[i,1], P[i+1,1]], ls=(0, (1, 2)),
                color="#00a6d6", lw=1.2, alpha=.85)
        ax.plot([P[i,0], P[i+1,0]], [P[i,1], P[i+1,1]], "o", mfc="none",
                mec="#00a6d6", ms=5, mew=1)
        if k < 3:
            ax.annotate("skip", ((P[i,0]+P[i+1,0])/2, (P[i,1]+P[i+1,1])/2),
                        xytext=(5, 5), textcoords="offset points", fontsize=7, color="#0088b0")
    ax.margins(0.14)
    ax.set_aspect("equal"); ax.set_xlabel("x (m)"); ax.set_ylabel("y (m)")
    ax.plot([], [], "o", mfc="none", mec="#00a6d6", ms=5, label="skipped by fall/teleport")
    ax.legend(fontsize=7.5, loc="lower right")
    ax.set_title("%s - route (dotted = skipped by a fall, not driven)" % label, fontsize=10)
    fig.tight_layout(); fig.savefig(os.path.join(outdir, "1_route_speed.png"), dpi=140); plt.close(fig)

    # 2) speed trace coloured by gear
    fig, ax = plt.subplots(figsize=(12, 4.4))
    cmap = plt.cm.viridis
    for g in sorted(set(a['gear'].tolist())):
        if g < 1: continue
        m = a['gear'] == g
        ax.scatter(te[m], kmh[m], s=2, color=cmap(g/max(1, max(a['gear']))), label="g%d" % g)
    for im in hard:
        i = int(np.argmin(np.abs(T - im['t'])))
        big = im['dv'] > 30
        col = "crimson" if big else "darkorange"
        ax.axvline(te[i], color=col, ls="--", lw=1)
        ax.annotate("%s\n%.1f m/s" % ("Crash" if big else "Hit", im['dv']),
                    (te[i], kmh[i]), xytext=(5, -38), textcoords="offset points", fontsize=8, color=col)
    for f in a['falls']:
        ax.axvline(f['t']-t0, color="deepskyblue", ls=":", lw=1)
    ax.set_xlabel("elapsed (s)"); ax.set_ylabel("km/h")
    ax.set_title("%s - speed (max %.0f km/h in gear %d); dashed = hit >6 m/s, dotted = fall" %
                 (label, a['maxv']*3.6, a['gear'][int(np.argmax(V))]), fontsize=10)
    ax.legend(fontsize=7, ncol=6, loc="lower right"); ax.grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(outdir, "2_speed_trace.png"), dpi=140); plt.close(fig)

    # 3) rpm + gear
    fig, axs = plt.subplots(2, 1, figsize=(12, 5.2), sharex=True)
    axs[0].plot(te, a['rpm'], lw=.8, color="#333")
    axs[0].axhline(a['redline'], color="crimson", ls=":", lw=1, label="redline %.0f" % a['redline'])
    axs[0].set_ylabel("rpm"); axs[0].legend(fontsize=8, loc="upper right"); axs[0].grid(alpha=.3)
    axs[1].step(te, a['gear'], where="post", color="#1f77b4")
    axs[1].set_ylabel("gear"); axs[1].set_xlabel("elapsed (s)"); axs[1].grid(alpha=.3)
    fig.suptitle("%s - rpm and gear" % label, fontsize=10)
    fig.tight_layout(); fig.savefig(os.path.join(outdir, "3_rpm_gear.png"), dpi=140); plt.close(fig)

    # 4) accel vs speed (all clean samples + 10 m/s medians)
    m = a['clean']
    fig, ax = plt.subplots(figsize=(10, 4.8))
    ax.scatter(V[m], a['acc'][m], s=3, alpha=.18, color="#1f77b4", label="clean samples")
    xs, ys = [], []
    for lo in range(0, 80, 10):
        mm = m & (V >= lo) & (V < lo+10)
        if mm.sum() > 20:
            xs.append(lo+5); ys.append(np.median(a['acc'][mm]))
    ax.plot(xs, ys, "o-", color="crimson", label="10 m/s median")
    ax.axhline(0, color="k", lw=.6)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("actual accel (m/s^2)")
    ax.set_title("%s - acceleration vs speed (clean full throttle)" % label, fontsize=10)
    ax.set_ylim(-4, 16); ax.legend(fontsize=8); ax.grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(outdir, "4_accel_vs_speed.png"), dpi=140); plt.close(fig)

    return dict(label=label, key=key, outdir=outdir, run=a, hard=hard)

def main():
    base = "figures/per_run"; os.makedirs(base, exist_ok=True)
    rows = []
    for path in sorted(glob.glob("*.csv")):
        key = os.path.splitext(os.path.basename(path))[0]
        outdir = os.path.join(base, slug(key))
        r = plot_run(path, outdir); rows.append(r)
        print("wrote", outdir)
    # ---- all routes overlaid: they are the same track, gaps are fall skips
    fig, ax = plt.subplots(figsize=(9, 8))
    seen = {}
    for r in rows:
        a = r['run']; P, V = a['P'], a['V']
        down = "downhill" in r['label']
        col = "#1f77b4" if down else "#ff7f0e"
        for idx in route_segments(P, V):
            ax.plot(P[idx, 0], P[idx, 1], color=col, lw=0.9, alpha=.35)
        seen.setdefault("down" if down else "up", []).append(P[0, :2])
    for key, col, txt, off in (("down", "#1f77b4", "downhill runs start here", (10, 10)),
                               ("up", "#ff7f0e", "uphill runs start here", (10, -18))):
        pts = np.array(seen.get(key, []))
        if len(pts):
            ax.plot(pts[:, 0], pts[:, 1], "o", color=col, ms=6)
            ax.annotate(txt, pts.mean(0), fontsize=9, color=col,
                        xytext=off, textcoords="offset points")
    ax.plot([], [], color="#1f77b4", label="downhill"); ax.plot([], [], color="#ff7f0e", label="uphill")
    ax.legend(fontsize=9, loc="upper left")
    ax.margins(0.08); ax.set_aspect("equal")
    ax.set_xlabel("x (m)"); ax.set_ylabel("y (m)")
    ax.set_title("All runs trace the same road; line breaks are fall/teleport skips")
    ax.grid(alpha=.2)
    fig.tight_layout(); fig.savefig(os.path.join(base, "0_routes_overlay.png"), dpi=140); plt.close(fig)
    print("wrote", os.path.join(base, "0_routes_overlay.png"))

    # index
    L = ["# Per-run plots\n", "Each folder has 1_route_speed, 2_speed_trace, 3_rpm_gear, 4_accel_vs_speed.\n",
         "| run | time s | dist m | avg km/h | max km/h | top gear | falls | hits >6 | folder |",
         "|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        a = r['run']
        L.append("| %s | %.1f | %.0f | %.0f | %.0f | %d | %d | %d | `%s` |" % (
            r['label'], a['dur'], a['dist'], a['avgv']*3.6, a['maxv']*3.6,
            a['gear'][int(np.argmax(a['V']))], len(a['falls']), len(r['hard']), r['outdir']))
    open(os.path.join(base, "README.md"), "w").write("\n".join(L)+"\n")
    print("wrote", os.path.join(base, "README.md"))

if __name__ == "__main__":
    main()
