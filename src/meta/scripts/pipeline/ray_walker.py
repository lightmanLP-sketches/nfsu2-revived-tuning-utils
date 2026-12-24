# -*- coding: utf-8 -*-
"""
08_ray_walker.py - pixel rays ON THE ORIGINAL IMAGE (never on the outline).

The sculpt_autoclean mask is only a hint area for seeds and coverage control.
The ray itself walks the source luminance of 4000.png:
  * 1 px steps, no jumps;
  * cross rays find the bright-band edges by luminance;
  * an adaptive threshold stops a white ray from drifting onto a gray/dark shortcut;
  * if luminance drops ahead, the ray stops.

Run: python -u 08_ray_walker.py  (numpy, scipy, cv2).
"""
import os, json, math, subprocess
import numpy as np
import cv2
from scipy import ndimage
PROBE_DIR = os.environ.get('QGIS_SCULPT_PROBE_DIR', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000_probe')
ORIGINAL_PNG = os.environ.get('QGIS_SCULPT_ORIGINAL_PNG', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000.png')
QGIS_BIN = os.environ.get('QGIS_SCULPT_QGIS_BIN', 'C:\\Program Files\\QGIS 3.44.16\\bin')
_env_img = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_GRAYSCALE)
if _env_img is not None:
    H, W = _env_img.shape
else:
    H = W = 2048
if os.environ.get('QGIS_SCULPT_W'):
    W = int(os.environ['QGIS_SCULPT_W'])
if os.environ.get('QGIS_SCULPT_H'):
    H = int(os.environ['QGIS_SCULPT_H'])
SRC_GPKG = os.path.join(PROBE_DIR, 'sculpt_autoclean.gpkg')
MASK_TIF = os.path.join(PROBE_DIR, 'centerline_mask.tif')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'gray_ray_centerlines.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'gray_ray_centerlines.gpkg')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'gray_ray_centerlines_preview.png')
RAY_STEP = 0.5
MAX_RAY = 40.0
MAX_WALK = 20000
RDP_EPS = 1.0
MIN_ROAD_L = 40.0
KEEP_RATIO = 0.68
COVERED_DONE = 0.99
MAX_ROAD_W = 42.0
EDGE_DROP_MIN = 12.0
MIN_SIDE_DIST = 1.0

def ensure_mask():
    if os.path.isfile(MASK_TIF):
        return
    gdal = os.path.join(QGIS_BIN, 'gdal_rasterize.exe')
    subprocess.check_call([gdal, '-burn', '255', '-ts', str(W), str(H), '-te', '0', str(-H), str(W), '0', '-ot', 'Byte', '-f', 'GTiff', SRC_GPKG, MASK_TIF])

def rdp(points, eps):
    if len(points) < 3:
        return points[:]
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = (bx - ax, by - ay)
        den = dx * dx + dy * dy
        maxd = -1.0
        idx = -1
        for i in range(a + 1, b):
            px, py = points[i]
            if den == 0:
                d2 = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / den))
                qx, qy = (ax + t * dx, ay + t * dy)
                d2 = (px - qx) ** 2 + (py - qy) ** 2
            if d2 > maxd:
                maxd = d2
                idx = i
        if maxd > eps * eps:
            keep[idx] = True
            stack.append((a, idx))
            stack.append((idx, b))
    return [p for p, k in zip(points, keep) if k]

def length_px(pts):
    return sum((math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)))

