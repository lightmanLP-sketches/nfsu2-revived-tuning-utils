#!/usr/bin/env python3
"""NFSU2 blackbox CSV -> car-performance analysis (numpy + matplotlib).

The CSVs come from the blackbox extension recording the documented `car` feed
(https://nfsu2.xyz/feeds.txt): SI units, m/s, metres, m/s^2, rpm.

Usage:
    python nfsu_analyze.py [run.csv ...]
Writes: report.md, figures/*.png
"""
import csv, os, sys, math, statistics as st
import numpy as np

RUNS = ["1-5-up.csv", "1-5-down.csv", "1-6-quick-up.csv", "1-6-quick-down.csv"]
LABEL = {
    "1-5-up.csv": "5-speed uphill",
    "1-5-down.csv": "5-speed downhill",
    "1-6-quick-up.csv": "6-speed uphill",
    "1-6-quick-down.csv": "6-speed downhill",
}

# ---------------------------------------------------------------- loading
def load(path):
    rows = list(csv.DictReader(open(path, newline='')))
    seen, out = set(), []
    for r in rows:                     # feed is stored twice per game tick
        if r['time'] in seen:
            continue
        seen.add(r['time']); out.append(r)
    return out

def col(rs, key, default=0.0):
    out = []
    for r in rs:
        try: out.append(float(r.get(key, default)))
        except (TypeError, ValueError): out.append(default)
    return np.array(out)

def bcol(rs, key):
    return np.array([r.get(key) == 'true' for r in rs])

# ---------------------------------------------------------------- events
def teleport_groups(rs, T, V, P):
    """Group reset/teleport frames (big pos jump or dead stop) into events."""
    idx = []
    for i in range(1, len(rs)):
        d = float(np.linalg.norm(P[i] - P[i-1]))
        if d > 15 or (V[i-1] > 5 and V[i] < 0.5):
            idx.append(i)
    groups = []
    for i in idx:
        if groups and T[i] - T[groups[-1][-1]] < 0.3:
            groups[-1].append(i)
        else:
            groups.append([i])
    return groups

def counter_frames(rs, key):
    vals = col(rs, 'events.' + key).astype(int)
    return list(np.nonzero(np.diff(vals) > 0)[0] + 1)

def impact_events(rs):
    frames = counter_frames(rs, 'impacts')
    out = []
    for i in frames:
        out.append(dict(t=float(col(rs,'time')[i]),
                        dv=float(rs[i].get('events.impactDv', 0) or 0),
                        v=float(rs[i].get('events.impactSpeed', 0) or 0),
                        with_=rs[i].get('events.impactWith', '')))
    return out

def shift_events(rs, key):
    T, V, rpm = col(rs,'time'), col(rs,'speed'), col(rs,'rpm')
    gear = col(rs,'gear').astype(int)
    out = []
    for i in counter_frames(rs, key):
        a = max(0, i-1); b = min(len(rs)-1, i+30)
        out.append(dict(t=float(T[i]), gear=int(gear[a]),
                        rpm_before=float(rpm[a]), rpm_after=float(rpm[b]),
                        v_before=float(V[a]), v_min=float(V[i:b+1].min()),
                        v_after=float(V[b])))
    return out

