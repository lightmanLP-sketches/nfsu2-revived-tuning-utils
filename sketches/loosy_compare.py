#!/usr/bin/env python3
"""Demonstrative 5-speed vs 6-speed comparison on the loosy (no-aero) runs.

Same car (carKey 2837556994) and same road, so the gearbox setup is the only
deliberate difference.  Writes figures/loosy_5v6.png
"""
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.gridspec import GridSpec
import nfsu_analyze as A

C5, C6 = "#1f56c4", "#d62728"
RUNS = [
    ("loosy-5speed-downhill-noaero.csv",   "5-sp down #1", "down", C5, "-",  2.2),
    ("loosy-5speed-downhill-noaero-2.csv", "5-sp down #2", "down", C5, "--", 2.2),
    ("loosy-6speed-accel-downhill-noaero.csv", "6-sp down", "down", C6, "-",  2.2),
    ("loosy-5speed-uphill-noaero.csv",     "5-sp up",      "up",   C5, "-",  2.2),
    ("loosy-6speed-accel-uphill-noaero.csv","6-sp up",     "up",   C6, "-",  2.2),
]
CLEAN = {"down": [(0.5, 3.3), (4.0, 6.8)], "up": [(2.0, 3.9), (4.5, 7.0)]}

def split(d, t, lo, hi):
    return float(np.interp(hi, d, t) - np.interp(lo, d, t))

def launches(a):
    V, T, thr = a['V'], a['T'], a['thrArr']
    out, i = [], 0
    while i < len(V):
        if V[i] < 1:
            j = i
            while j < len(V) and V[j] < 1: j += 1
            k = j
            while k < len(V) and V[k] < 2: k += 1
            if k < len(V):
                for tgt, name in ((13.89, '0-50'), (27.78, '0-100')):
                    m = k
                    while m < len(V) and T[m]-T[i] < 25 and V[m] < tgt: m += 1
                    if m < len(V) and V[m] >= tgt:
                        valid = thr[k:m+1].mean() > 0.9 and not (V[k:m+1] < 1).any()
                        out.append(dict(kind=name, time=float(T[m]-T[i]), valid=bool(valid),
                                        slip=float(a['rearSlip'][k:min(len(V), k+150)].max())))
            i = j
        else:
            i += 1
    return out

def load():
    out = []
    for path, label, direc, col, ls, lw in RUNS:
        a = A.analyse(path)
        a.update(label=label, direc=direc, colour=col, ls=ls, lw=lw,
                 d=(a['D']-a['D'][0])/1000, t=a['T']-a['T'][0], kmh=a['V']*3.6)
        win = CLEAN[direc]
        km = sum(hi-lo for lo, hi in win)
        sec = sum(split(a['d'], a['t'], lo, hi) for lo, hi in win)
        a['clean_km'], a['clean_s'], a['clean_kmh'] = km, sec, km/sec*3600
        a['launch'] = launches(a)
        out.append(a)
    return out

