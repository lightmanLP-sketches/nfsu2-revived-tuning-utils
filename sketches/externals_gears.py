#!/usr/bin/env python3
"""Per-gear breakdown of the external set (good runs), 5-sp vs 6-sp."""
import numpy as np
import nfsu_analyze as A

FILES = [
 ("external-full-5speed-downhill-1.csv","5sp down 1","down","5"),
 ("external-full-5speed-downhill-2.csv","5sp down 2","down","5"),
 ("external-full-5speed-downhill-3.csv","5sp down 3","down","5"),
 ("external-full-5speed-downhill-4.csv","5sp down 4","down","5"),
 ("external-full-6speed-downhill-4.csv","6sp down 4","down","6"),
 ("external-full-6speed-downhill-5.csv","6sp down 5","down","6"),
 ("extenal-full-5speed-uphill-2.csv","5sp up 2","up","5"),
 ("extenal-full-5speed-uphill-3.csv","5sp up 3","up","5"),
 ("external-full-6speed-uphill-2.csv","6sp up 2","up","6"),
 ("external-full-6speed-uphill-3.csv","6sp up 3","up","6"),
]
GROUPS=[("down","5"),("down","6"),("up","5"),("up","6")]
rs=[]
for path,label,direc,setup in FILES:
    a=A.analyse(path); a.update(label=label,direc=direc,setup=setup); rs.append(a)

def agg(direc,setup,g):
    rows=[a for a in rs if a['direc']==direc and a['setup']==setup and g in a['g_a'] and len(a['g_a'][g])>=10]
    if not rows: return None
    acc=[float(np.median(a['g_a'][g])) for a in rows]
    p90=[float(np.percentile(a['g_a'][g],90)) for a in rows]
    share=[100*a['share'][g]/a['dur'] for a in rows if g in a['share']]
    vlo=[float(np.percentile(a['g_v'][g],10)) for a in rows]
    vhi=[float(np.percentile(a['g_v'][g],90)) for a in rows]
    vmax=[float(a['g_v'][g].max()) for a in rows]
    rlo=[float(np.percentile(a['g_r'][g],10)) for a in rows]
    rhi=[float(np.percentile(a['g_r'][g],90)) for a in rows]
    return dict(n=len(rows),k=rows[0]['ratios'][g],
                acc=float(np.mean(acc)),p90=float(np.mean(p90)),
                share=float(np.mean(share)),
                vlo=float(np.median(vlo)),vhi=float(np.median(vhi)),vmax=max(vmax),
                rlo=float(np.median(rlo)),rhi=float(np.median(rhi)))

def table(title, fn, fmt):
    print("\n## %s\n"%title)
    print("| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |")
    print("|---|---|---|---|---|")
    for g in range(1,7):
        cells=[]
        for d,s in GROUPS:
            x=agg(d,s,g); cells.append(fmt(x) if x else "-")
        print("| %d | %s |"%(g," | ".join(cells)))

table("Time in gear (% of run, good runs)",
      None, lambda x: "%.1f"%x['share'])
table("Ratio and typical speed band (rpm per m/s; p10-p90 m/s, top speed)",
      None, lambda x: "%.0f, %.0f-%.0f m/s (max %.0f)"%(x['k'],x['vlo'],x['vhi'],x['vmax']))
table("Typical rpm band per gear (p10-p90)",
      None, lambda x: "%.0f-%.0f"%(x['rlo'],x['rhi']))
table("Acceleration per gear (m/s^2, median / p90, clean full throttle)",
      None, lambda x: "%.2f / %.2f"%(x['acc'],x['p90']))
