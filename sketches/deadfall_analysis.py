#!/usr/bin/env python3
"""Deadfall Junction: analyse the new blackbox runs and draw the route map.

Run from the repo root:  python deadfall_analysis.py
Writes deadfall_report.md and figures/deadfall_*.png
"""
import os, numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
import nfsu_analyze as A

# new runs (this session) + old baselines on the same ~7.9 km course
RUNS = [
    ("loosy-5speed-downhill-noaero.csv",              "5-sp downhill (old, no aero)", False, "#1f77b4", "-"),
    ("5speed-fullbuild-nowide-downhill.csv",          "5-sp full-build downhill A",   True,  "#1f77b4", "-"),
    ("5speed-fullbuild-nowide-downhill2.csv",         "5-sp full-build downhill B",   True,  "#1f77b4", "--"),
    ("loosy-6speed-accel-downhill-noaero.csv",        "6-sp accel downhill (old)",    False, "#d62728", "-"),
    ("blackbox-20261212_103948-749-mikk-corolla-deadfall-junction-downhill.csv", "6-sp downhill A", True, "#d62728", "-"),
    ("blackbox-20261212_104752-646-mikk-corolla-deadfall-junction-downhill-2m16s840ms.csv", "6-sp downhill B", True, "#d62728", "--"),
    ("loosy-5speed-uphill-noaero.csv",                "5-sp uphill (old, no aero)",   False, "#2ca02c", "-"),
    ("loosy-6speed-accel-uphill-noaero.csv",          "6-sp accel uphill (old)",      False, "#ff7f0e", "-"),
    ("blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill.csv", "6-sp uphill A", True, "#ff7f0e", "-"),
    ("blackbox-20261212_105159-222-mikk-corolla-deadfall-junction-uphill.csv", "6-sp uphill B", True, "#ff7f0e", "--"),
]


