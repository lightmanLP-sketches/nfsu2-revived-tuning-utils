#!/usr/bin/env python3
"""Deeper NFSU2 blackbox CSV analysis: clean driving, gears, shifts, crashes."""
import csv, sys, math, statistics as st

def load(path):
    rows = list(csv.DictReader(open(path, newline='')))
    seen, rs = set(), []
    for r in rows:                       # the feed is stored twice per tick
        if r['time'] in seen: continue
        seen.add(r['time']); rs.append(r)
    return rs

def g(r, k, d=0.0):
    try: return float(r.get(k, d))
    except (TypeError, ValueError): return d

def teleport_idx(rs):
    idx = []
    for i in range(1, len(rs)):
        p0 = [g(rs[i-1], 'pos.%d'%j) for j in range(3)]
        p1 = [g(rs[i],   'pos.%d'%j) for j in range(3)]
        if math.dist(p0,p1) > 15 or (g(rs[i-1],'speed') > 5 and g(rs[i],'speed') < 0.5):
            idx.append(i)
    return idx

def counter_events(rs, key):
    out, last = [], None
    for i, r in enumerate(rs):
        n = int(g(r, 'events.'+key))
        if last is not None and n > last:
            out += [i]*(n-last)
        last = n
    return out

def analyse(path):
    rs = load(path)
    n = len(rs)
    T = [g(r,'time') for r in rs]
    V = [g(r,'speed') for r in rs]
    rpm = [g(r,'rpm') for r in rs]
    gear = [int(g(r,'gear')) for r in rs]
    thr = [g(r,'throttle') for r in rs]
    brake = [g(r,'brake') for r in rs]
    clutch = [g(r,'clutch') for r in rs]
    air = [r.get('airborne') == 'true' for r in rs]
    a0 = [g(r,'accel.0') for r in rs]
    redline = g(rs[0],'rpmRedline'); maxrpm = g(rs[0],'rpmMax')

    tp = teleport_idx(rs)
    imp = counter_events(rs, 'impacts')
    up = counter_events(rs, 'shiftsUp')
    dn = counter_events(rs, 'shiftsDown')
    last_imp = [(g(rs[i],'events.impactDv'), g(rs[i],'events.impactSpeed'),
                 rs[i].get('events.impactWith','')) for i in imp]

    # time contaminated by a fall / reset and short recovery
    bad = [False]*n
    for i in tp:
        for j in range(max(0,i-1), min(n, i+90)):   # 1.5 s recovery
            bad[j] = True
    for i in imp:
        for j in range(max(0,i-2), min(n, i+8)):
            bad[j] = True

    # actual longitudinal accel from speed (central diff, ~0.1 s)
    acc = [None]*n
    for i in range(1, n-1):
        dt = T[i+1]-T[i-1]
        if 0.02 < dt < 0.2:
            acc[i] = (V[i+1]-V[i-1])/dt

    # clean full-throttle driving in a steady gear
    clean = [False]*n
    for i in range(4, n-4):
        steady = all(gear[j]==gear[i] for j in range(i-4, i+5))
        if (steady and gear[i] >= 1 and V[i] > 3 and thr[i] > 0.9 and brake[i] < 0.05
                and clutch[i] < 0.15 and not air[i] and abs(a0[i]) < 12
                and acc[i] is not None and not bad[i]):
            clean[i] = True

    # gear ratio fit rpm = k * speed (through origin) and R^2
    ratios = {}
    for gg in sorted(set(gear)):
        if gg < 1: continue
        xs = [V[i] for i in range(n) if clean[i] and gear[i]==gg and rpm[i] > 1200]
        ys = [rpm[i] for i in range(n) if clean[i] and gear[i]==gg and rpm[i] > 1200]
        if len(xs) < 20: continue
        k = sum(x*y for x,y in zip(xs,ys))/sum(x*x for x in xs)
        ybar = sum(ys)/len(ys)
        ssr = sum((y-k*x)**2 for x,y in zip(xs,ys))
        sst = sum((y-ybar)**2 for y in ys)
        ratios[gg] = (k, 1-ssr/sst, min(xs), max(xs), min(ys), max(ys), len(xs))

    # gear time & speed & accel (clean only), plus all-time gear usage
    gear_t, gear_v, gear_a, gear_r, gear_share = {}, {}, {}, {}, {}
    total_t = sum(T[i+1]-T[i] for i in range(n-1))
    for i in range(n-1):
        gg = gear[i]
        if gg < 1: continue
        gear_share[gg] = gear_share.get(gg,0) + (T[i+1]-T[i])
        if clean[i]:
            gear_t[gg] = gear_t.get(gg,0) + (T[i+1]-T[i])
            gear_v.setdefault(gg,[]).append(V[i])
            gear_a.setdefault(gg,[]).append(acc[i])
            gear_r.setdefault(gg,[]).append(rpm[i])

    # speed band acceleration, clean only
    bands = [(5,15),(15,25),(25,35),(35,45),(45,55),(55,65),(65,80)]
    band_a = {}
    for i in range(n):
        if not clean[i]: continue
        for lo,hi in bands:
            if lo <= V[i] < hi:
                band_a.setdefault((lo,hi),[]).append(acc[i]); break

    # upshift details: rpm before, rpm after 0.5 s, speed loss
    upinfo = []
    for i in up:
        j = min(n-1, i+30)
        if j <= i: continue
        upinfo.append((T[i], gear[max(0,i-1)], rpm[max(0,i-1)], rpm[j], V[max(0,i-1)], min(V[i:j+1]), V[j]))

    stopped = sum(T[i+1]-T[i] for i in range(n-1) if V[i] < 1.0)
    dur = T[-1]-T[0]
    dist = g(rs[-1],'distance')-g(rs[0],'distance')

    return dict(path=path, n=n, dur=dur, dist=dist, redline=redline, maxrpm=maxrpm,
                tp=tp, imp=imp, last_imp=last_imp, up=up, dn=dn, upinfo=upinfo,
                ratios=ratios, gear_t=gear_t, gear_v=gear_v, gear_a=gear_a,
                gear_r=gear_r, gear_share=gear_share, band_a=band_a,
                stopped=stopped, maxv=max(V), avgv=dist/dur,
                thr=sum(thr)/n, nitro=sum(1 for i in range(n) if rs[i].get('nitrousOn')=='true')/n)

