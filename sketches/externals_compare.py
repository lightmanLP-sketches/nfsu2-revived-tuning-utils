#!/usr/bin/env python3
"""Hard-patched external-parts set: 5-speed vs 6-speed, unlimited excluded.

Same car, only the gearbox differs.  Reuses nfsu_analyze.analyse() and
loosy_compare.split().  Writes figures/externals_5v6.png and externals_report.md
"""
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.gridspec import GridSpec
import nfsu_analyze as A
from loosy_compare import split

C5, C6, C5U, C6U = "#1f56c4", "#d62728", "#2ca02c", "#ff7f0e"
# The 5-15 and 15-25 bands are merged: after the clean filter no cell of theirs has
# three runs with 40+ frames, so they cannot carry an all-run mean.
BANDS = [(5,25),(25,35),(35,45),(45,55),(55,65),(65,80)]
CENTERS = [(lo+hi)/2 for lo, hi in BANDS]
MIN_FRAMES, MIN_RUNS = 40, 3      # a band cell needs this many runs and frames per run

RUNS = [
 ("external-full-5speed-downhill-1.csv", "5sp down 1", "down", "5", "",  C5, "-",  2.2),
 ("external-full-5speed-downhill-2.csv", "5sp down 2", "down", "5", "",  C5, "-",  2.2),
 ("external-full-5speed-downhill-3.csv", "5sp down 3", "down", "5", "",  C5, "-",  2.2),
 ("external-full-5speed-downhill-4.csv", "5sp down 4", "down", "5", "",  C5, "-",  2.2),
 ("external-full-6speed-downhill-1(bad).csv",  "6sp down 1", "down", "6", "bad", C6, ":", 1.1),
 ("external-full-6speed-downhill-2(meh).csv",  "6sp down 2", "down", "6", "meh", C6, "--", 1.4),
 ("external-full-6speed-downhill-3(meh).csv",  "6sp down 3", "down", "6", "meh", C6, "--", 1.4),
 ("external-full-6speed-downhill-4.csv",       "6sp down 4", "down", "6", "",   C6, "-", 2.2),
 ("external-full-6speed-downhill-5.csv",       "6sp down 5", "down", "6", "",   C6, "-", 2.2),
 ("extenal-full-5speed-uphill-1(bad).csv",     "5sp up 1",  "up",   "5", "bad", C5U, ":", 1.1),
 ("extenal-full-5speed-uphill-2.csv",          "5sp up 2",  "up",   "5", "",    C5U, "-", 2.2),
 ("extenal-full-5speed-uphill-3.csv",          "5sp up 3",  "up",   "5", "",    C5U, "-", 2.2),
 ("external-full-6speed-uphill-1(bad).csv",    "6sp up 1",  "up",   "6", "bad", C6U, ":", 1.1),
 ("external-full-6speed-uphill-1(meh).csv",    "6sp up 1m", "up",   "6", "meh", C6U, "--", 1.4),
 ("external-full-6speed-uphill-2.csv",         "6sp up 2",  "up",   "6", "",    C6U, "-", 2.2),
 ("external-full-6speed-uphill-3.csv",         "6sp up 3",  "up",   "6", "",    C6U, "-", 2.2),
]
CLEAN = {"down": [(0.5, 3.3), (4.0, 6.8)], "up": [(2.0, 3.9), (4.5, 7.0)]}
GROUPS = [("down", "5", "5-sp down", C5), ("down", "6", "6-sp down", C6),
          ("up", "5", "5-sp up", C5U), ("up", "6", "6-sp up", C6U)]