class ImageRayWalker:

    def __init__(self, lum, domain, mask=None):
        self.L = lum.astype(np.float32)
        self.H, self.W = lum.shape
        self.domain = domain
        self.mask = mask if mask is not None else domain
        self.covered = np.zeros(lum.shape, dtype=bool)
        self.walked = np.zeros(lum.shape, dtype=bool)
        self.covered_n = 0
        self.total_domain = int(domain.sum())
        self.dt = ndimage.distance_transform_edt(domain)

    def valid(self, x, y, thr):
        r = int(round(y))
        c = int(round(x))
        return 0 <= r < self.H and 0 <= c < self.W and (self.L[r, c] >= thr)

    def ray_len_img(self, x, y, dx, dy, thr, max_dist=MAX_RAY, use_mask=False):
        """Ray along original luminance (and on gray sections within the mask)."""
        t = 0.0
        last = 0.0
        while t < max_dist:
            t += RAY_STEP
            r = int(round(y + dy * t))
            c = int(round(x + dx * t))
            if r < 0 or r >= self.H or c < 0 or (c >= self.W) or (self.L[r, c] < thr):
                break
            if use_mask and (not self.mask[r, c]):
                break
            last = t
        return last

    def ray_len_domain(self, x, y, dx, dy, max_dist=MAX_RAY):
        """Ray along the domain corridor (mask+MIN_ROAD_L): for gray/dark sections."""
        t = 0.0
        last = 0.0
        while t < max_dist:
            t += RAY_STEP
            r = int(round(y + dy * t))
            c = int(round(x + dx * t))
            if r < 0 or r >= self.H or c < 0 or (c >= self.W) or (not self.domain[r, c]):
                break
            last = t
        return last

    def stamp_domain(self, x, y, nx, ny, lp, lm):
        for sign, dist in ((1.0, lp), (-1.0, lm)):
            t = 0.0
            while t <= dist + 1e-06:
                r = int(round(y + sign * ny * t))
                c = int(round(x + sign * nx * t))
                if 0 <= r < self.H and 0 <= c < self.W and self.domain[r, c]:
                    if not self.covered[r, c]:
                        self.covered[r, c] = True
                        self.covered_n += 1
                t += 0.5

    def stamp_img(self, x, y, nx, ny, lp, lm, thr, use_mask=False):
        for sign, dist in ((1.0, lp), (-1.0, lm)):
            t = 0.0
            while t <= dist + 1e-06:
                r = int(round(y + sign * ny * t))
                c = int(round(x + sign * nx * t))
                if 0 <= r < self.H and 0 <= c < self.W and (self.L[r, c] >= thr) and (not use_mask or self.mask[r, c]):
                    if not self.covered[r, c]:
                        self.covered[r, c] = True
                        if self.domain[r, c]:
                            self.covered_n += 1
                t += 0.5

    def corridor_ok(self, x, y, dx, dy, ref_width=None):
        """Check that point (x,y) lies on a road/shortcut ribbon:
        both cross rays hit BOTH edges, width is finite and reasonable,
        both edges have a luminance drop, not an open wall/background."""
        r = int(round(y))
        c = int(round(x))
        if not (0 <= r < self.H and 0 <= c < self.W):
            return (False, 0.0)
        lc = float(self.L[r, c])
        if lc < MIN_ROAD_L or not self.mask[r, c]:
            return (False, 0.0)
        as_gray = lc < 170.0
        thr = max(MIN_ROAD_L, KEEP_RATIO * lc)
        n = np.array([-dy, dx], float)
        norm = math.hypot(n[0], n[1])
        if norm == 0:
            return (False, 0.0)
        n /= norm
        lp = self.ray_len_img(x, y, n[0], n[1], thr, MAX_RAY, use_mask=as_gray)
        lm = self.ray_len_img(x, y, -n[0], -n[1], thr, MAX_RAY, use_mask=as_gray)
        if lp >= MAX_RAY - 1e-06 or lm >= MAX_RAY - 1e-06:
            return (False, lp + lm)
        if lp < MIN_SIDE_DIST or lm < MIN_SIDE_DIST:
            return (False, lp + lm)
        w = lp + lm
        if w < 2.5 or w > MAX_ROAD_W:
            return (False, w)
        if ref_width is not None and ref_width > 0:
            if w < 0.18 * ref_width or w > 2.6 * ref_width + 10.0:
                return (False, w)
        if abs(lp - lm) > max(2.5, 0.7 * w):
            return (False, w)
        for sign, dist in ((1.0, lp), (-1.0, lm)):
            xin = x + sign * n[0] * max(0.0, dist - 1.0)
            yin = y + sign * n[1] * max(0.0, dist - 1.0)
            rin = int(round(yin))
            cin = int(round(xin))
            if not (0 <= rin < self.H and 0 <= cin < self.W):
                return (False, w)
            lin = float(self.L[rin, cin])
            xout = x + sign * n[0] * (dist + 0.75)
            yout = y + sign * n[1] * (dist + 0.75)
            rout = int(round(yout))
            cout = int(round(xout))
            if 0 <= rout < self.H and 0 <= cout < self.W:
                lout = float(self.L[rout, cout])
            else:
                lout = 0.0
            if not (as_gray and (not self.mask[rout, cout])):
                if lin - lout < EDGE_DROP_MIN:
                    return (False, w)
        return (True, w)

    def trace(self, sr, sc, dx, dy):
        d = np.array([dx, dy], float)
        d /= np.linalg.norm(d)
        p = np.array([float(sc), float(sr)])
        prev = None
        pts = []
        self.walked[sr, sc] = True
        for _ in range(MAX_WALK):
            r = int(round(p[1]))
            c = int(round(p[0]))
            if not (0 <= r < self.H and 0 <= c < self.W):
                break
            lc = float(self.L[r, c])
            if lc < MIN_ROAD_L or not self.mask[r, c]:
                break
            as_gray = lc < 170.0
            n = np.array([-d[1], d[0]])
            if as_gray:
                thr = MIN_ROAD_L
                lp = self.ray_len_domain(p[0], p[1], n[0], n[1], MAX_RAY)
                lm = self.ray_len_domain(p[0], p[1], -n[0], -n[1], MAX_RAY)
                shift = max(-1.5, min(1.5, 0.5 * (lp - lm)))
                self.stamp_domain(p[0], p[1], n[0], n[1], lp, lm)
            else:
                thr = max(MIN_ROAD_L, KEEP_RATIO * lc)
                lp = self.ray_len_img(p[0], p[1], n[0], n[1], thr)
                lm = self.ray_len_img(p[0], p[1], -n[0], -n[1], thr)
                shift = max(-1.0, min(1.0, 0.5 * (lp - lm)))
                self.stamp_img(p[0], p[1], n[0], n[1], lp, lm, thr)
            if abs(shift) > 1e-06:
                np0 = p + n * shift
                r0 = int(round(np0[1]))
                c0 = int(round(np0[0]))

                def ok_pt(px_, py_):
                    rr_ = int(round(py_))
                    cc_ = int(round(px_))
                    return 0 <= rr_ < self.H and 0 <= cc_ < self.W and (self.L[rr_, cc_] >= thr) and (not as_gray or self.mask[rr_, cc_])
                if not ok_pt(np0[0], np0[1]):
                    for frac in (0.65, 0.35, 0.0):
                        nt = p + n * (shift * frac)
                        if ok_pt(nt[0], nt[1]):
                            p = nt
                            break
                else:
                    p = np0
            r = int(round(p[1]))
            c = int(round(p[0]))
            if not (0 <= r < self.H and 0 <= c < self.W) or self.L[r, c] < MIN_ROAD_L or (not self.mask[r, c]):
                break
            self.walked[r, c] = True
            pts.append((float(p[0]) + 0.5, -(float(p[1]) + 0.5)))
            base = (int(round(p[1])), int(round(p[0])))
            cur_w = lp + lm
            cands = []
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    if dr == 0 and dc == 0:
                        continue
                    nr, nc = (base[0] + dr, base[1] + dc)
                    if not (0 <= nr < self.H and 0 <= nc < self.W):
                        continue
                    lcand = float(self.L[nr, nc])
                    if lcand < MIN_ROAD_L or not self.mask[nr, nc] or (nr, nc) == prev or self.walked[nr, nc]:
                        continue
                    transition = lcand < thr
                    if dr != 0 and dc != 0:
                        lo = max(MIN_ROAD_L, min(thr, lcand))
                        if self.L[base[0] + dr, base[1]] < lo and self.L[base[0], base[1] + dc] < lo:
                            continue
                    sv = np.array([float(dc), float(dr)])
                    sv /= np.linalg.norm(sv)
                    align = float(np.dot(sv, d))
                    if align < -0.3:
                        continue
                    score = 2.0 * align + 0.7 * (lcand / 255.0)
                    if transition:
                        score -= 0.12
                    cands.append((score, nr, nc, sv, transition))
            if not cands:
                break
            cands.sort(key=lambda z: z[0], reverse=True)
            chosen = None
            for score, nr, nc, sv, transition in cands:
                chosen = (nr, nc, sv)
                break
            if chosen is None:
                break
            nr, nc, sv = chosen
            prev = base
            d = 0.72 * d + 0.28 * sv
            d /= np.linalg.norm(d)
            p = np.array([float(nc), float(nr)])
            self.walked[nr, nc] = True
        return pts

    def start_dir(self, r, c):
        lc = float(self.L[r, c])
        as_gray = lc < 170.0
        thr = MIN_ROAD_L if as_gray else max(MIN_ROAD_L, KEEP_RATIO * lc)
        best = None
        bestL = -1.0
        for k in range(16):
            a = 2.0 * math.pi * k / 16.0
            if as_gray:
                Ln = self.ray_len_domain(c, r, math.cos(a), math.sin(a), MAX_RAY)
            else:
                Ln = self.ray_len_img(c, r, math.cos(a), math.sin(a), thr, MAX_RAY)
            if Ln > bestL:
                bestL = Ln
                best = (math.cos(a), math.sin(a))
        return (best, bestL)

    def run(self):
        order = np.argsort(self.dt.ravel())[::-1]
        rays = []
        pos = 0
        while self.covered_n < self.total_domain * COVERED_DONE and pos < order.size:
            idx = int(order[pos])
            pos += 1
            r, c = divmod(idx, self.W)
            if not self.domain[r, c] or self.covered[r, c] or self.walked[r, c]:
                continue
            init, L0 = self.start_dir(r, c)
            if init is None or L0 < 2.0:
                if not self.covered[r, c]:
                    self.covered[r, c] = True
                    self.covered_n += 1
                continue
            dx, dy = init
            self.walked[r, c] = True
            fwd = self.trace(r, c, dx, dy)
            bwd = self.trace(r, c, -dx, -dy)
            line = list(reversed(bwd)) + (fwd[1:] if fwd else []) if bwd else fwd
            if len(line) >= 2:
                line = rdp(line, RDP_EPS)
                rays.append({'ray_id': len(rays), 'seed': (int(c), int(r)), 'length_px': round(length_px(line), 2), 'pts': line})
            if len(rays) % 25 == 0:
                print(f'  rays={len(rays)}, covered={self.covered_n}/{self.total_domain} ({self.covered_n / self.total_domain:.1%}), pos={pos}', flush=True)
        print(f'stop initial: rays={len(rays)}, covered={self.covered_n}/{self.total_domain} ({self.covered_n / self.total_domain:.1%})', flush=True)
        gap_added = 0
        for gi in range(180):
            if not self.walked.any():
                break
            dist_p, inds = ndimage.distance_transform_edt(~self.walked, return_indices=True)
            near_r = inds[0]
            near_c = inds[1]
            near_radius = self.dt[near_r, near_c]
            uncovered = self.domain & ~self.walked & (dist_p > near_radius + 1.2)
            n_unc = int(uncovered.sum())
            if n_unc <= 40:
                break
            lab, nn = ndimage.label(uncovered, structure=np.ones((3, 3), np.int8))
            sizes_g = np.bincount(lab.ravel())[1:]
            if sizes_g.size == 0:
                break
            big = np.where(sizes_g >= 12)[0]
            if big.size == 0:
                break
            k = int(big[np.argmax(sizes_g[big])])
            comp = lab == k + 1
            score_map = np.where(comp, self.dt, -1.0)
            idx = int(np.argmax(score_map))
            r, c = divmod(idx, self.W)
            if not self.domain[r, c] or self.walked[r, c]:
                self.walked[r, c] = True
                continue
            init, L0 = self.start_dir(r, c)
            self.walked[r, c] = True
            if init is None or L0 < 2.0:
                continue
            dx, dy = init
            fwd = self.trace(r, c, dx, dy)
            bwd = self.trace(r, c, -dx, -dy)
            line = list(reversed(bwd)) + (fwd[1:] if fwd else []) if bwd else fwd
            if len(line) >= 2:
                line = rdp(line, RDP_EPS)
                rays.append({'ray_id': len(rays), 'seed': (int(c), int(r)), 'length_px': round(length_px(line), 2), 'pts': line})
                gap_added += 1
            if (gi + 1) % 20 == 0:
                print(f'  gap pass {gi + 1}: rays={len(rays)} (+{gap_added}), uncovered={n_unc}px', flush=True)
        print(f"stop gaps: rays={len(rays)}, +{gap_added}, uncovered_last={(n_unc if 'n_unc' in dir() else 'n/a')}", flush=True)
        return rays