def go():
    runs = []
    for path, label, new, colour, ls in RUNS:
        if not os.path.exists(path):
            print("missing", path); continue
        a = A.analyse(path)
        a.update(label=label, new=new, colour=colour, ls=ls)
        runs.append(a)

    figdir = "figures"; os.makedirs(figdir, exist_ok=True)

    # ------------------------------------------------ route map + speed trace
    for a in [r for r in runs if r["path"].startswith("5speed-fullbuild")]:
        tag = "A" if not a["path"].endswith("2.csv") else "B"
        P, V, T = a["P"], a["V"], a["T"]
        t0 = T[0]
        x, y = P[:, 0], P[:, 1]
        speed = V * 3.6
        segs = np.array([[[x[i], y[i]], [x[i+1], y[i+1]]] for i in range(len(x)-1)])
        fig, ax = plt.subplots(figsize=(7, 7))
        lc = LineCollection(segs, array=(speed[:-1]+speed[1:])/2, cmap="viridis", linewidth=2.4)
        ax.add_collection(lc)
        cb = fig.colorbar(lc, ax=ax, shrink=.85); cb.set_label("km/h")
        ax.plot(x[0], y[0], "o", color="k", ms=8)
        ax.annotate("Start", (x[0], y[0]), xytext=(6, 6), textcoords="offset points", fontsize=9)
        hits = sorted([im for im in a["impacts"] if im["dv"] > 6], key=lambda z: -z["dv"])[:3]
        for im in hits:
            i = int(np.argmin(np.abs(T - im["t"])))
            big = im["dv"] > 30
            ax.plot(x[i], y[i], "X", color="crimson" if big else "orange", ms=11)
            ax.annotate("%s %.1f m/s" % ("Crash" if big else "Hit", im["dv"]),
                        (x[i], y[i]), xytext=(8, -12), textcoords="offset points", fontsize=8.5)
        ax.set_aspect("equal"); ax.set_xlabel("x (m)"); ax.set_ylabel("y (m)")
        ax.set_title("%s - route coloured by speed" % a["label"])
        fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_route_speed_%s.png" % tag), dpi=140); plt.close(fig)

        fig, ax = plt.subplots(figsize=(12, 4.2))
        ax.plot(T - t0, speed, lw=1.1, color="#1f77b4")
        for im in hits:
            i = int(np.argmin(np.abs(T - im["t"])))
            big = im["dv"] > 30
            col = "crimson" if big else "darkorange"
            ax.axvline(T[i]-t0, color=col, ls="--", lw=1)
            ax.annotate(("%s\n" % ("Crash" if big else "Wall hit")) +
                        "%.0f km/h, %.1f m/s" % (speed[i], im["dv"]),
                        (T[i]-t0, speed[i]), xytext=(6, -35), textcoords="offset points",
                        fontsize=8, color=col)
        ax.set_xlabel("elapsed (s)"); ax.set_ylabel("km/h")
        ax.set_title("%s - speed, hard hits marked  (max %.0f km/h in gear %d)" %
                     (a["label"], a["maxv"]*3.6, a["gear"][int(np.argmax(V))]))
        ax.grid(alpha=.3)
        fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_speed_trace_%s.png" % tag), dpi=140); plt.close(fig)

    # ---------------------------------------------------------- 3) pace vs distance
    fig, ax = plt.subplots(figsize=(10, 5.6))
    for a in runs:
        d = a["D"] - a["D"][0]; t = a["T"] - a["T"][0]
        ax.plot(d/1000, t, color=a["colour"], ls=a["ls"], lw=1.4 if a["new"] else 0.9,
                alpha=1 if a["new"] else .45, label=a["label"])
        for f in a["falls"]:
            df = np.interp(f["t"], a["T"], d)
            ax.plot(df/1000, f["t"]-a["T"][0], "v", color=a["colour"], ms=6)
    ax.set_xlabel("distance from start (km)"); ax.set_ylabel("elapsed (s)")
    ax.set_title("Deadfall Junction pace vs distance (old runs faded, triangles = fall)")
    ax.legend(fontsize=7.5, ncol=2); ax.grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_pace_vs_distance.png"), dpi=140); plt.close(fig)

    # ---------------------------------------------------------- 4) speed vs distance
    fig, axs = plt.subplots(1, 2, figsize=(14, 5), sharey=True)
    for a in runs:
        if not a["new"]: continue
        d = a["D"] - a["D"][0]
        ax = axs[0] if "downhill" in a["label"] else axs[1]
        ax.plot(d/1000, a["V"]*3.6, color=a["colour"], ls=a["ls"], lw=.9, label=a["label"])
    for ax, name in zip(axs, ("downhill", "uphill")):
        ax.set_title(name); ax.set_xlabel("distance (km)"); ax.grid(alpha=.3); ax.legend(fontsize=7.5)
    axs[0].set_ylabel("km/h")
    fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_speed_vs_distance.png"), dpi=140); plt.close(fig)

    # ---------------------------------------------------------- 5) accel vs speed
    fig, ax = plt.subplots(figsize=(10, 5.5))
    for a in runs:
        if not a["new"]: continue
        xs, ys = [], []
        for b in sorted(a["band_a"]):
            xs.append((b[0]+b[1])/2); ys.append(float(np.median(a["band_a"][b])))
        ax.plot(xs, ys, "o", color=a["colour"], ls=a["ls"], label=a["label"])
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("actual accel (m/s^2)")
    ax.set_title("Deadfall Junction - clean full-throttle acceleration vs speed")
    ax.legend(fontsize=7.5); ax.grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_accel_vs_speed.png"), dpi=140); plt.close(fig)

    # ---------------------------------------------------------- 6) gear ladder
    fig, ax = plt.subplots(figsize=(10, 5.5))
    for a in runs:
        if not a["new"]: continue
        for g, k in sorted(a["ratios"].items()):
            ax.plot([0, 80], [0, k*80], color=a["colour"], ls=a["ls"], lw=1, alpha=.7)
        ax.plot([], [], color=a["colour"], ls=a["ls"], label=a["label"])
    ax.axhline(8500, color="k", ls=":", lw=1)
    ax.set_xlim(0, 80); ax.set_ylim(0, 9500)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("rpm")
    ax.set_title("Deadfall Junction gear ladder (rpm vs speed)")
    ax.legend(fontsize=7.5); ax.grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(figdir, "deadfall_gear_ladder.png"), dpi=140); plt.close(fig)

    # ---------------------------------------------------------- report
    L = []; w = L.append
    w("# Deadfall Junction - new runs\n")
    w("Course: ~7.9 km point-to-point, same road for every run.\n")
    w("## Runs\n")
    w("| run | time s | dist m | avg km/h | max km/h | top gear | throttle % | brake % | nitrous max | falls | recovery s | impacts | >6 m/s hits |")
    w("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for a in runs:
        gmax = int(a["gear"][np.argmax(a["V"])])
        w("| %s | %.1f | %.0f | %.0f | %.0f | %d | %.0f | %.0f | %.2f | %d | %.1f | %d | %d |" %
          (a["label"], a["dur"], a["dist"], a["avgv"]*3.6,
           a["maxv"]*3.6, gmax, 100*a["thr"], 100*a["brk"], a["nitroMax"],
           len(a["falls"]), a["lost"], len(a["impacts"]),
           sum(1 for im in a["impacts"] if im["dv"] > 6)))
    w("\n## Gearing (rpm per m/s)\n")
    w("| run | 1 | 2 | 3 | 4 | 5 | 6 |")
    w("|---|---|---|---|---|---|---|")
    for a in runs:
        w("| %s | %s |" % (a["label"], " | ".join(
            ("%.0f" % a["ratios"][g]) if g in a["ratios"] else "-" for g in range(1, 7))))
    w("\n## Time in gear (% of run)\n")
    w("| run | 1 | 2 | 3 | 4 | 5 | 6 |")
    w("|---|---|---|---|---|---|---|")
    for a in runs:
        w("| %s | %s |" % (a["label"], " | ".join(
            ("%.1f" % (100*a["share"][g]/a["dur"])) if g in a["share"] else "-" for g in range(1, 7))))
    w("\n## Clean acceleration by speed band (m/s^2, band median)\n")
    w("| run | 5-15 | 15-25 | 25-35 | 35-45 | 45-55 | 55-65 | 65-80 |")
    w("|---|---|---|---|---|---|---|---|")
    bands = [(5,15),(15,25),(25,35),(35,45),(45,55),(55,65),(65,80)]
    for a in runs:
        w("| %s | %s |" % (a["label"], " | ".join(
            ("%.2f" % float(np.median(a["band_a"][b]))) if b in a["band_a"] else "-" for b in bands)))
    w("\n## Hard hits on the two full-build downhill runs\n")
    w("| run | game t | elapsed s | impact dv m/s | speed before m/s | with | position |")
    w("|---|---|---|---|---|---|---|")
    for a in [r for r in runs if r["path"].startswith("5speed-fullbuild")]:
        for im in a["impacts"]:
            if im["dv"] > 6:
                i = int(np.argmin(np.abs(a["T"]-im["t"])))
                w("| %s | %.2f | %.1f | %.1f | %.1f | %s | (%.0f, %.0f) |" %
                  (a["label"], im["t"], im["t"]-a["T"][0], im["dv"], im["v"], im["with_"],
                   a["P"][i,0], a["P"][i,1]))
    w("\n## Falls (teleports)\n")
    for a in runs:
        if a["falls"]:
            w("\n**%s**: %s" % (a["label"], ", ".join(
                "t=%.1f at %.1f m/s, back in %.1f s" % (f["t"]-a["T"][0], f["v"], f["recovery"]) for f in a["falls"])))
    open("deadfall_report.md", "w").write("\n".join(L) + "\n")
    print("wrote deadfall_report.md and figures/deadfall_*.png")

if __name__ == "__main__":
    go()