def main():
    os.makedirs("figures", exist_ok=True)
    rs = load()
    fig = plt.figure(figsize=(18, 10.6))
    gs = GridSpec(2, 3, figure=fig, hspace=0.38, wspace=0.26)

    # ---------------------------------------------------- (a) raw total + fall time
    ax = fig.add_subplot(gs[0, 0])
    order = [r for r in rs]
    xs = np.arange(len(order))
    for i, a in enumerate(order):
        driven = a['dur'] - a['lost']
        ax.bar(i, driven, color=a['colour'], width=.62)
        ax.bar(i, a['lost'], bottom=driven, color="white", edgecolor=a['colour'],
               hatch="///", width=.62)
        ax.text(i, a['dur']+.9, "%.1f s" % a['dur'], ha="center", fontsize=8.5)
        if a['lost'] > 0.2:
            ax.text(i, driven + a['lost']/2, "%.1f s falls" % a['lost'], ha="center",
                    va="center", fontsize=7, color=a['colour'])
    ax.set_xticks(xs); ax.set_xticklabels([a['label'] for a in order], fontsize=7.5, rotation=20)
    ax.set_ylabel("elapsed (s)")
    ax.set_title("(a) Raw run time, hatching = fall recovery", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y"); ax.set_ylim(0, max(a['dur'] for a in order)*1.12)
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(facecolor=C5, label="5-speed"),
                       Patch(facecolor=C6, label="6-speed"),
                       Patch(facecolor="white", edgecolor="grey", hatch="///", label="fall recovery")],
              fontsize=7.5, loc="upper left")

    # ---------------------------------------------------- (b) clean driven pace
    ax = fig.add_subplot(gs[0, 1])
    for direc, xpos in (("down", 0), ("up", 1)):
        group = [a for a in rs if a['direc'] == direc]
        for j, a in enumerate(group):
            x = xpos + (j - (len(group)-1)/2)*0.26
            ax.bar(x, a['clean_kmh'], width=.24, color=a['colour'], ls=a['ls'],
                   edgecolor=a['colour'], alpha=.9)
            ax.text(x, a['clean_kmh']+1.2, "%.0f" % a['clean_kmh'], ha="center", fontsize=8)
    ax.set_xticks([0, 1]); ax.set_xticklabels(["downhill\n(5.6 km clean)", "uphill\n(4.4 km clean)"], fontsize=8)
    ax.set_ylabel("clean driven pace (km/h)"); ax.set_ylim(150, 215)
    ax.set_title("(b) Pace on teleport-free sections", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")
    ax.annotate("6-sp +1.7 %", (0.0, 207), ha="center", fontsize=8, color=C6)
    ax.annotate("5-sp +4.6 %", (1.0, 185), ha="center", fontsize=8, color=C5)

    # ---------------------------------------------------- (c) pace vs distance
    ax = fig.add_subplot(gs[0, 2])
    for a in rs:
        ax.plot(a['d'], a['t'], color=a['colour'], ls=a['ls'], lw=a['lw'], label=a['label'])
        for f in a['falls']:
            df = float(np.interp(f['t'], a['T'], a['d']))
            ax.plot(df, f['t']-a['T'][0], "v", color=a['colour'], ms=6)
    ax.set_xlabel("distance from start (km)"); ax.set_ylabel("elapsed (s)")
    ax.set_title("(c) Pace on the same road (triangles = fall)", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=7.5, loc="upper left")

    # ---------------------------------------------------- (d) launches
    ax = fig.add_subplot(gs[1, 0])
    groups = [("0-50", 0), ("0-100", 1)]
    for gi, (kind, gx) in enumerate(groups):
        for a in rs:
            vals = [l for l in a['launch'] if l['kind'] == kind]
            for k, l in enumerate(vals):
                off = (k - (len(vals)-1)/2) * 0.07
                ax.plot(gx + off, l['time'], "o", color=a['colour'], ms=8, alpha=.9,
                        mfc=a['colour'] if l['valid'] else "white")
    ax.set_xticks([0, 1]); ax.set_xticklabels(["0-50 km/h", "0-100 km/h"])
    ax.set_ylabel("seconds"); ax.set_title("(d) Launches: filled = clean, hollow = interrupted", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")
    ax.annotate("overlap = no launch advantage", (0.5, ax.get_ylim()[1]*0.94), ha="center",
                fontsize=8, color="#555")

    # ---------------------------------------------------- (e) gear ladder
    ax = fig.add_subplot(gs[1, 1])
    v = np.linspace(0, 80, 2)
    for a in rs:
        for g, k in sorted(a['ratios'].items()):
            ax.plot(v, k*v, color=a['colour'], ls=a['ls'], lw=1.1, alpha=.75)
        ax.plot([], [], color=a['colour'], ls=a['ls'], label=a['label'])
    ax.axhline(8500, color="k", ls=":", lw=1)
    ax.set_xlim(0, 80); ax.set_ylim(0, 9500)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("rpm")
    ax.set_title("(e) Gear ladder (rpm = ratio x speed)", fontsize=10, loc="left")
    ax.legend(fontsize=7, loc="lower right"); ax.grid(alpha=.3)
    ax.annotate("5-speed: 5th never used\neffectively 4 gears", (2, 470),
                fontsize=8, color=C5,
                bbox=dict(boxstyle="round,pad=0.35", fc="white", ec=C5, alpha=.85))
    ax.annotate("6-speed: closer steps", (45, 3000), fontsize=8, color=C6)

    # ---------------------------------------------------- (f) verdict card
    ax = fig.add_subplot(gs[1, 2]); ax.axis("off")
    down5 = min(a['dur'] for a in rs if a['direc']=="down" and a['label'].startswith("5"))
    down6 = min(a['dur'] for a in rs if a['direc']=="down" and a['label'].startswith("6"))
    up5 = min(a['dur'] for a in rs if a['direc']=="up" and a['label'].startswith("5"))
    up6 = min(a['dur'] for a in rs if a['direc']=="up" and a['label'].startswith("6"))
    txt = (
        "Same car (carKey 2837556994), same road\n"
        "different gearbox setup only\n\n"
        "Raw time\n"
        "  downhill  5-sp %.1f s  vs  6-sp %.1f s   -> 5-sp by %.1f s\n"
        "  uphill    5-sp %.1f s  vs  6-sp %.1f s   -> 5-sp by %.1f s\n\n"
        "Teleport-free pace\n"
        "  downhill  6-sp +1.7 %%  (noise)\n"
        "  uphill    5-sp +4.6 %%\n\n"
        "Launch (0-50 / 0-100)\n"
        "  identical within scatter\n\n"
        "Gearing\n"
        "  5-sp 4th (99) = 6-sp 6th (103)\n"
        "  5-sp 5th never used: 4 usable gears\n\n"
        "VERDICT: on this road the 5-speed is\n"
        "at least as good; the 6-speed's only\n"
        "edge is ~1.7 %% on clean downhill pace."
    ) % (down5, down6, down6-down5, up5, up6, up6-up5)
    ax.text(0.02, 0.98, txt, va="top", fontsize=9.2, family="monospace",
            bbox=dict(boxstyle="round,pad=0.7", facecolor="#f7f7f5", edgecolor="#bbb"))

    fig.suptitle("Loosy (no-aero) set: 5-speed vs 6-speed on the same car and road",
                 fontsize=14, y=0.995)
    fig.savefig("figures/loosy_5v6.png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    print("wrote figures/loosy_5v6.png")
    for a in rs:
        print("%-12s raw %6.1f s  lost %4.1f  clean %.1f km/h  launches %s" % (
            a['label'], a['dur'], a['lost'], a['clean_kmh'],
            [(l['kind'], round(l['time'],2), "ok" if l['valid'] else "x") for l in a['launch']]))

if __name__ == "__main__":
    main()