def write_geojson(rays, path):
    feats = []
    for ray in rays:
        feats.append({'type': 'Feature', 'properties': {'ray_id': int(ray['ray_id']), 'length_px': ray['length_px'], 'seed_x': ray['seed'][0], 'seed_y': -int(ray['seed'][1]), 'n_points': len(ray['pts'])}, 'geometry': {'type': 'LineString', 'coordinates': [[round(x, 3), round(y, 3)] for x, y in ray['pts']]}})
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    return feats

def convert_to_gpkg(geojson, gpkg):
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(gpkg):
        os.remove(gpkg)
    subprocess.check_call([ogr, '-f', 'GPKG', gpkg, geojson, '-nln', 'ray_centerlines'])

def draw_preview(feats, img_bgr, path):
    if img_bgr.shape[0] != H or img_bgr.shape[1] != W:
        img_bgr = cv2.resize(img_bgr, (W, H), interpolation=cv2.INTER_AREA)
    ov = np.zeros_like(img_bgr)
    for f in feats:
        coords = f['geometry']['coordinates']
        if len(coords) < 2:
            continue
        pts = np.array([[int(round(x)), int(round(-y))] for x, y in coords], np.int32)
        cv2.polylines(ov, [pts], False, (0, 255, 255), 2, cv2.LINE_AA)
    m = np.any(ov > 0, axis=2)
    out = img_bgr.copy()
    out[m] = (0.15 * img_bgr[m] + 0.85 * ov[m]).astype(np.uint8)
    cv2.imwrite(path, out)

def main():
    ensure_mask()
    img = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit('no original png')
    if img.shape[0] != H or img.shape[1] != W:
        img = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    mask = cv2.imread(MASK_TIF, cv2.IMREAD_GRAYSCALE) > 127
    domain = mask & (gray >= MIN_ROAD_L)
    print(f'domain px: {int(domain.sum())} (mask {int(mask.sum())}, bright {int((gray >= MIN_ROAD_L).sum())})', flush=True)
    walker = ImageRayWalker(gray, domain, mask)
    rays = walker.run()
    feats = write_geojson(rays, OUT_GEOJSON)
    print(f"features={len(feats)}, total_len={sum((r['length_px'] for r in rays)):.1f}px", flush=True)
    convert_to_gpkg(OUT_GEOJSON, OUT_GPKG)
    draw_preview(feats, img, OUT_PREVIEW)
    print('done:', OUT_GPKG, flush=True)
if __name__ == '__main__':
    main()
