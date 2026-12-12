import glob, os
import numpy as np
import nfsu_analyze as A

files = sorted(f for f in glob.glob("external-*.csv") if "unlimited" not in f.lower())
for f in files:
    a = A.analyse(f)
    k = sorted(a['ratios'])
    print("="*72)
    print(os.path.basename(f))
    print("  carKey %s | %.1f s | %.0f m | avg %.0f km/h | max %.0f km/h (g%d) | thr %.2f brk %.2f nitro %.2f"%(
        A.load(f)[0]['carKey'], a['dur'], a['dist'], a['avgv']*3.6, a['maxv']*3.6,
        a['gear'][int(np.argmax(a['V']))], a['thr'], a['brk'], a['nitroMax']))
    print("  falls %d (recovery %.1f s) | impacts %d | hits>6 %d | stopped %.1f s"%(
        len(a['falls']), a['lost'], len(a['impacts']), sum(1 for x in a['impacts'] if x['dv']>6), a['stopped']))
    print("  gears used %s | ratios %s"%(k, {g: round(a['ratios'][g]) for g in k}))
    print("  share %s | upshift med %.0f (>8000 %d/%d)"%(
        {g: round(100*t/a['dur'],1) for g,t in sorted(a['share'].items())},
        np.median(a['up_rpm']) if len(a['up_rpm']) else float('nan'),
        int((a['up_rpm']>8000).sum()), len(a['up_rpm'])))
    print("  big hits:", [(round(x['t']-a['T'][0],1), round(x['dv'],1), round(x['v'],1), x['with_']) for x in a['impacts'] if x['dv']>10])