# ---------------------------------------------------------------- analysis
def analyse(path):
    rs = load(path)
    n = len(rs)
    T = col(rs,'time'); V = col(rs,'speed'); VF = col(rs,'speedFwd')
    rpm = col(rs,'rpm'); redline = float(rpm[0]) and col(rs,'rpmRedline')[0]
    gear = col(rs,'gear').astype(int)
    thr = col(rs,'throttle'); brk = col(rs,'brake'); clutch = col(rs,'clutch')
    air = bcol(rs,'airborne'); a0 = col(rs,'accel.0')
    slip = np.abs(np.column_stack([col(rs,'wheels.slipLong.%d'%j) for j in range(4)]))
    rear_slip = slip[:, 2:].max(1)
    D = col(rs,'distance')
    P = np.column_stack([col(rs,'pos.%d'%j) for j in range(3)])
    dist = col(rs,'distance')

    # actual longitudinal acceleration from speed (central difference)
    acc = np.full(n, np.nan)
    dtp = np.full(n, np.nan)
    for i in range(1, n-1):
        dt = T[i+1]-T[i-1]
        if 0.02 < dt < 0.2:
            acc[i] = (V[i+1]-V[i-1])/dt
            dtp[i] = dt

    falls = teleport_groups(rs, T, V, P)
    impacts = impact_events(rs)
    ups = shift_events(rs, 'shiftsUp')
    downs = shift_events(rs, 'shiftsDown')

    # time contaminated by a fall (1.5 s) or an impact (0.4 s)
    bad = np.zeros(n, bool)
    for grp in falls:
        bad[max(0,grp[0]-2): min(n, grp[-1]+90)] = True
    for i in counter_frames(rs, 'impacts'):
        bad[max(0,i-3): min(n,i+10)] = True

    # --- gear ratio per gear, robust: median rpm/speed, then 5 % inliers
    ratios, used = {}, {}
    for g in range(1, 12):
        m = (gear == g) & (V > 4) & (clutch < 0.2) & (rpm > 1200)
        if m.sum() < 30:
            continue
        r = rpm[m] / np.maximum(V[m], 1e-6)
        med = float(np.median(r))
        for _ in range(2):
            keep = m.copy()
            r2 = rpm[keep] / np.maximum(V[keep], 1e-6)
            inl = (r2/med > 0.9) & (r2/med < 1.1)
            med = float(np.median(r2[inl]))
            m = keep & (np.abs(rpm/np.maximum(V,1e-6)/med - 1) < 0.06)
        r = rpm[m] / np.maximum(V[m], 1e-6)
        ratios[g] = float(np.median(r))
        used[g] = dict(median=float(np.median(r)), n=int(m.sum()),
                       vlo=float(V[m].min()), vhi=float(V[m].max()),
                       rlo=float(rpm[m].min()), rhi=float(rpm[m].max()))

    # consistency mask using the fitted ratio of the reported gear
    ratio_ok = np.zeros(n, bool)
    for g, k in ratios.items():
        m = gear == g
        ratio_ok[m] = np.abs(rpm[m]/np.maximum(V[m],1e-6)/k - 1) < 0.06

    clean = (ratio_ok & (V > 3) & (thr > 0.9) & (brk < 0.05) & (clutch < 0.15)
             & (~air) & (np.abs(a0) < 12) & (~bad) & np.isfinite(acc))

    # gear time share (all moving) and clean stats
    dts = np.diff(T, prepend=T[0])
    share, g_t, g_v, g_a, g_r = {}, {}, {}, {}, {}
    for g in np.unique(gear):
        if g < 1: continue
        m = gear == g
        share[int(g)] = float(dts[m].sum())
        if (clean & m).sum():
            g_t[int(g)] = float(dts[clean & m].sum())
            g_v[int(g)] = V[clean & m]
            g_a[int(g)] = acc[clean & m]
            g_r[int(g)] = rpm[clean & m]

    bands = [(5,15),(15,25),(25,35),(35,45),(45,55),(55,65),(65,80)]
    band_a = {}
    for lo, hi in bands:
        m = clean & (V >= lo) & (V < hi)
        if m.sum() >= 20:
            band_a[(lo,hi)] = acc[m]

    # standing starts from every full stop: 0 -> 100 / 200 km/h
    launches = []
    stops, i = [], 0
    while i < n:
        if V[i] < 1:
            j = i
            while j < n and V[j] < 1: j += 1
            stops.append((i, j-1)); i = j
        else:
            i += 1
    for a, b in stops:
        k = b+1
        while k < n and V[k] < 2: k += 1
        if k >= n: continue
        for target, name in ((13.89, '0-50'), (27.78, '0-100'), (55.56, '0-200')):
            j = k
            while j < n and T[j]-T[a] < 25 and V[j] < target: j += 1
            if j >= n or V[j] < target: continue
            valid = (thr[k:j+1].mean() > 0.9 and not (V[k:j+1] < 1).any()
                     and not bad[k:j+1].any())
            launches.append(dict(t=float(T[a]), kind=name, time=float(T[j]-T[a]),
                                 valid=bool(valid),
                                 up=sum(1 for u in ups if T[a] <= u['t'] <= T[j]),
                                 slip=float(rear_slip[k:min(n,k+150)].max())))

    # fall recovery: time from reset until 90 % of the pre-fall speed is back
    fall_info = []
    for grp in falls:
        i0 = grp[0]
        vb = float(V[max(0,i0-60):i0+1].max())
        target = 0.9*vb
        j = i0+1
        while j < n and T[j]-T[i0] < 15 and V[j] < target:
            j += 1
        fall_info.append(dict(t=float(T[i0]), v=vb,
                              recovery=float(T[min(j,n-1)]-T[i0]),
                              back=bool(j < n and V[j] >= target)))

    # stopped / slow time
    stopped = float(dts[V < 1].sum()); slow = float(dts[V < 5].sum())

    dur = float(T[-1]-T[0])
    up_rpm = np.array([u['rpm_before'] for u in ups])
    return dict(path=path, label=LABEL.get(os.path.basename(path), os.path.basename(path)),
                carKey=rs[0].get('carKey', ''),
                n=n, dur=dur, dist=float(dist[-1]-dist[0]),
                avgv=float(dist[-1]-dist[0])/dur, maxv=float(V.max()),
                stopped=stopped, slow=slow, falls=fall_info, impacts=impacts,
                ups=ups, downs=downs, up_rpm=up_rpm, redline=float(redline),
                ratios=ratios, used=used, share=share, g_t=g_t, g_v=g_v, g_a=g_a,
                g_r=g_r, band_a=band_a, launches=launches,
                lost=sum(f['recovery'] for f in fall_info),
                T=T, V=V, D=D, P=P, rpm=rpm, gear=gear, acc=acc, clean=clean,
                thr=float(thr.mean()), brk=float(brk.mean()),
                thrArr=thr, rearSlip=rear_slip,
                nitro=float(bcol(rs,'nitrousOn').mean()),
                nitroMax=float(np.max(col(rs,'nitrous'))))

