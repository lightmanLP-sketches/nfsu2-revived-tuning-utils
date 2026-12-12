#!/usr/bin/env python3
"""One demonstrative dashboard on the common Deadfall Junction track.

Shows: the shared route coloured by the fastest run's speed; race pace vs
distance for every run; time delta to the fastest downhill; speed vs distance.
Writes figures/common_track_dashboard.png
"""
import os, glob
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
from matplotlib.gridspec import GridSpec
import nfsu_analyze as A

# label, colour, linestyle, emphasis (new runs solid, old faded)
DOWN = [
    ("5speed-fullbuild-nowide-downhill2.csv",          "5-sp full-build B", "#1f56c4", "-",  3.0),
    ("5speed-fullbuild-nowide-downhill.csv",           "5-sp full-build A", "#4f8fe0", "--", 2.0),
    ("blackbox-20261212_103948-749-mikk-corolla-deadfall-junction-downhill.csv",
                                                       "6-sp downhill A",   "#d62728", "-",  1.6),
    ("blackbox-20261212_104752-646-mikk-corolla-deadfall-junction-downhill-2m16s840ms.csv",
                                                       "6-sp downhill B",   "#ff7f0e", "--", 1.4),
    ("loosy-5speed-downhill-noaero-2.csv",             "5-sp old #2",       "#9aa0a6", "-",  1.0),
    ("loosy-5speed-downhill-noaero.csv",               "5-sp old",          "#9aa0a6", "--", 1.0),
    ("loosy-6speed-accel-downhill-noaero.csv",         "6-sp old",          "#9aa0a6", ":",  1.0),
]
UP = [
    ("blackbox-20261212_105159-222-mikk-corolla-deadfall-junction-uphill.csv", "6-sp uphill B", "#2ca02c", "-", 2.2),
    ("blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill.csv", "6-sp uphill A", "#8c564b", "--", 1.6),
    ("loosy-5speed-uphill-noaero.csv",                  "5-sp old uphill",   "#b7bcc2", ":",  1.0),
    ("loosy-6speed-accel-uphill-noaero.csv",            "6-sp old uphill",   "#b7bcc2", "--", 1.0),
]

def route_breaks(P, V, jump=5.0):
    br = []
    for i in range(len(P)-1):
        d = float(np.linalg.norm(P[i+1] - P[i]))
        if d > jump or (V[i] > 5 and V[i+1] < 0.5):
            br.append(i)
    return br

def route_segments(P, V, jump=5.0):
    segs, cur = [], []
    for i in range(len(P)-1):
        d = float(np.linalg.norm(P[i+1]-P[i]))
        if d > jump or (V[i] > 5 and V[i+1] < 0.5):
            if len(cur) > 1: segs.append(np.array(cur))
            cur = []
        else:
            if not cur: cur = [i]
            cur.append(i+1)
    if len(cur) > 1: segs.append(np.array(cur))
    return segs

def load(spec):
    out = []
    for path, label, colour, ls, lw in spec:
        if not os.path.exists(path):
            print("missing", path); continue
        a = A.analyse(path)
        a.update(label=label, colour=colour, ls=ls, lw=lw,
                 d=a['D']-a['D'][0], t=a['T']-a['T'][0], kmh=a['V']*3.6)
        out.append(a)
    return out