def med(xs): return st.median(xs) if xs else float('nan')
def pct(xs,p):
    xs=sorted(xs)
    return xs[min(len(xs)-1, int(len(xs)*p))] if xs else float('nan')

files = sys.argv[1:] or ["1-5-up.csv","1-5-down.csv","1-6-quick-up.csv","1-6-quick-down.csv"]
for p in files:
    a = analyse(p)
    print("="*84); print(p)
    print("  duration %.1f s  distance %.0f m  avg %.1f m/s (%.0f km/h)  max %.1f m/s (%.0f km/h)"
          % (a['dur'], a['dist'], a['avgv'], a['avgv']*3.6, a['maxv'], a['maxv']*3.6))
    print("  stopped (<1 m/s): %.1f s   falls/teleports: %d   impact events: %d"
          % (a['stopped'], len(a['tp']), len(a['imp'])))
    print("  throttle mean %.2f   nitrous-on %.2f%% of time" % (a['thr'], 100*a['nitro']))
    if a['last_imp']:
        dv=[x[0] for x in a['last_imp']]
        print("  impactDv med %.1f max %.1f m/s (%.0f km/h)   wall %d/%d"
              % (med(dv), max(dv), max(dv)*3.6,
                 sum(1 for x in a['last_imp'] if x[2]=='wall'), len(dv)))
    print("  gears: ratio rpm/(m/s) [R2, speed range, rpm range]")
    for gg,(k,r2,vlo,vhi,rlo,rhi,cnt) in sorted(a['ratios'].items()):
        print("     g%d  %6.1f  R2=%.3f  v %5.1f-%5.1f  rpm %4.0f-%4.0f  n=%d"
              % (gg,k,r2,vlo,vhi,rlo,rhi,cnt))
    print("  %3s %7s %7s %7s %11s %8s %8s" % ("gear","share%","clean s","v med","med a m/s2","rpm med","p90 a"))
    for gg in sorted(a['gear_share']):
        s = 100*a['gear_share'][gg]/(a['dur'] or 1)
        if gg in a['gear_t']:
            print("  %3d %7.1f %7.1f %7.1f %11.2f %8.0f %8.2f"
                  % (gg, s, a['gear_t'][gg], med(a['gear_v'][gg]), med(a['gear_a'][gg]),
                     med(a['gear_r'][gg]), pct(a['gear_a'][gg],.9)))
        else:
            print("  %3d %7.1f %7s" % (gg,s,"-"))
    print("  clean accel by speed band (m/s^2):")
    for b in sorted(a['band_a']):
        xs=a['band_a'][b]
        print("     %2d-%2d m/s (%3d-%3d km/h) med %5.2f p90 %5.2f n=%d"
              % (b[0],b[1],b[0]*3.6,b[1]*3.6,med(xs),pct(xs,.9),len(xs)))
    print("  upshifts (t, from g, rpm before -> after, v before -> min -> after):")
    for t,gg,r0,r1,v0,vmin,v1 in a['upinfo']:
        print("     t=%8.2f g%d %4.0f -> %4.0f rpm   %.1f -> %.1f -> %.1f m/s"
              % (t,gg,r0,r1,v0,vmin,v1))
