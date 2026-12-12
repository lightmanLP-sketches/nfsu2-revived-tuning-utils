#!/usr/bin/env python3
"""Analyse blackbox CSV runs (NFSU2 car feed) for car performance.

Usage: python analyze_perf.py [file.csv ...]
No third-party packages needed.
"""
import csv, sys, math, statistics as st

COL = lambda r, k: r.get(k, '')

def load(path):
    rows = list(csv.DictReader(open(path, newline='')))
    # the blackbox sometimes stores each feed message twice (identical rows)
    seen, rs = set(), []
    for r in rows:
        t = r['time']
        if t in seen:
            continue
        seen.add(t)
        rs.append(r)
    return rs

def f(r, k, d=0.0):
    v = r.get(k)
    try:
        return float(v)
    except (TypeError, ValueError):
        return d

def gear_of(r):
    return int(f(r, 'gear'))

def rpm_speed_ratio(rs):
    """Median rpm per m/s for each gear (constant = gear ratio * final * k)."""
    buckets = {}
    for r in rs:
        g = gear_of(r)
        v = f(r, 'speed')
        if g < 1 or v < 5 or f(r, 'clutch') > 0.15:
            continue
        if f(r, 'throttle') < 0.3 or f(r, 'brake') > 0.5:
            continue
        if abs(f(r, 'accel.0')) > 8:  # impact / teleport
            continue
        buckets.setdefault(g, []).append(f(r, 'rpm') / v)
    return {g: st.median(v) for g, v in buckets.items()}

def teleports(rs):
    out = []
    for i in range(1, len(rs)):
        p0 = [f(rs[i-1], 'pos.%d' % j) for j in range(3)]
        p1 = [f(rs[i], 'pos.%d' % j) for j in range(3)]
        d = math.dist(p0, p1)
        v0, v1 = f(rs[i-1], 'speed'), f(rs[i], 'speed')
        # a reset/teleport: big position jump, or the car stops dead while moving
        if d > 15 or (v0 > 5 and v1 < 0.5):
            out.append((f(rs[i], 'time'), d, v0, v1))
    return out

def impacts(rs):
    out = []
    last = None
    for r in rs:
        n = int(f(r, 'events.impacts'))
        if last is not None and n > last:
            for _ in range(n - last):
                out.append((f(r, 'time'), f(r, 'events.impactDv'),
                            f(r, 'events.impactSpeed'), r.get('events.impactWith', '')))
        last = n
    return out

def shifts(rs, key):
    """Frames where the shiftsUp/shiftsDown counter grew."""
    out = []
    last = None
    for i, r in enumerate(rs):
        n = int(f(r, 'events.' + key))
        if last is not None and n > last:
            for _ in range(n - last):
                out.append(i)
        last = n
    return out

def driving_mask(r, v):
    return (gear_of(r) >= 1 and v > 2 and f(r, 'throttle') > 0.5
            and f(r, 'brake') < 0.2 and f(r, 'clutch') < 0.3
            and not (r.get('airborne') == 'true') and abs(f(r, 'accel.0')) < 12)