def main():
    os.makedirs("figures", exist_ok=True)
    down = load(DOWN); up = load(UP)
    fast = down[0]
    allruns = down + up

    fig = plt.figure(figsize=(16.5, 12.2))
    gs = GridSpec(2, 2, figure=fig, width_ratios=[1.05, 1], height_ratios=[1.05, 1],
                  hspace=0.24, wspace=0.20)

    # ------------------------------------------------------------------ (a) route
    ax = fig.add_subplot(gs[0, 0])
    for a in allruns[1:]:
        for idx in route_segments(a['P'], a['V']):
            ax.plot(a['P'][idx, 0], a['P'][idx, 1], color="#8d949b", lw=0.6, alpha=.28)
    P, V = fast['P'], fast['V']
    segs, cols = [], []
    for idx in route_segments(P, V):
        segs += [P[idx[i:i+2], :2] for i in range(len(idx)-1)]
        cols += [(fast['kmh'][idx[i]]+fast['kmh'][idx[i+1]])/2 for i in range(len(idx)-1)]
    lc = LineCollection(segs, array=np.array(cols), cmap="viridis", linewidth=3.0)
    ax.add_collection(lc)
    cb = fig.colorbar(lc, ax=ax, shrink=.82, pad=.02); cb.set_label("km/h")
    ax.plot(P[0, 0], P[0, 1], "o", color="k", ms=9)
    ax.annotate("Start", (P[0, 0], P[0, 1]), xytext=(7, 7), textcoords="offset points", fontsize=9)
    ax.plot(P[-1, 0], P[-1, 1], "s", color="k", ms=7)
    ax.annotate("Finish", (P[-1, 0], P[-1, 1]), xytext=(-40, 8), textcoords="offset points", fontsize=9)
    hard = []
    for im in fast['impacts']:
        if im['dv'] > 6:
            if hard and im['t']-hard[-1]['t'] < 1.5:
                if im['dv'] > hard[-1]['dv']: hard[-1] = im
            else: hard.append(im)
    for im in hard:
        i = int(np.argmin(np.abs(fast['T']-im['t'])))
        big = im['dv'] > 30
        ax.plot(P[i, 0], P[i, 1], "X", color="crimson" if big else "orange", ms=12)
        ax.annotate("%s %.1f m/s" % ("Crash" if big else "Wall hit", im['dv']),
                    (P[i, 0], P[i, 1]), xytext=(10, -14), textcoords="offset points", fontsize=8.5,
                    color="crimson" if big else "darkorange")
    # every run's skipped/teleported bit, marked on the shared map
    skip_pts = []
    for a in allruns[1:]:
        for i in route_breaks(a['P'], a['V']):
            skip_pts.append(((a['P'][i,0]+a['P'][i+1,0])/2, (a['P'][i,1]+a['P'][i+1,1])/2))
            ax.plot([a['P'][i,0], a['P'][i+1,0]], [a['P'][i,1], a['P'][i+1,1]],
                    ls=(0, (1, 2)), color="#00a6d6", lw=1.0, alpha=.55)
    if skip_pts:
        sp = np.array(skip_pts)
        ax.plot(sp[:, 0], sp[:, 1], "o", mfc="none", mec="#00a6d6", ms=6, mew=1.1,
                label="skips (fall/teleport)")
        ax.legend(fontsize=8, loc="lower right")
    ax.margins(0.10); ax.set_aspect("equal")
    ax.set_xlabel("x (m)"); ax.set_ylabel("y (m)")
    ax.set_title("(a) Common road coloured by the fastest run's speed\n"
                 "grey = other runs; dotted + circles = skipped by a fall, not driven", fontsize=10, loc="left")

    # ------------------------------------------------------------------ (b) pace
    ax = fig.add_subplot(gs[0, 1])
    for a in allruns:
        ax.plot(a['d']/1000, a['t'], color=a['colour'], ls=a['ls'], lw=a['lw'],
                alpha=1.0 if a['lw'] > 1.1 else .55, label=a['label'])
    ax.set_xlim(0, 9.6)
    items = sorted([a for a in allruns if a['lw'] > 1.1], key=lambda r: r['t'][-1])
    prev = -1e9
    for a in items:
        y = max(a['t'][-1], prev + 5.0)
        prev = y
        ax.plot([7.98, 8.10], [a['t'][-1], y], color=a['colour'], lw=.6, alpha=.6)
        ax.annotate("%s  %.1f s" % (a['label'], a['dur']), (8.12, y),
                    fontsize=7.5, color=a['colour'], va="center", ha="left")
    ax.axvline(7.95, color="#cccccc", lw=.8)
    ax.text(8.03, ax.get_ylim()[1]*0.99, "finish", fontsize=7, color="#888", va="top")
    ax.set_xlabel("distance from start (km)"); ax.set_ylabel("elapsed (s)")
    ax.set_title("(b) Race pace on the same road (all runs)", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=7, ncol=2, loc="upper left")

    # ------------------------------------------------------------------ (c) delta
    ax = fig.add_subplot(gs[1, 0])
    grid = np.linspace(0.05, 7.65, 400)
    base = np.interp(grid, fast['d']/1000, fast['t'])
    ref_end = fast['d'][-1]/1000
    for a in down[1:]:
        if a is fast: continue
        d = a['d']/1000
        m = (grid <= min(d[-1]-1e-6, ref_end)) & (grid >= d[0])
        if not m.any(): continue
        delta = np.interp(grid[m], d, a['t']) - base[m]
        ax.plot(grid[m], delta, color=a['colour'], ls=a['ls'], lw=a['lw'], label=a['label'])
        ax.annotate("%+.1f s" % delta[-1], (grid[m][-1], delta[-1]),
                    xytext=(4, 0), textcoords="offset points", fontsize=8, color=a['colour'])
    ax.axhline(0, color=fast['colour'], lw=2)
    ax.annotate("fastest: %s" % fast['label'], (0.1, 0), xytext=(4, 6),
                textcoords="offset points", fontsize=8.5, color=fast['colour'])
    ax.set_xlabel("distance from start (km)"); ax.set_ylabel("time behind fastest (s)")
    ax.set_title("(c) Gap to the fastest downhill run (falls included)", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=7.5, loc="upper left")

    # ------------------------------------------------------------------ (d) speed
    ax = fig.add_subplot(gs[1, 1])
    for a in down:
        d = a['d']/1000
        # mask out the car's dead stop right at a fall/teleport
        ok = np.ones(len(d), bool)
        for f in a['falls']:
            i = int(np.argmin(np.abs(a['T']-f['t'])))
            df = (a['d'][i]-a['d'][0])/1000
            ok &= ~((d > df - 0.03) & (d < df + 0.03))
        step = 0.05
        edges = np.arange(0, max(d)+step, step)
        xs, ys = [], []
        for lo in edges[:-1]:
            m = (d >= lo) & (d < lo+step) & ok
            if m.sum() > 3:
                xs.append(lo+step/2); ys.append(np.median(a['kmh'][m]))
        ax.plot(xs, ys, color=a['colour'], ls=a['ls'], lw=a['lw'], alpha=1 if a['lw']>1.1 else .6,
                label=a['label'])
    for im in hard:
        i = int(np.argmin(np.abs(fast['T']-im['t'])))
        dd = (fast['d'][i]-fast['d'][0])/1000
        big = im['dv'] > 30
        ax.axvline(dd, color="crimson" if big else "orange", ls="--", lw=.9, alpha=.8)
        ax.annotate(("crash" if big else "hit") + " %.0f m/s" % im['dv'], (dd, 5),
                    rotation=90, fontsize=7, color="crimson" if big else "darkorange",
                    xytext=(2, 0), textcoords="offset points")
    ax.set_ylim(0, 310)
    ax.set_xlabel("distance from start (km)"); ax.set_ylabel("km/h (30 m median)")
    ax.set_title("(d) Speed envelope on the shared road", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=7, loc="upper left")

    fig.suptitle("Deadfall Junction - everything on one common track (same ~7.8 km road, "
                 "downhill and uphill are the two directions)", fontsize=13, y=0.995)
    fig.savefig("figures/common_track_dashboard.png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    print("wrote figures/common_track_dashboard.png")

if __name__ == "__main__":
    main()