def grade_profile(a):
    """Local road grade dz/ds per frame (positive = climbing), from pos.2 vs distance."""
    D = a['D'] - a['D'][0]
    Z = a['P'][:, 2]
    if D[-1] < 100:
        return np.zeros(a['n'])
    grid = np.arange(0.0, D[-1], 2.0)
    zg = np.interp(grid, D, Z)                     # distance is monotone
    k = 25                                         # ~50 m moving mean
    sm = np.convolve(np.pad(zg, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
    return np.interp(D, grid, np.gradient(sm, 2.0))

def load():
    rs = []
    for path, label, direc, setup, q, col, ls, lw in RUNS:
        a = A.analyse(path)
        a.update(label=label, direc=direc, setup=setup, quality=q, colour=col, ls=ls, lw=lw,
                 d=(a['D']-a['D'][0])/1000, t=a['T']-a['T'][0], kmh=a['V']*3.6,
                 dt=np.diff(a['T'], prepend=a['T'][0]), grade=grade_profile(a))
        win = CLEAN[direc]
        km = sum(hi-lo for lo, hi in win)
        sec = sum(split(a['d'], a['t'], lo, hi) for lo, hi in win)
        a['clean_km'], a['clean_s'], a['clean_kmh'] = km, sec, km/sec*3600
        rs.append(a)
    return rs

def band_pool(rs, direc, setup, band, key='acc'):
    """dt-weighted pooled mean over runs in one band.

    A run counts only with >= MIN_FRAMES clean frames in the band, and the cell is
    dropped unless >= MIN_RUNS runs contribute, so a cell can no longer be one run.
    Returns (mean, runs, seconds, frames) or None.
    """
    num = den = 0.0
    runs = frames = 0
    for a in rs:
        if a['direc'] != direc or a['setup'] != setup:
            continue
        m = a['clean'] & (a['V'] >= band[0]) & (a['V'] < band[1])
        if m.sum() < MIN_FRAMES:
            continue
        w = a['dt'][m]
        num += float((a[key][m] * w).sum())
        den += float(w.sum())
        runs += 1
        frames += int(m.sum())
    if runs < MIN_RUNS or den <= 0:
        return None
    return num / den, runs, den, frames

def group_mean(rs, direc, setup, band, key='acc'):
    r = band_pool(rs, direc, setup, band, key)
    return r[0] if r else float('nan')

def run_band(a, band, key='acc'):
    """One run's dt-weighted mean in a band (thin lines in the figures)."""
    m = a['clean'] & (a['V'] >= band[0]) & (a['V'] < band[1])
    if m.sum() < MIN_FRAMES:
        return float('nan')
    w = a['dt'][m]
    return float((a[key][m] * w).sum() / w.sum())


SETCOL = {("down", "5"): C5, ("down", "6"): C6, ("up", "5"): C5U, ("up", "6"): C6U}

def make_dir_figure(rs, direc, outfile):
    sub = [a for a in rs if a['direc'] == direc]
    setcol = {st: SETCOL[(direc, st)] for st in ("5", "6")}
    fig = plt.figure(figsize=(18, 11.2))
    gs = GridSpec(2, 3, figure=fig, hspace=0.42, wspace=0.26)

    # (a) raw time + fall recovery
    ax = fig.add_subplot(gs[0, 0])
    order = sorted(sub, key=lambda a: (a['setup'], a['dur']))
    for i, a in enumerate(order):
        driven = a['dur'] - a['lost']
        ax.bar(i, driven, color=a['colour'], width=.66)
        ax.bar(i, a['lost'], bottom=driven, color="white", edgecolor=a['colour'],
               hatch="///", width=.66)
        ax.text(i, a['dur']+1.2, "%.1f" % a['dur'], ha="center", fontsize=7)
    ax.set_xticks(range(len(order)))
    ax.set_xticklabels([a['label'] for a in order], rotation=55, ha="right", fontsize=7)
    ax.set_ylabel("elapsed (s)"); ax.set_ylim(0, max(a['dur'] for a in order)*1.13)
    ax.set_title("(a) Raw time, hatching = fall recovery", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(facecolor=setcol["5"], label="5-speed"),
                       Patch(facecolor=setcol["6"], label="6-speed"),
                       Patch(facecolor="white", edgecolor="grey", hatch="///", label="fall")],
              fontsize=7.5, loc="upper left")

    # (b) clean pace dots + good mean
    ax = fig.add_subplot(gs[0, 1])
    for gi, st in enumerate(("5", "6")):
        pts = [a for a in sub if a['setup'] == st]
        for k, a in enumerate(pts):
            off = (k - (len(pts)-1)/2) * 0.10
            ax.plot(gi+off, a['clean_kmh'], "o", color=setcol[st], ms=8,
                    mfc=setcol[st] if not a['quality'] else "white", alpha=.9)
        if pts:
            m = float(np.mean([a['clean_kmh'] for a in pts]))
            ax.hlines(m, gi-.26, gi+.26, color=setcol[st], lw=2)
            ax.annotate("%.0f" % m, (gi, m), xytext=(0, 9), textcoords="offset points",
                        ha="center", fontsize=8, color=setcol[st])
    ax.set_xticks([0, 1]); ax.set_xticklabels(["5-speed", "6-speed"])
    ax.set_ylabel("clean pace (km/h)")
    lo = min(a['clean_kmh'] for a in sub); hi = max(a['clean_kmh'] for a in sub)
    ax.set_ylim(lo-5, hi+5)
    ax.set_title("(b) Teleport-free pace", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")

    # (c) pace vs distance
    ax = fig.add_subplot(gs[0, 2])
    for a in sub:
        ax.plot(a['d'], a['t'], color=a['colour'], ls=a['ls'], lw=a['lw'],
                alpha=1 if not a['quality'] else .6, label=a['label'])
        for f in a['falls']:
            df = float(np.interp(f['t'], a['T'], a['d']))
            ax.plot(df, f['t']-a['T'][0], "v", color=a['colour'], ms=5)
    ax.set_xlabel("distance (km)"); ax.set_ylabel("elapsed (s)")
    ax.set_title("(c) Pace vs distance (triangles = fall)", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=6.5, ncol=2, loc="upper left")

    # (d) gap to fastest of this direction
    ax = fig.add_subplot(gs[1, 0])
    ref = min(sub, key=lambda a: a['dur'])
    grid = np.linspace(0.05, 7.7, 400)
    base = np.interp(grid, ref['d'], ref['t'])
    for a in sub:
        m = grid <= min(a['d'][-1], ref['d'][-1]) - 1e-6
        delta = np.interp(grid[m], a['d'], a['t']) - base[m]
        ax.plot(grid[m], delta, color=a['colour'], ls=a['ls'], lw=a['lw'],
                alpha=1 if not a['quality'] else .6)
        ax.annotate("%+.1f" % delta[-1], (grid[m][-1], delta[-1]), xytext=(3, 0),
                    textcoords="offset points", fontsize=7, color=a['colour'])
    ax.axhline(0, color="#333", lw=1.4)
    ax.annotate("fastest: %s %.1f s" % (ref['label'], ref['dur']), (0.1, 0),
                xytext=(4, 6), textcoords="offset points", fontsize=8, color="#333")
    ax.set_xlabel("distance (km)"); ax.set_ylabel("gap to fastest (s)")
    ax.set_title("(d) Gap to the fastest of this direction", fontsize=10, loc="left")
    ax.grid(alpha=.3)

    # (e) acceleration by band
    ax = fig.add_subplot(gs[1, 1])
    for a in sub:
        ys = [run_band(a, b) for b in BANDS]
        xs = [c for c, y in zip(CENTERS, ys) if np.isfinite(y)]
        ax.plot(xs, [y for y in ys if np.isfinite(y)],
                color=a['colour'], ls=a['ls'], lw=0.8, alpha=.35)
    for st in ("5", "6"):
        ys = [group_mean(rs, direc, st, b) for b in BANDS]
        ax.plot(CENTERS, ys, "o-", color=setcol[st], lw=2.4, ms=5, label="%s-speed" % st)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("actual accel (m/s^2)")
    ax.set_title("(e) Acceleration by speed band", fontsize=10, loc="left")
    ax.legend(fontsize=8, loc="upper right"); ax.grid(alpha=.3)

    # (f) gear ladder
    ax = fig.add_subplot(gs[1, 2])
    v = np.linspace(0, 85, 2)
    for st in ("5", "6"):
        a = next(x for x in sub if x['setup'] == st)
        for g, k in sorted(a['ratios'].items()):
            ax.plot(v, k*v, color=setcol[st], ls="-" if st == "5" else "--", lw=1.2)
        ax.plot([], [], color=setcol[st], ls="-" if st == "5" else "--", label="%s-speed" % st)
    ax.axhline(8500, color="k", ls=":", lw=1)
    ax.set_xlim(0, 85); ax.set_ylim(0, 9500)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("rpm")
    ax.set_title("(f) Gear ladder", fontsize=10, loc="left")
    ax.legend(fontsize=8, loc="lower right"); ax.grid(alpha=.3)

    b5 = min((a for a in sub if a['setup'] == "5"), key=lambda a: a['dur'])
    b6 = min((a for a in sub if a['setup'] == "6"), key=lambda a: a['dur'])
    p5 = max((a for a in sub if a['setup'] == "5"), key=lambda a: a['clean_kmh'])
    p6 = max((a for a in sub if a['setup'] == "6"), key=lambda a: a['clean_kmh'])
    fig.suptitle("%s - 5-speed vs 6-speed external parts  |  raw %.1f vs %.1f s  |  "
                 "best clean %.1f vs %.1f km/h" % (
                     direc.capitalize(), b5['dur'], b6['dur'], p5['clean_kmh'], p6['clean_kmh']),
                 fontsize=13, y=0.995)
    fig.savefig(outfile, dpi=150, bbox_inches="tight")
    plt.close(fig)
    print("wrote", outfile)

def main():
    os.makedirs("figures", exist_ok=True)
    rs = load()
    down = [a for a in rs if a['direc'] == "down"]
    up = [a for a in rs if a['direc'] == "up"]
    best5 = min((a for a in down if a['setup'] == "5"), key=lambda a: a['dur'])
    best6 = min((a for a in down if a['setup'] == "6"), key=lambda a: a['dur'])
    best5c = max((a for a in down if a['setup'] == "5"), key=lambda a: a['clean_kmh'])
    best6c = max((a for a in down if a['setup'] == "6"), key=lambda a: a['clean_kmh'])
    bestup = max(up, key=lambda a: a['clean_kmh'])

    fig = plt.figure(figsize=(18, 11.2))
    gs = GridSpec(2, 3, figure=fig, hspace=0.42, wspace=0.26)

    # (a) raw time, fall recovery hatched
    ax = fig.add_subplot(gs[0, 0])
    for i, a in enumerate(rs):
        driven = a['dur'] - a['lost']
        ax.bar(i, driven, color=a['colour'], width=.66)
        ax.bar(i, a['lost'], bottom=driven, color="white", edgecolor=a['colour'],
               hatch="///", width=.66)
        ax.text(i, a['dur']+1.4, "%.1f" % a['dur'], ha="center", fontsize=7)
    ax.set_xticks(range(len(rs))); ax.set_xticklabels([a['label'] for a in rs], rotation=55, ha="right", fontsize=7)
    ax.set_ylabel("elapsed (s)"); ax.set_ylim(0, max(a['dur'] for a in rs)*1.13)
    ax.set_title("(a) Raw time, hatching = fall recovery", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(facecolor=C5, label="5-speed down"), Patch(facecolor=C5U, label="5-speed up"),
                       Patch(facecolor=C6, label="6-speed down"), Patch(facecolor=C6U, label="6-speed up"),
                       Patch(facecolor="white", edgecolor="grey", hatch="///", label="fall")],
              fontsize=7, loc="upper left")

    # (b) clean pace dots, both directions
    ax = fig.add_subplot(gs[0, 1])
    for gi, (direc, setup, lab, col) in enumerate(GROUPS):
        pts = [a for a in rs if a['direc'] == direc and a['setup'] == setup]
        for k, a in enumerate(pts):
            off = (k - (len(pts)-1)/2) * 0.10
            ax.plot(gi+off, a['clean_kmh'], "o", color=col, ms=8,
                    mfc=col if not a['quality'] else "white", alpha=.9)
        if pts:
            mean = float(np.mean([a['clean_kmh'] for a in pts]))
            ax.hlines(mean, gi-.26, gi+.26, color=col, lw=2)
            ax.annotate("%.0f" % mean, (gi, mean), xytext=(0, 9), textcoords="offset points",
                        ha="center", fontsize=8, color=col)
        else:
            ax.annotate("no data", (gi, 185), ha="center", fontsize=8, color=C5)
    ax.set_xticks(range(4)); ax.set_xticklabels(["5-sp\ndown", "6-sp\ndown", "5-sp\nup", "6-sp\nup"], fontsize=8)
    ax.set_ylabel("clean pace (km/h)"); ax.set_ylim(175, 216)
    ax.set_title("(b) Teleport-free pace, both directions", fontsize=10, loc="left")
    ax.grid(alpha=.3, axis="y")

    # (c) pace vs distance, both directions
    ax = fig.add_subplot(gs[0, 2])
    for a in rs:
        ax.plot(a['d'], a['t'], color=a['colour'], ls=a['ls'], lw=a['lw'],
                alpha=1 if not a['quality'] else .6, label=a['label'])
        for f in a['falls']:
            df = float(np.interp(f['t'], a['T'], a['d']))
            ax.plot(df, f['t']-a['T'][0], "v", color=a['colour'], ms=5)
    ax.set_xlabel("distance (km)"); ax.set_ylabel("elapsed (s)")
    ax.set_title("(c) Pace vs distance, downhill and uphill", fontsize=10, loc="left")
    ax.grid(alpha=.3); ax.legend(fontsize=6.2, ncol=2, loc="upper left")

    # (d) gap to the fastest in the same direction
    ax = fig.add_subplot(gs[1, 0])
    refs = {"down": best6, "up": min(up, key=lambda a: a['dur'])}
    grid = np.linspace(0.05, 7.7, 400)
    for a in rs:
        ref = refs[a['direc']]
        base = np.interp(grid, ref['d'], ref['t'])
        m = grid <= min(a['d'][-1], ref['d'][-1]) - 1e-6
        delta = np.interp(grid[m], a['d'], a['t']) - base[m]
        ax.plot(grid[m], delta, color=a['colour'], ls=a['ls'], lw=a['lw'],
                alpha=1 if not a['quality'] else .6)
        ax.annotate("%+.1f" % delta[-1], (grid[m][-1], delta[-1]), xytext=(3, 0),
                    textcoords="offset points", fontsize=7, color=a['colour'])
    ax.axhline(0, color="#333", lw=1.4)
    ax.annotate("fastest down: %s %.1f s" % (refs['down']['label'], refs['down']['dur']),
                (2, 0.4), fontsize=8, color=C6)
    ax.annotate("fastest up: %s %.1f s" % (refs['up']['label'], refs['up']['dur']),
                (2, 1.6), fontsize=8, color=C6U)
    ax.set_xlabel("distance (km)"); ax.set_ylabel("gap to fastest in that direction (s)")
    ax.set_title("(d) Gap to fastest of the same direction", fontsize=10, loc="left")
    ax.grid(alpha=.3)

    # (e) acceleration by speed band, both directions
    ax = fig.add_subplot(gs[1, 1])
    for a in rs:
        ys = [run_band(a, b) for b in BANDS]
        xs = [c for c, y in zip(CENTERS, ys) if np.isfinite(y)]
        ax.plot(xs, [y for y in ys if np.isfinite(y)],
                color=a['colour'], ls=a['ls'], lw=0.8, alpha=.35)
    for direc, setup, lab, col in GROUPS:
        ys = [group_mean(rs, direc, setup, b) for b in BANDS]
        ax.plot(CENTERS, ys, "o-", color=col, lw=2.4, ms=5, label=lab)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("actual accel (m/s^2)")
    ax.set_title("(e) Acceleration by speed band", fontsize=10, loc="left")
    ax.annotate("thin = every run, thick = all-run mean", (3, 0.15), fontsize=7.5, color="#555")
    ax.legend(fontsize=8, loc="upper right"); ax.grid(alpha=.3)

    # (f) gear ladder
    ax = fig.add_subplot(gs[1, 2])
    v = np.linspace(0, 85, 2)
    for setup, col, ls in (("5", C5, "-"), ("6", C6, "--")):
        a = next(x for x in rs if x['setup'] == setup)
        for g, k in sorted(a['ratios'].items()):
            ax.plot(v, k*v, color=col, ls=ls, lw=1.2)
        ax.plot([], [], color=col, ls=ls, label="%s-speed external" % setup)
    ax.axhline(8500, color="k", ls=":", lw=1)
    ax.set_xlim(0, 85); ax.set_ylim(0, 9500)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("rpm")
    ax.set_title("(f) Gear ladder", fontsize=10, loc="left")
    ax.legend(fontsize=8, loc="lower right"); ax.grid(alpha=.3)

    fig.suptitle("External parts, unlimited excluded: same car, only the gearbox differs (5-speed vs 6-speed)",
                 fontsize=13, y=0.995)
    fig.savefig("figures/externals_5v6.png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    make_dir_figure(rs, "down", "figures/externals_downhill.png")
    make_dir_figure(rs, "up", "figures/externals_uphill.png")

    # ---------------------------------------------------------------- full report
    def good(a): return a['quality'] == ''
    def num(x, d=2):
        return "-" if x is None or (isinstance(x, float) and np.isnan(x)) else ("%%.%df" % d) % x

    def gear_agg(direc, setup, g):
        rows = [a for a in rs if a['direc'] == direc and a['setup'] == setup
                and g in a['g_a'] and len(a['g_a'][g]) >= 10]
        if not rows:
            return None
        return dict(
            n=len(rows), k=rows[0]['ratios'][g],
            acc=float(np.mean([float(np.median(a['g_a'][g])) for a in rows])),
            p90=float(np.mean([float(np.percentile(a['g_a'][g], 90)) for a in rows])),
            share=float(np.mean([100*a['share'][g]/a['dur'] for a in rows if g in a['share']])),
            vlo=float(np.median([float(np.percentile(a['g_v'][g], 10)) for a in rows])),
            vhi=float(np.median([float(np.percentile(a['g_v'][g], 90)) for a in rows])),
            vmax=max(float(a['g_v'][g].max()) for a in rows),
            rlo=float(np.median([float(np.percentile(a['g_r'][g], 10)) for a in rows])),
            rhi=float(np.median([float(np.percentile(a['g_r'][g], 90)) for a in rows])))

    def gear_table(title, fmt):
        out = ["\n## %s\n" % title,
               "| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |",
               "|---|---|---|---|---|"]
        for g in range(1, 7):
            cells = []
            for d, st in (("down", "5"), ("down", "6"), ("up", "5"), ("up", "6")):
                x = gear_agg(d, st, g)
                cells.append(fmt(x) if x else "-")
            out.append("| %d | %s |" % (g, " | ".join(cells)))
        return out

    def group(b):
        return [a for a in rs if a['direc'] == b[0] and a['setup'] == b[1]]
    def best_raw(xs): return min(xs, key=lambda a: a['dur'])
    def best_pace(xs): return max(xs, key=lambda a: a['clean_kmh'])
    def mean_pace(xs): return float(np.mean([a['clean_kmh'] for a in xs]))

    d5, d6 = group(("down", "5")), group(("down", "6"))
    u5, u6 = group(("up", "5")), group(("up", "6"))

    L = ["# External parts - full report (unlimited excluded)\n",
         "Scope: every `external-full-*` / `extenal-full-*` CSV except\n"
         "`external-full-5speed-downhill-unlimited.csv`. **16 runs.**\n",
         "Same car in both setups; only the gearbox differs (the feed's carKey\n"
         "changes with the garage slot, not with the car itself).\n",
         "Units: m/s, metres, m/s^2, rpm. `clean pace` is the average speed over\n"
         "the teleport-free windows (downhill 0.5-3.3 + 4.0-6.8 km, uphill\n"
         "2.0-3.9 + 4.5-7.0 km). All runs are included in every mean; the\n"
         "bad/meh flags are kept in the inventory table only.\n",
         "The course is a 922 m drop over 7.85 km: every downhill run is a descent and\n"
         "every uphill run the same climb in reverse. Acceleration is `d(speed)/dt`\n"
         "(speed is the length of the velocity), full throttle, clean frames only.\n"
         "\n## Summary\n"
         "\n"
         "Same car, same road, only the gearbox differs: 16 runs (9 downhill, 7 uphill),\n"
         "unlimited excluded.\n"
         "\n"
         "Downhill the two boxes are separated by about 1 %. The 6-speed's best run is\n"
         "145.7 s against 147.8 s, and its best clean pace is 210.5 vs 208.4 km/h. That\n"
         "advantage disappears when the average is taken over all nine downhill runs:\n"
         "5-speed 203.3 km/h, 6-speed 201.6 km/h, because the 6-speed set is less consistent. So the 6-speed holds the best single attempt, not a clear pace\n"
         "advantage.\n"
         "\n"
         "Uphill the picture is closer still. The 6-speed's fastest raw run is 165.1 s and\n"
         "its best clean pace is 187.1 km/h, while the 5-speed's\n"
         "best clean run is 167.3 s at 176.4 km/h and its best pace is 183.0 km/h.\n"
         "Averaged over all runs the 6-speed is 180.9 vs 179.5 km/h, about 0.8 %.\n"
         "\n"
         "The gearing explains the shape. The 6-speed has an extra, closer ratio and\n"
         "shorter 2nd-4th (299/201/145 vs 225/154/112), so it records higher acceleration\n"
         "in those gears (8.39/5.93/4.15 vs 6.30/4.46/2.75 m/s^2 downhill). At the same\n"
         "road speed that becomes a small edge only in the 45-65 m/s range. First gear\n"
         "is not helped: the shorter 6-speed 1st spins more and actually records less\n"
         "acceleration (6.17 vs 7.80 m/s^2). The 5-speed does most of the run in 3rd-4th\n"
         "and uses 5th briefly; the 6-speed spreads the work over 4th-6th.\n"
         "\n"
         "Bottom line: no dominant gearbox. The 6-speed owns the best single downhill run\n"
         "and the best clean pace; the 5-speed owns the best clean uphill time and the\n"
         "better all-run downhill mean. The difference is about 1 %, smaller than the\n"
         "spread between runs of the same box on this road. Choose on feel, not on the\n"
         "stopwatch.\n"
         "\n"
         "\n"
         "![dashboard](figures/externals_5v6.png)\n",
         "\n## 1. Run inventory\n",
         "| run | setup | dir | time s | dist m | avg km/h | max km/h | top gear | falls | recovery s | clean pace km/h | impacts | hits >6 | flag |",
         "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for a in rs:
        L.append("| %s | %s-sp | %s | %.1f | %.0f | %.0f | %.0f | %d | %d | %.1f | %.1f | %d | %d | %s |" % (
            a['label'], a['setup'], a['direc'], a['dur'], a['dist'], a['avgv']*3.6, a['maxv']*3.6,
            a['gear'][int(np.argmax(a['V']))], len(a['falls']), a['lost'], a['clean_kmh'],
            len(a['impacts']), sum(1 for x in a['impacts'] if x['dv'] > 6), a['quality'] or "ok"))

    L += ["\n## 2. Per-direction summary (all runs)\n",
          "| direction | setup | runs | best raw | best clean pace | mean clean pace | best max speed |",
          "|---|---|---|---|---|---|---|"]
    for direc, st, xs in (("down", "5", d5), ("down", "6", d6), ("up", "5", u5), ("up", "6", u6)):
        br = best_raw(xs); bp = best_pace(xs)
        L.append("| %s | %s-sp | %d | %s %.1f s | %s %.1f km/h | %.1f km/h | %.0f km/h |" % (
            direc, st, len(xs), br['label'], br['dur'], bp['label'], bp['clean_kmh'],
            mean_pace(xs), max(a['maxv'] for a in xs)*3.6))

    L += ["\n## 3. Gearing (rpm per m/s)\n",
          "| run | 1 | 2 | 3 | 4 | 5 | 6 |",
          "|---|" + "---|"*6]
    for a in rs:
        L.append("| %s | %s |" % (a['label'], " | ".join(
            ("%.0f" % a['ratios'][g]) if g in a['ratios'] else "-" for g in range(1, 7))))

    L += gear_table("4. Time in gear (% of run, all runs)", lambda x: "%.1f" % x['share'])
    L += gear_table("5. Ratio and typical speed band (rpm per m/s; p10-p90 m/s, max)",
                    lambda x: "%.0f, %.0f-%.0f (max %.0f)" % (x['k'], x['vlo'], x['vhi'], x['vmax']))
    L += gear_table("6. Typical rpm band per gear (p10-p90)",
                    lambda x: "%.0f-%.0f" % (x['rlo'], x['rhi']))
    L += gear_table("7. Acceleration per gear (m/s^2, median / p90, clean full throttle)",
                    lambda x: "%.2f / %.2f" % (x['acc'], x['p90']))

    L += ["\n## 8. Acceleration by speed band (m/s^2, dt-weighted pooled mean)\n",
          "_All runs. A run counts only with >= %d clean full-throttle frames in the band,\n"
          "and a cell is printed only when >= %d runs contribute. Cell = pooled mean\n"
          "(runs, seconds pooled). This replaces the earlier mean-of-per-run-medians\n"
          "table, whose 5-15 and 15-25 rows were averages over one or two runs; those two\n"
          "bands are merged into 5-25 here._\n" % (MIN_FRAMES, MIN_RUNS),
          "| band | 5-sp down | 6-sp down | 5-sp up | 6-sp up |",
          "|---|---|---|---|---|"]
    for b in BANDS:
        cells = []
        for d_, st in (("down", "5"), ("down", "6"), ("up", "5"), ("up", "6")):
            r = band_pool(rs, d_, st, b)
            cells.append(("%.2f (%d r, %.0f s)" % (r[0], r[1], r[2])) if r else "-")
        L.append("| %d-%d m/s | %s |" % (b[0], b[1], " | ".join(cells)))

    # --- road grade in the same bands: what the direction split really contains
    L += ["\n### 8b. Road grade in the same bands (and what it explains)\n",
          "_Local grade dz/ds from `pos.2`, dt-weighted over the same clean full-throttle\n"
          "frames. The course drops 922 m over 7.85 km, 11.7 % on average; the frames that\n"
          "are at full throttle sit on the steeper parts._\n",
          "| band | grade down | grade up | straight-line gravity effect g*grade | 5-sp down-up | 6-sp down-up |",
          "|---|---|---|---|---|---|"]
    for b in BANDS:
        gd = band_pool(rs, "down", "5", b, 'grade')
        gu = band_pool(rs, "up", "5", b, 'grade')
        pd5, pu5 = band_pool(rs, "down", "5", b), band_pool(rs, "up", "5", b)
        pd6, pu6 = band_pool(rs, "down", "6", b), band_pool(rs, "up", "6", b)
        L.append("| %d-%d m/s | %s | %s | %s | %s | %s |" % (
            b[0], b[1],
            "%+.0f %%" % (-100 * gd[0]) if gd else "-",
            "%+.0f %%" % (-100 * gu[0]) if gu else "-",
            "%.1f m/s^2" % (9.81 * abs(gd[0] - gu[0])) if gd and gu else "-",
            "%+.2f" % (pd5[0] - pu5[0]) if pd5 and pu5 else "-",
            "%+.2f" % (pd6[0] - pu6[0]) if pd6 and pu6 else "-"))

    L += ["\nHow much of table 8 is the hill: the road under the full-throttle frames is\n"
          "a 12-15 % descent one way and a climb the other, worth about 1.2-1.5 m/s^2 in a\n"
          "single direction if the game put gravity along the road. Coasting frames\n"
          "(throttle closed, 100-350 frames per cell) differ between the two directions by\n"
          "only 0.0-0.6 m/s^2, so NFSU2 does not push the car down the hill the way the\n"
          "slope suggests. Either way the down-vs-up column here is the same size as the\n"
          "whole gearbox effect and larger than any 5-sp/6-sp difference, which is why the\n"
          "down and up rows of table 8 must not be read against each other. The 5-sp vs\n"
          "6-sp comparison stays fair: both boxes drove the same road in the same direction.\n"]

    def sgn(x): return ("+%.1f" % x) if x >= 0 else ("%.1f" % x)
    L += ["\n## 9. Findings\n",
          "### Downhill\n",
          "- Best raw: **6-sp %.1f s** vs **5-sp %.1f s** -> 6-sp by **%.1f s**." % (
              best6['dur'], best5['dur'], best5['dur']-best6['dur']),
          "- Best clean pace: **6-sp %.1f km/h** vs **5-sp %.1f km/h** -> **%s %%**." % (
              best6c['clean_kmh'], best5c['clean_kmh'],
              sgn(100*(best6c['clean_kmh']/best5c['clean_kmh']-1))),
          "- Mean clean pace over all runs: **5-sp %.1f** vs **6-sp %.1f km/h** -> **5-sp by %.1f %%**"
          " (the 6-sp average includes three flagged runs)." % (
              mean_pace(d5), mean_pace(d6),
              100*(mean_pace(d5)/mean_pace(d6)-1)),
          "- Net: the 6-sp's **best** is ~1 % ahead; its **average** is dragged down by the\n"
          "  bad/meh runs. Treat it as a small edge, not a clear win.",
          "\n### Uphill\n",
          "- Fastest raw: **6-sp %.1f s** (*meh*, 2 falls / 8.2 s) vs **5-sp %.1f s** -> 6-sp by %.1f s." % (
              min(up, key=lambda a: a['dur'])['dur'], best_raw(u5)['dur'],
              best_raw(u5)['dur']-min(up, key=lambda a: a['dur'])['dur']),
          "- Best clean pace: **6-sp %.1f km/h** (*meh*) vs **5-sp %.1f km/h** -> **%s %%**." % (
              best_pace(u6)['clean_kmh'], best_pace(u5)['clean_kmh'],
              sgn(100*(best_pace(u6)['clean_kmh']/best_pace(u5)['clean_kmh']-1))),
          "- Mean clean pace over all runs: **6-sp %.1f** vs **5-sp %.1f km/h** -> **%s %%**." % (
              mean_pace(u6), mean_pace(u5), sgn(100*(mean_pace(u6)/mean_pace(u5)-1))),
          "- Best clean runs: **5-sp up 2 167.3 s / 176.4 km/h** vs **6-sp up 3 168.2 s / 180.7 km/h**.\n"
          "  The 5-sp has the best clean time, the 6-sp the best clean pace.",
          "- Net: uphill is ~1 % in the 6-sp's favour on average, not a decisive win.",
          "\n### Per gear\n",
          "- Gear *number* is not the same gear: the 6-speed's 2nd-4th are much shorter\n"
          "  (299/201/145 vs 225/154/112), so it shows higher per-gear acceleration there.\n"
          "  That is gearing, not extra engine; the fair comparison is the speed-band table.",
          "- 1st gear is not an advantage for the 6-speed: 5-sp %.2f vs 6-sp %.2f m/s^2 down\n"
          "  (%.2f vs %.2f up). The shorter 1st mostly spins the tyres; its downhill p90 is still 11.2.\n" % (
              gear_agg("down", "5", 1)['acc'], gear_agg("down", "6", 1)['acc'],
              gear_agg("up", "5", 1)['acc'], gear_agg("up", "6", 1)['acc']),
          "- The 5-speed spends ~45 % in 4th and only 14 % (down) / 4 % (up) in 5th.\n"
          "  The 6-speed spreads the run over 4th-6th (82-84 %).",
          "- Top gear: 5-sp 5th (96) covers 63-77 m/s; 6-sp 6th (103) covers 65-77 m/s\n"
          "  and is used 22 % (down) / 15 % (up) of the time.",
          "\n### Acceleration by speed band\n",
          "- Table 8 is rebuilt: dt-weighted pooled mean over every run with >= 40 clean\n"
          "  full-throttle frames in the band, and a cell is printed only when >= 3 runs\n"
          "  contribute. The old 5-15 and 15-25 rows were one or two runs wide (5-15: 4 runs\n"
          "  for the 5-speed down, 2 for the 6-speed down, 1 for the 6-speed up), which is\n"
          "  where the \"6-speed pulls harder uphill than downhill at low speed\" reading came\n"
          "  from. They are merged into one 5-25 row; treat even that row as wheelspin-limited.",
          "- At equal road speed the 6-speed is ahead by 0.2-0.35 m/s^2 at 45-55 m/s in both\n"
          "  directions (down 3.31 vs 2.96, up 1.67 vs 1.46) and by up to 0.26 at 55-65\n"
          "  downhill (2.41 vs 2.15), while the 5-speed is clearly ahead at 25-35 m/s\n"
          "  (down 5.32 vs 4.48, up 4.29 vs 3.78). Everywhere else they are within 0.1-0.25.",
          "- The down-vs-up gap in table 8 (0.6-1.8 m/s^2) is the same size as the road's\n"
          "  grade effect (table 8b) and larger than any 5-speed/6-speed difference, so the\n"
          "  two directions must not be read against each other. Within a direction the\n"
          "  comparison stands.",
          "\n### Recommendation\n",
          "- For this road either box is fine. Best-vs-best and the all-run mean both put the\n"
          "  two gearboxes within ~1 %; the run-to-run scatter is much larger.",
          "- The 5-speed is fully usable (5th is now a real gear); do not treat it as a 4-speed.",
          "- If you must pick: 6-speed has the best single downhill run (145.7 s) and the best\n"
          "  clean pace; 5-speed has the best clean uphill run (167.3 s) and the better\n"
          "  all-run downhill mean. There is no dominant gearbox.",
          "\n## 10. Plots\n",
          "- `figures/externals_5v6.png`: combined, both directions.",
          "- `figures/externals_downhill.png`: downhill only, same 6 panels.",
          "- `figures/externals_uphill.png`: uphill only, same 6 panels.",
          "- Regenerate: `python externals_compare.py`.\n"]
    open("externals_report.md", "w").write("\n".join(L) + "\n")

    print("wrote figures/externals_5v6.png and externals_report.md")

if __name__ == "__main__":
    main()