# ---------------------------------------------------------------- report
def fmt(x, n=1):
    return ("%%.%df" % n) % x

def md_report(runs, path="report.md"):
    L = []
    A = L.append
    A("# NFSU2 canyon runs - car performance\n")
    A("Generated from the blackbox CSVs (car feed). Speed m/s, * km/h where noted.\n")
    A("## Run summary\n")
    A("| run | time s | dist m | avg m/s | avg km/h | max km/h | falls | recovery s | adj. time s | impacts | stopped s |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for a in runs:
        A("| %s | %.1f | %.0f | %.1f | %.0f | %.0f | %d | %.1f | %.1f | %d | %.1f |"
          % (a['label'], a['dur'], a['dist'], a['avgv'], a['avgv']*3.6,
             a['maxv']*3.6, len(a['falls']), a['lost'], a['dur']-a['lost'],
             len(a['impacts']), a['stopped']))
    A("\n## Gearing (rpm per m/s, fitted on clean data)\n")
    A("| run | 1 | 2 | 3 | 4 | 5 | 6 |")
    A("|---|---|---|---|---|---|---|")
    for a in runs:
        A("| %s | %s |" % (a['label'], " | ".join(fmt(a['ratios'][g],0) if g in a['ratios'] else '-' for g in range(1,7))))
    A("\n## Time in gear (share of run) and clean acceleration\n")
    for a in runs:
        A("\n**%s**\n" % a['label'])
        A("| gear | share % | clean s | speed m/s | rpm | med accel m/s2 | p90 |")
        A("|---|---|---|---|---|---|---|")
        for g in sorted(a['share']):
            if g in a['g_a']:
                A("| %d | %.1f | %.1f | %.1f-%.1f | %.0f-%.0f | %.2f | %.2f |"
                  % (g, 100*a['share'][g]/a['dur'], a['g_t'][g],
                     a['g_v'][g].min(), a['g_v'][g].max(),
                     a['g_r'][g].min(), a['g_r'][g].max(),
                     float(np.median(a['g_a'][g])), float(np.percentile(a['g_a'][g],90))))
            else:
                A("| %d | %.1f | - | - | - | - | - |" % (g, 100*a['share'][g]/a['dur']))
    A("\n## Acceleration vs speed (clean full-throttle, m/s^2)\n")
    A("| speed band | " + " | ".join(a['label'] for a in runs) + " |")
    A("|---|" + "---|"*len(runs))
    bands = sorted({b for a in runs for b in a['band_a']})
    for b in bands:
        cells = []
        for a in runs:
            xs = a['band_a'].get(b)
            cells.append("%.2f (n=%d)" % (np.median(xs), len(xs)) if xs is not None else "-")
        A("| %d-%d m/s | %s |" % (b[0], b[1], " | ".join(cells)))
    A("\n## Shift points (upshift rpm before the shift)\n")
    A("| run | upshifts | med rpm | min | max | >8000 | >8300 |")
    A("|---|---|---|---|---|---|---|")
    for a in runs:
        r = a['up_rpm']
        A("| %s | %d | %.0f | %.0f | %.0f | %d | %d |"
          % (a['label'], len(r), np.median(r), r.min(), r.max(),
             int((r>8000).sum()), int((r>8300).sum())))
    A("\n## Falls / teleports\n")
    for a in runs:
        A("\n**%s** - %d\n" % (a['label'], len(a['falls'])))
        A("| t s | pre-fall m/s | recovery s | speed back |")
        A("|---|---|---|---|")
        for f in a['falls']:
            A("| %.1f | %.1f | %.1f | %s |" % (f['t'], f['v'], f['recovery'], "yes" if f['back'] else "no"))
    A("\n## Impacts (feed counters)\n")
    A("| run | count | med dv | max dv | walls |")
    A("|---|---|---|---|---|")
    for a in runs:
        dv = [x['dv'] for x in a['impacts']]
        walls = sum(1 for x in a['impacts'] if x['with_'] == 'wall')
        A("| %s | %d | %.1f | %.1f | %d |" % (a['label'], len(dv), np.median(dv), max(dv), walls))
    A("\n## Standing starts\n")
    for a in runs:
        A("\n**%s**\n" % a['label'])
        if not a['launches']:
            A("_none_")
        for l in a['launches']:
            A("- t=%.1f s  %s in %.2f s  (%d upshifts, max rear slip %.1f m/s)%s"
              % (l['t'], l['kind'], l['time'], l['up'], l['slip'],
                 "" if l['valid'] else "  *invalid: interrupted*"))
    open(path,'w').write("\n".join(L)+"\n")
    return path

# ---------------------------------------------------------------- figures
def figures(runs, outdir="figures"):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    os.makedirs(outdir, exist_ok=True)
    C = {a['label']: c for a, c in zip(runs, ['#1f77b4','#d62728','#2ca02c','#ff7f0e'])}

    # 1) speed traces with gear colour and event markers
    fig, axs = plt.subplots(len(runs), 1, figsize=(12, 2.6*len(runs)), sharex=False)
    if len(runs) == 1: axs = [axs]
    for ax, a in zip(axs, runs):
        ax.plot(a['T'], a['V']*3.6, lw=0.8, color='#333')
        for g, c in zip(sorted(a['share']), plt.cm.viridis(np.linspace(0,1,10))):
            m = a['gear'] == g
            ax.scatter(a['T'][m], a['V'][m]*3.6, s=1, color=c, label='g%d'%g)
        for f in a['falls']:
            ax.axvline(f['t'], color='red', ls='--', lw=1)
        for im in a['impacts']:
            if im['dv'] > 6:
                ax.axvline(im['t'], color='orange', ls=':', lw=1)
        ax.set_title("%s  (red dashed = fall/teleport, orange = hit >6 m/s)" % a['label'], loc='left')
        ax.set_ylabel("km/h"); ax.legend(ncol=6, fontsize=7, loc='lower right')
    axs[-1].set_xlabel("game time (s)")
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"traces.png"), dpi=130); plt.close(fig)

    # 2) rpm vs speed with gear ladder
    fig, ax = plt.subplots(figsize=(10,6))
    for a in runs:
        ls = '-' if 'uphill' in a['label'] else '--'
        for g, k in sorted(a['ratios'].items()):
            v = np.linspace(0, 80, 2)
            ax.plot(v, k*v, ls, lw=1, alpha=0.7, color=C[a['label']])
    for a in runs:
        ax.plot([], [], color=C[a['label']], label=a['label'])
    ax.axhline(8500, color='k', ls=':', lw=1); ax.set_xlim(0,80); ax.set_ylim(0,9500)
    ax.set_xlabel("speed (m/s)"); ax.set_ylabel("rpm"); ax.legend(fontsize=8)
    ax.set_title("Gear ladder: rpm = k * speed (slope = ratio)")
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"gear_ladder.png"), dpi=130); plt.close(fig)

    # 3) acceleration vs speed, median per band
    fig, axs = plt.subplots(1, 2, figsize=(13,5), sharey=True)
    for ax, direction in zip(axs, ('uphill','downhill')):
        for a in runs:
            if direction not in a['label']: continue
            xs, ys, lo, hi = [], [], [], []
            for b in sorted(a['band_a']):
                v = a['band_a'][b]
                xs.append((b[0]+b[1])/2); ys.append(np.median(v))
                lo.append(np.percentile(v,25)); hi.append(np.percentile(v,75))
            ax.plot(xs, ys, 'o-', color=C[a['label']], label=a['label'])
            ax.fill_between(xs, lo, hi, color=C[a['label']], alpha=0.12)
        ax.set_title(direction); ax.set_xlabel("speed (m/s)"); ax.grid(alpha=0.3)
    axs[0].set_ylabel("actual accel (m/s^2)"); axs[0].legend(fontsize=8)
    fig.suptitle("Clean full-throttle acceleration vs speed (band median, 25-75% band)")
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"accel_vs_speed.png"), dpi=130); plt.close(fig)

    # 4) gear usage + upshift rpm
    fig, axs = plt.subplots(1, 2, figsize=(13,4.5))
    w = 0.2
    for k, a in enumerate(runs):
        gs = sorted(a['share'])
        axs[0].bar(np.array(gs)+ (k-1.5)*w, [100*a['share'][g]/a['dur'] for g in gs],
                   width=w, color=C[a['label']], label=a['label'])
    axs[0].set_xlabel("gear"); axs[0].set_ylabel("% of run time"); axs[0].legend(fontsize=8)
    axs[0].set_title("Time spent in each gear")
    bins = np.arange(5000, 9250, 250)
    for a in runs:
        axs[1].hist(a['up_rpm'], bins=bins, alpha=0.5, label=a['label'], color=C[a['label']])
    axs[1].axvline(8500, color='k', ls=':', label='redline')
    axs[1].set_xlabel("rpm at upshift"); axs[1].set_ylabel("count"); axs[1].legend(fontsize=8)
    axs[1].set_title("Upshift rpm")
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"gear_usage.png"), dpi=130); plt.close(fig)

    # 5) pace and speed aligned by course distance (same ~7.9 km course)
    fig, axs = plt.subplots(1, 2, figsize=(14, 5.2))
    for a in runs:
        d = a['D'] - a['D'][0]
        t = a['T'] - a['T'][0]
        axs[0].plot(d/1000, t, color=C[a['label']], lw=1.2, label=a['label'])
        axs[1].plot(d/1000, a['V']*3.6, color=C[a['label']], lw=0.7, alpha=0.85, label=a['label'])
        for f in a['falls']:
            df = np.interp(f['t'], a['T'], d)
            axs[0].plot(df/1000, f['t']-a['T'][0], 'v', color=C[a['label']], ms=7)
            axs[1].plot(df/1000, np.interp(f['t'], a['T'], a['V'])*3.6, 'v', color=C[a['label']], ms=7)
    axs[0].set_xlabel('distance from run start (km)'); axs[0].set_ylabel('elapsed (s)')
    axs[0].set_title('Race pace vs distance (triangles = fall)'); axs[0].legend(fontsize=8); axs[0].grid(alpha=.3)
    axs[1].set_xlabel('distance from run start (km)'); axs[1].set_ylabel('km/h')
    axs[1].set_title('Speed vs distance'); axs[1].grid(alpha=.3)
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"pace_vs_distance.png"), dpi=130); plt.close(fig)

    # 6) actual acceleration per gear
    fig, ax = plt.subplots(figsize=(10,5))
    w = 0.2
    for k, a in enumerate(runs):
        gs = [g for g in sorted(a['g_a']) if len(a['g_a'][g]) >= 15]
        med = [np.median(a['g_a'][g]) for g in gs]
        p90 = [np.percentile(a['g_a'][g],90) for g in gs]
        ax.bar(np.array(gs)+(k-1.5)*w, med, width=w, color=C[a['label']], label=a['label'], alpha=.85)
        ax.errorbar(np.array(gs)+(k-1.5)*w, med, yerr=[np.zeros(len(med)), np.array(p90)-med],
                    fmt='none', ecolor='k', elinewidth=.7, capsize=2)
    ax.set_xlabel('gear'); ax.set_ylabel('actual accel (m/s^2)')
    ax.set_title('Median acceleration per gear, full throttle (whisker = p90)')
    ax.legend(fontsize=8); ax.grid(alpha=.3, axis='y')
    fig.tight_layout(); fig.savefig(os.path.join(outdir,"accel_by_gear.png"), dpi=130); plt.close(fig)

    return outdir

if __name__ == '__main__':
    paths = sys.argv[1:] or RUNS
    runs = [analyse(p) for p in paths]
    p = md_report(runs)
    d = figures(runs)
    print("wrote", p, "and", d)