def analyse(path):
    rs = load(path)
    n = len(rs)
    t0, t1 = f(rs[0], 'time'), f(rs[-1], 'time')
    dur = t1 - t0

    # real dv/dt from speed (m/s^2), central difference ~0.1 s
    acc = [None] * n
    for i in range(1, n - 1):
        dt = f(rs[i+1], 'time') - f(rs[i-1], 'time')
        if 0.02 < dt < 0.2:
            acc[i] = (f(rs[i+1], 'speed') - f(rs[i-1], 'speed')) / dt

    tp = teleports(rs)
    imp = impacts(rs)

    # gear time & speed & actual accel, only clean driving
    gear_time, gear_speed, gear_acc, gear_rpm, gear_dt = {}, {}, {}, {}, {}
    for i, r in enumerate(rs):
        v = f(r, 'speed')
        if not driving_mask(r, v) or acc[i] is None:
            continue
        g = gear_of(r)
        dt = f(rs[i+1], 'time') - f(rs[i], 'time') if i + 1 < n else 0.0167
        gear_time[g] = gear_time.get(g, 0) + dt
        gear_dt.setdefault(g, []).append(dt)
        gear_speed.setdefault(g, []).append(v)
        gear_acc.setdefault(g, []).append(acc[i])
        gear_rpm.setdefault(g, []).append(f(r, 'rpm'))

    ratio = rpm_speed_ratio(rs)

    up = shifts(rs, 'shiftsUp')
    dn = shifts(rs, 'shiftsDown')
    up_rpm = [f(rs[max(0, i-1)], 'rpm') for i in up]
    up_v = [f(rs[max(0, i-1)], 'speed') for i in up]
    up_gear = [gear_of(rs[max(0, i-1)]) for i in up]

    # acceleration pulls: throttle-on stretches, report best 2 s and by speed band
    band = [(0,10),(10,20),(20,30),(30,40),(40,50),(50,60),(60,80)]
    band_acc = {b: [] for b in band}
    for i, r in enumerate(rs):
        if acc[i] is None or not driving_mask(r, f(r,'speed')):
            continue
        v = f(r, 'speed')
        for lo, hi in band:
            if lo <= v < hi:
                band_acc[(lo, hi)].append(acc[i])
                break

    move = [r for r in rs if f(r, 'speed') > 2]
    moving_time = sum(
        f(rs[i+1],'time') - f(rs[i],'time') for i in range(n-1)
        if f(rs[i],'speed') > 2)
    avg_moving = (sum(f(r,'speed') for r in move)/len(move)) if move else 0

    return dict(path=path, n=n, dur=dur, dist=f(rs[-1],'distance')-f(rs[0],'distance'),
                maxv=max(f(r,'speed') for r in rs), avgv=avg_moving,
                moving_time=moving_time, tp=tp, imp=imp,
                gear_time=gear_time, gear_speed=gear_speed, gear_acc=gear_acc,
                gear_rpm=gear_rpm, ratio=ratio, up=up, dn=dn,
                up_rpm=up_rpm, up_v=up_v, up_gear=up_gear,
                band_acc=band_acc, redline=f(rs[0],'rpmRedline'), maxrpm=f(rs[0],'rpmMax'))

def med(xs):
    xs = [x for x in xs if x is not None]
    return st.median(xs) if xs else float('nan')

def main(paths):
    for p in paths:
        if not p.lower().endswith('.csv'):
            continue
        a = analyse(p)
        print("=" * 78)
        print(p)
        print("  samples %d (deduped)  duration %.1f s  distance %.0f m" % (a['n'], a['dur'], a['dist']))
        print("  avg moving speed %.1f m/s (%.0f km/h)  max %.1f m/s (%.0f km/h)"
              % (a['avgv'], a['avgv']*3.6, a['maxv'], a['maxv']*3.6))
        print("  teleports / falls: %d" % len(a['tp']))
        for t, d, v0, v1 in a['tp']:
            print("     t=%8.2f  pos jump %6.1f m  speed %.1f -> %.1f m/s" % (t, d, v0, v1))
        print("  impacts counted: %d" % len(a['imp']))
        if a['imp']:
            dv = [x[1] for x in a['imp']]
            print("     impactDv med %.1f / max %.1f m/s   at speed med %.1f m/s   walls %d"
                  % (med(dv), max(dv), med([x[2] for x in a['imp']]),
                     sum(1 for x in a['imp'] if x[3] == 'wall')))
        print("  upshifts %d  downshifts %d   (rpm at upshift med %.0f, redline %.0f)"
              % (len(a['up']), len(a['dn']), med(a['up_rpm']), a['redline']))
        print("  rpm per m/s by gear:", {g: round(v) for g, v in sorted(a['ratio'].items())})
        print("  %3s %8s %8s %10s %10s %9s %9s" % ("gear", "time s", "speed lo", "speed hi", "med m/s2", "med rpm", "share"))
        total = sum(a['gear_time'].values()) or 1
        for g in sorted(a['gear_time']):
            print("  %3d %8.1f %8.1f %10.1f %10.2f %9.0f %8.1f%%"
                  % (g, a['gear_time'][g], min(a['gear_speed'][g]), max(a['gear_speed'][g]),
                     med(a['gear_acc'][g]), med(a['gear_rpm'][g]), 100*a['gear_time'][g]/total))
        print("  accel by speed band (m/s^2, actual dv/dt):")
        for b in sorted(a['band_acc']):
            xs = a['band_acc'][b]
            if xs:
                print("     %2d-%2d m/s (%3d-%3d km/h): med %5.2f  p90 %5.2f  n=%d"
                      % (b[0], b[1], b[0]*3.6, b[1]*3.6,
                         med(xs), sorted(xs)[int(len(xs)*0.9)-1 if len(xs)>1 else 0], len(xs)))

if __name__ == '__main__':
    main(sys.argv[1:] or ["1-5-up.csv", "1-5-down.csv", "1-6-quick-up.csv", "1-6-quick-down.csv"])
