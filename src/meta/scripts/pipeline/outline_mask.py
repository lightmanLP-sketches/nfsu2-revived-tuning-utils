import sys
import os, json, math, subprocess
import numpy as np
import cv2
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
IN_PATHS = os.path.join(PROBE_DIR, 'gray_ray_centerlines.geojson')
MASK_TIF = os.path.join(PROBE_DIR, 'centerline_mask.tif')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'road_outline.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'road_outline.gpkg')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'road_outline_preview.png')
OUT_MASK = os.path.join(PROBE_DIR, 'road_outline_mask.png')
MIN_ROAD_L = 40.0
MAX_RAY = 42.0
SAMPLE_STEP = 1.0
SIMPLIFY_EPS = 0.75

def load_mask():
    img = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    mask = cv2.imread(MASK_TIF, cv2.IMREAD_GRAYSCALE) > 127
    domain = mask & (gray >= MIN_ROAD_L)
    return (img, gray, mask, domain)

def ray_domain(domain, x, y, dx, dy, max_dist=MAX_RAY, step=0.5):
    H, W = domain.shape
    t = 0.0
    last = 0.0
    while t < max_dist:
        t += step
        r = int(round(y + dy * t))
        c = int(round(x + dx * t))
        if r < 0 or r >= H or c < 0 or (c >= W) or (not domain[r, c]):
            break
        last = t
    return last

def resample(pts, step=1.0):
    out = []
    for a, b in zip(pts, pts[1:]):
        dx = b[0] - a[0]
        dy = b[1] - a[1]
        d = math.hypot(dx, dy)
        if d < 1e-06:
            continue
        n = max(1, int(math.ceil(d / step)))
        for k in range(n):
            t = k / n
            out.append((a[0] + dx * t, a[1] + dy * t))
    if pts:
        out.append(pts[-1])
    return out

def signed_area(ring):
    s = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return 0.5 * s

def main():
    img, gray, mask, domain = load_mask()
    fc = json.load(open(IN_PATHS, encoding='utf-8'))
    print('paths:', len(fc['features']), flush=True)
    ribbon = np.zeros((H, W), np.uint8)
    for fi, f in enumerate(fc['features']):
        coords = f['geometry']['coordinates']
        if len(coords) < 2:
            continue
        pts = [(x - 0.5, -y - 0.5) for x, y in coords]
        samples = resample(pts, SAMPLE_STEP)
        if len(samples) < 2:
            continue
        lefts = []
        rights = []
        for i, (x, y) in enumerate(samples):
            if i == 0:
                tx = samples[1][0] - x
                ty = samples[1][1] - y
            elif i == len(samples) - 1:
                tx = x - samples[i - 1][0]
                ty = y - samples[i - 1][1]
            else:
                tx = samples[i + 1][0] - samples[i - 1][0]
                ty = samples[i + 1][1] - samples[i - 1][1]
            tl = math.hypot(tx, ty)
            if tl < 1e-09:
                lefts.append(None)
                rights.append(None)
                continue
            tx /= tl
            ty /= tl
            nx, ny = (-ty, tx)
            c = int(round(x))
            r = int(round(y))
            if not (0 <= r < H and 0 <= c < W and domain[r, c]):
                found = None
                for rr in range(max(0, r - 2), min(H, r + 3)):
                    for cc in range(max(0, c - 2), min(W, c + 3)):
                        if domain[rr, cc]:
                            found = (cc, rr)
                            break
                    if found:
                        break
                if found:
                    x, y = (float(found[0]), float(found[1]))
                else:
                    lefts.append(None)
                    rights.append(None)
                    continue
            lp = ray_domain(domain, x, y, nx, ny)
            lm = ray_domain(domain, x, y, -nx, -ny)
            lp2 = lp + 0.5
            lm2 = lm + 0.5
            lefts.append((x + nx * lp2, y + ny * lp2))
            rights.append((x - nx * lm2, y - ny * lm2))
        prev_l = prev_r = None
        for i, (l, r) in enumerate(zip(lefts, rights)):
            if l is None or r is None:
                prev_l = prev_r = None
                continue
            if prev_l is not None:
                poly = np.array([prev_l, l, r, prev_r], np.float32)
                cv2.fillPoly(ribbon, [np.round(poly).astype(np.int32)], 255)
            prev_l, prev_r = (l, r)
        for i in (0, -1):
            if lefts[i] is not None and rights[i] is not None:
                mx = (lefts[i][0] + rights[i][0]) * 0.5
                my = (lefts[i][1] + rights[i][1]) * 0.5
                rad = max(1, int(round(0.25 * math.hypot(lefts[i][0] - rights[i][0], lefts[i][1] - rights[i][1]))))
                cv2.circle(ribbon, (int(round(mx)), int(round(my))), rad, 255, -1)
        if (fi + 1) % 200 == 0:
            print('  outlined paths:', fi + 1, flush=True)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    clean = cv2.morphologyEx(ribbon, cv2.MORPH_CLOSE, kernel)
    clean = (clean > 0) & domain
    clean_u8 = clean.astype(np.uint8) * 255
    nlab, lab, stats, _ = cv2.connectedComponentsWithStats((clean_u8 > 0).astype(np.uint8), 8)
    for k in range(1, nlab):
        if stats[k, cv2.CC_STAT_AREA] < 20:
            clean_u8[lab == k] = 0
    clean = clean_u8 > 0
    inter = (clean & domain).sum()
    union = (clean | domain).sum()
    print(f'outline mask px={int(clean.sum())}, domain px={int(domain.sum())}, IoU={inter / union:.4f}', flush=True)
    cv2.imwrite(OUT_MASK, clean_u8)
    contours, hierarchy = cv2.findContours(clean_u8, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    print('raw contours:', len(contours), flush=True)
    feats = []
    if hierarchy is not None:
        hierarchy = hierarchy[0]
        for i, cnt in enumerate(contours):
            if hierarchy[i][3] != -1:
                continue
            outer = cv2.approxPolyDP(cnt, SIMPLIFY_EPS, True).reshape(-1, 2)
            if len(outer) < 3:
                continue
            outer_map = [[round(float(c) + 0.5, 3), round(-(float(r) + 0.5), 3)] for c, r in outer]
            if signed_area(outer_map) < 0:
                outer_map.reverse()
            outer_map.append(outer_map[0][:])
            rings = [outer_map]
            child = hierarchy[i][2]
            while child != -1:
                hcnt = contours[child]
                hr = cv2.approxPolyDP(hcnt, SIMPLIFY_EPS, True).reshape(-1, 2)
                if len(hr) >= 3:
                    hole_map = [[round(float(c) + 0.5, 3), round(-(float(r) + 0.5), 3)] for c, r in hr]
                    if signed_area(hole_map) > 0:
                        hole_map.reverse()
                    hole_map.append(hole_map[0][:])
                    rings.append(hole_map)
                child = hierarchy[child][0]
            area = abs(signed_area(outer_map))
            feats.append({'type': 'Feature', 'properties': {'outline_id': len(feats), 'area_px': round(area, 1), 'holes': len(rings) - 1}, 'geometry': {'type': 'Polygon', 'coordinates': rings}})
    print('polygon features:', len(feats), 'holes total:', sum((f['properties']['holes'] for f in feats)), flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'road_outline'])
    ov = np.zeros_like(img)
    fill = np.zeros_like(img)
    for f in feats:
        rings = f['geometry']['coordinates']
        pts = [np.array([[int(round(x - 0.5)), int(round(-y - 0.5))] for x, y in ring], np.int32) for ring in rings]
        cv2.fillPoly(fill, pts, (0, 200, 200))
        cv2.polylines(ov, pts, True, (0, 255, 255), 2, cv2.LINE_AA)
    mfill = np.any(fill > 0, axis=2)
    out = img.copy()
    out[mfill] = (0.82 * img[mfill] + 0.18 * fill[mfill]).astype(np.uint8)
    mline = np.any(ov > 0, axis=2)
    out[mline] = ov[mline]
    cv2.imwrite(OUT_PREVIEW, out)
    print('done:', OUT_GPKG, OUT_PREVIEW, flush=True)
if __name__ == '__main__':
    main()
import os, json, math, subprocess, time
import numpy as np
import cv2
from skimage.segmentation import watershed
from skimage.filters import sobel, gaussian
from skimage.color import rgb2lab
from skimage.morphology import skeletonize
from skimage.measure import find_contours
import shapely
from shapely.geometry import Polygon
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
TRUSTED_MASK_PNG = os.path.join(PROBE_DIR, 'road_outline_mask.png')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'outline_color_edge.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'outline_color_edge.gpkg')
OUT_MASK = os.path.join(PROBE_DIR, 'outline_color_edge_mask.png')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'outline_color_edge_preview.png')
SNAP_RADIUS = 2
COLOR_SIGMA = 0.7
SIMPLIFY_EPS = 0.6

def signed_area(ring):
    s = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return 0.5 * s

def mask_to_polygons(mask_bool):
    cnts = find_contours(mask_bool.astype(np.float32), 0.5, fully_connected='low', positive_orientation='low')
    rings = []
    polys = []
    for c in cnts:
        if len(c) < 4:
            continue
        ring = [(float(col) + 0.5, -(float(row) + 0.5)) for row, col in c]
        if math.hypot(ring[0][0] - ring[-1][0], ring[0][1] - ring[-1][1]) > 1e-06:
            ring.append(ring[0])
        if len(ring) < 4:
            continue
        p = Polygon(ring)
        if not p.is_valid:
            p = shapely.make_valid(p)
            if p.geom_type == 'MultiPolygon':
                for g in p.geoms:
                    if g.geom_type == 'Polygon' and g.area > 0.5:
                        polys.append(g)
                continue
            if p.geom_type != 'Polygon':
                continue
        if p.area < 0.5:
            continue
        rings.append((ring, p))
    if not rings:
        return []
    depths = []
    for i, (ri, pi) in enumerate(rings):
        pt = pi.representative_point()
        depth = sum((1 for j, (rj, pj) in enumerate(rings) if i != j and pj.area > pi.area and pj.contains(pt)))
        depths.append(depth)
    hole_assignment = {}
    for j, (rj, pj) in enumerate(rings):
        if depths[j] % 2 == 1:
            pt = pj.representative_point()
            best = None
            for i, (ri, pi) in enumerate(rings):
                if depths[i] % 2 == 0 and depths[i] == depths[j] - 1 and pi.contains(pt):
                    if best is None or pi.area < rings[best][1].area:
                        best = i
            if best is not None:
                hole_assignment.setdefault(best, []).append(rj)
    result = []
    for i, (ring, p) in enumerate(rings):
        if depths[i] % 2 != 0:
            continue
        poly = Polygon(ring, hole_assignment.get(i, []))
        if not poly.is_valid:
            poly = shapely.make_valid(poly)
        if poly.geom_type == 'MultiPolygon':
            parts = list(poly.geoms)
        elif poly.geom_type == 'Polygon':
            parts = [poly]
        else:
            parts = []
        for g in parts:
            if g.geom_type != 'Polygon' or g.area < 0.5:
                continue
            try:
                g = g.simplify(SIMPLIFY_EPS, preserve_topology=True)
            except Exception:
                pass
            if g.geom_type == 'MultiPolygon':
                sub = list(g.geoms)
            else:
                sub = [g]
            for g2 in sub:
                if g2.geom_type == 'Polygon' and g2.area >= 1.0:
                    result.append(g2)
    return result

def poly_coords(poly):

    def ring_coords(ring):
        cs = list(ring.coords)
        if cs[0] != cs[-1]:
            cs.append(cs[0])
        return [[round(x, 3), round(y, 3)] for x, y in cs]
    out = [ring_coords(poly.exterior)]
    for h in poly.interiors:
        out.append(ring_coords(h))
    return out

def main():
    t0 = time.time()
    bgr = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    T = cv2.imread(TRUSTED_MASK_PNG, cv2.IMREAD_GRAYSCALE) > 127
    T_u8 = T.astype(np.uint8) * 255
    print(f'trusted T px={int(T.sum())}', flush=True)
    lab = rgb2lab(rgb)
    elev = np.zeros((H, W), np.float32)
    weights = (1.0, 1.3, 1.3)
    for i, w in enumerate(weights):
        ch = gaussian(lab[..., i], sigma=COLOR_SIGMA, preserve_range=True).astype(np.float32)
        g = sobel(ch)
        elev += (w * g) ** 2
    elev = np.sqrt(elev).astype(np.float32)
    print(f'color elev min={elev.min():.2f} max={elev.max():.2f} median={np.median(elev):.2f}', flush=True)
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * SNAP_RADIUS + 1, 2 * SNAP_RADIUS + 1))
    eroded = cv2.erode(T_u8, se) > 0
    dilated = cv2.dilate(T_u8, se) > 0
    sure_in = eroded.copy()
    sure_out = ~dilated
    skel_in = skeletonize(T)
    skel_out = skeletonize(~T)
    sure_in |= skel_in
    sure_out |= skel_out
    ncomp, labT, stats, _ = cv2.connectedComponentsWithStats(T.astype(np.uint8), 8)
    for k in range(1, ncomp):
        comp = labT == k
        if not (eroded & comp).any():
            sure_in |= comp
    nout, labO, statsO, _ = cv2.connectedComponentsWithStats((~T).astype(np.uint8), 8)
    for k in range(1, nout):
        comp = labO == k
        touches_border = statsO[k, cv2.CC_STAT_LEFT] == 0 or statsO[k, cv2.CC_STAT_TOP] == 0 or statsO[k, cv2.CC_STAT_LEFT] + statsO[k, cv2.CC_STAT_WIDTH] == W or (statsO[k, cv2.CC_STAT_TOP] + statsO[k, cv2.CC_STAT_HEIGHT] == H)
        if not touches_border and (not (~dilated & comp).any()):
            sure_out |= comp
    markers = np.zeros((H, W), np.int32)
    markers[sure_in] = 1
    markers[sure_out] = 2
    print(f'markers inside={int(sure_in.sum())} outside={int(sure_out.sum())} free_band={int((~sure_in & ~sure_out).sum())}', flush=True)
    labels = watershed(elev, markers, mask=None, connectivity=1, compactness=0.0, watershed_line=False)
    T_new = labels == 1
    print(f'watershed done; labels unlabeled={int((labels == 0).sum())}; T_new px={int(T_new.sum())}', flush=True)
    changed = int((T_new ^ T).sum())
    print(f'changed vs trusted T: {changed} px ({changed / T.sum() * 100:.2f}% of T)', flush=True)
    polys = mask_to_polygons(T_new)
    polys = [p for p in polys if p.area >= 20]
    feats = []
    for i, p in enumerate(polys):
        feats.append({'type': 'Feature', 'properties': {'outline_id': i, 'area_px': round(float(p.area), 1), 'holes': len(p.interiors)}, 'geometry': {'type': 'Polygon', 'coordinates': poly_coords(p)}})
    print(f'polygons={len(polys)} holes_total={sum((len(p.interiors) for p in polys))}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    cv2.imwrite(OUT_MASK, T_new.astype(np.uint8) * 255)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'outline_color_edge'])
    base = np.clip(bgr.astype(np.float32) * 0.42, 0, 255).astype(np.uint8)
    u8 = T_new.astype(np.uint8) * 255
    cnts, _ = cv2.findContours(u8, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(base, cnts, -1, (0, 255, 255), 1, cv2.LINE_AA)
    cv2.imwrite(OUT_PREVIEW, base)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_PREVIEW}', flush=True)
if __name__ == '__main__':
    main()
import os, json, math, subprocess, time
import numpy as np
import cv2
from scipy.spatial import cKDTree
from skimage.measure import find_contours
import shapely
from shapely.geometry import Polygon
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
BASE_MASK = os.path.join(PROBE_DIR, 'outline_color_edge_mask.png')
IN_PATHS = os.path.join(PROBE_DIR, 'gray_ray_centerlines.geojson')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'outline_canny.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'outline_canny.gpkg')
OUT_MASK = os.path.join(PROBE_DIR, 'outline_canny_mask.png')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'outline_canny_preview.png')
MAX_GAP = 18.0
MIN_GAP = 3.0
MIN_ALIGN = 0.88
MIN_MISS_RATIO = 0.75
MIN_LOCAL_CONTRAST = 12.0
SIDE_OFFSET = 3.5
MAX_BRIDGE_HALF = 6.0
MIN_HOLE_AREA = 6
MIN_POLY_AREA = 20
SIMPLIFY_EPS = 0.6

def mask_to_polygons(mask_bool):
    cnts = find_contours(mask_bool.astype(np.float32), 0.5, fully_connected='low', positive_orientation='low')
    rings = []
    for c in cnts:
        if len(c) < 4:
            continue
        ring = [(float(col) + 0.5, -(float(row) + 0.5)) for row, col in c]
        if math.hypot(ring[0][0] - ring[-1][0], ring[0][1] - ring[-1][1]) > 1e-06:
            ring.append(ring[0])
        if len(ring) < 4:
            continue
        p = Polygon(ring)
        if not p.is_valid:
            p = shapely.make_valid(p)
            if p.geom_type == 'MultiPolygon':
                for g in p.geoms:
                    if g.geom_type == 'Polygon' and g.area >= MIN_HOLE_AREA:
                        rings.append((None, g, True))
                continue
            if p.geom_type != 'Polygon':
                continue
        if p.area < MIN_HOLE_AREA:
            continue
        rings.append((ring, p, False))
    real = [(ri, pi) for ri, pi, pre in rings if not pre]
    depths = []
    for i, (ri, pi) in enumerate(real):
        pt = pi.representative_point()
        depths.append(sum((1 for j, (rj, pj) in enumerate(real) if i != j and pj.area > pi.area and pj.contains(pt))))
    holes = {}
    for j, (rj, pj) in enumerate(real):
        if depths[j] % 2 == 1:
            pt = pj.representative_point()
            best = None
            for i, (ri, pi) in enumerate(real):
                if depths[i] % 2 == 0 and depths[i] == depths[j] - 1 and pi.contains(pt):
                    if best is None or pi.area < real[best][1].area:
                        best = i
            if best is not None:
                holes.setdefault(best, []).append(rj)
    res = [pi for ri, pi, pre in rings if pre]
    for i, (ring, p) in enumerate(real):
        if depths[i] % 2 != 0:
            continue
        hs = [hr for hr in holes.get(i, []) if Polygon(hr).is_valid and Polygon(hr).area >= MIN_HOLE_AREA]
        poly = Polygon(ring, hs)
        if not poly.is_valid:
            poly = shapely.make_valid(poly)
        parts = list(poly.geoms) if poly.geom_type == 'MultiPolygon' else [poly] if poly.geom_type == 'Polygon' else []
        for g in parts:
            if g.geom_type != 'Polygon' or g.area < MIN_POLY_AREA:
                continue
            try:
                g = g.simplify(SIMPLIFY_EPS, preserve_topology=True)
            except Exception:
                pass
            sub = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
            for g2 in sub:
                if g2.geom_type == 'Polygon' and g2.area >= MIN_POLY_AREA:
                    res.append(g2)
    return res

def poly_coords(poly):

    def ring_coords(ring):
        cs = list(ring.coords)
        if cs[0] != cs[-1]:
            cs.append(cs[0])
        return [[round(x, 3), round(y, 3)] for x, y in cs]
    out = [ring_coords(poly.exterior)]
    for h in poly.interiors:
        out.append(ring_coords(h))
    return out

def nearest_true(mask, x, y, radius=2):
    c0 = int(round(x))
    r0 = int(round(y))
    if 0 <= r0 < H and 0 <= c0 < W and mask[r0, c0]:
        return (c0, r0)
    best = None
    for rr in range(max(0, r0 - radius), min(H, r0 + radius + 1)):
        for cc in range(max(0, c0 - radius), min(W, c0 + radius + 1)):
            if mask[rr, cc]:
                d = (cc - x) ** 2 + (rr - y) ** 2
                if best is None or d < best[0]:
                    best = (d, cc, rr)
    return None if best is None else (best[1], best[2])

def ray_mask(mask, x, y, dx, dy, max_dist=12.0, step=0.25):
    t = 0.0
    last = 0.0
    while t < max_dist:
        t += step
        c = int(round(x + dx * t))
        r = int(round(y + dy * t))
        if r < 0 or r >= H or c < 0 or (c >= W) or (not mask[r, c]):
            break
        last = t
    return last

def ray_edge(edges, x, y, dx, dy, max_dist=7.0, step=0.25):
    t = 0.0
    while t < max_dist:
        t += step
        c = int(round(x + dx * t))
        r = int(round(y + dy * t))
        if r < 0 or r >= H or c < 0 or (c >= W):
            break
        if edges[r, c]:
            return t
    return None

def build_canny_ribbon(edges, base_mask, x1, y1, x2, y2):
    dx = x2 - x1
    dy = y2 - y1
    d = math.hypot(dx, dy)
    if d < 1e-06:
        return None
    ux = dx / d
    uy = dy / d
    nx, ny = (-uy, ux)
    hw1 = 0.5 * (ray_mask(base_mask, x1, y1, nx, ny) + ray_mask(base_mask, x1, y1, -nx, -ny))
    hw2 = 0.5 * (ray_mask(base_mask, x2, y2, nx, ny) + ray_mask(base_mask, x2, y2, -nx, -ny))
    hw_fallback = max(1.0, min(MAX_BRIDGE_HALF, 0.5 * (hw1 + hw2)))
    steps = max(2, int(math.ceil(d * 2)) + 1)
    left = []
    right = []
    for t in np.linspace(0, d, steps):
        x = x1 + ux * t
        y = y1 + uy * t
        dl = ray_edge(edges, x, y, nx, ny, max_dist=MAX_BRIDGE_HALF + 1)
        dr = ray_edge(edges, x, y, -nx, -ny, max_dist=MAX_BRIDGE_HALF + 1)
        if dl is not None and dr is not None and (dl + dr <= MAX_BRIDGE_HALF * 2):
            if dl < 0.5:
                dl = hw_fallback
            if dr < 0.5:
                dr = hw_fallback
        else:
            dl = dr = hw_fallback
        left.append((x + nx * dl, y + ny * dl))
        right.append((x - nx * dr, y - ny * dr))
    return np.array(left + right[::-1], np.float32)

def main():
    t0 = time.time()
    bgr = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    base = cv2.imread(BASE_MASK, cv2.IMREAD_GRAYSCALE) > 127
    H, W = base.shape
    fc = json.load(open(IN_PATHS, encoding='utf-8'))
    edges = cv2.Canny(np.clip(gray, 0, 255).astype(np.uint8), 20, 50, L2gradient=True) > 0
    print(f'base px={int(base.sum())} canny edge px={int(edges.sum())}', flush=True)
    u8 = base.astype(np.uint8) * 255
    mb = cv2.morphologyEx(u8, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
    by, bx = np.where(mb)
    btree = cKDTree(np.column_stack([bx, by]).astype(np.float32))
    ends = []
    for fi, f in enumerate(fc['features']):
        cs = f['geometry']['coordinates']
        if len(cs) < 3:
            continue
        pts = [(x - 0.5, -y - 0.5) for x, y in cs]
        for which, ip in ((0, 0), (1, -1)):
            if which == 0:
                p = pts[0]
                q = pts[min(4, len(pts) - 1)]
            else:
                p = pts[-1]
                q = pts[max(0, len(pts) - 5)]
            ox = p[0] - q[0]
            oy = p[1] - q[1]
            L = math.hypot(ox, oy)
            if L < 1e-06:
                continue
            ox /= L
            oy /= L
            d, idx = btree.query([p[0], p[1]], k=1)
            if d > 2.0:
                continue
            bp = (float(bx[idx]), float(by[idx]))
            ends.append((bp[0], bp[1], ox, oy, fi, which))
    print('boundary path endpoints:', len(ends), flush=True)
    if len(ends) >= 2:
        pts = np.array([(e[0], e[1]) for e in ends], np.float32)
        tree = cKDTree(pts)
        pairs = tree.query_pairs(MAX_GAP)
        cands = []
        for i, j in pairs:
            x1, y1, ox1, oy1, fi, a = ends[i]
            x2, y2, ox2, oy2, fj, b = ends[j]
            if fi == fj:
                continue
            dx = x2 - x1
            dy = y2 - y1
            d = math.hypot(dx, dy)
            if d < MIN_GAP or d > MAX_GAP:
                continue
            ux = dx / d
            uy = dy / d
            align = (ox1 * ux + oy1 * uy + -ox2 * ux + -oy2 * uy) * 0.5
            if align < MIN_ALIGN:
                continue
            steps = max(5, int(d * 2) + 1)
            ts = np.linspace(0, 1, steps)
            xs = x1 + dx * ts
            ys = y1 + dy * ts
            xi = np.clip(np.round(xs).astype(int), 0, W - 1)
            yi = np.clip(np.round(ys).astype(int), 0, H - 1)
            inner = np.arange(2, steps - 2) if steps > 5 else np.arange(1, steps - 1)
            if len(inner) == 0:
                continue
            miss = float((~base[yi[inner], xi[inner]]).mean())
            if miss < MIN_MISS_RATIO:
                continue
            nx, ny = (-uy, ux)

            def samp(x, y):
                c = int(round(x))
                r = int(round(y))
                return gray[r, c] if 0 <= r < H and 0 <= c < W else np.nan
            center = [samp(x, y) for x, y in zip(xs, ys)]
            s1 = [samp(x + nx * SIDE_OFFSET, y + ny * SIDE_OFFSET) for x, y in zip(xs, ys)]
            s2 = [samp(x - nx * SIDE_OFFSET, y - ny * SIDE_OFFSET) for x, y in zip(xs, ys)]
            cmed = np.nanmedian(center)
            a1 = np.nanmedian(s1)
            a2 = np.nanmedian(s2)
            contrast = max(cmed - max(a1, a2), min(a1, a2) - cmed)
            if contrast < MIN_LOCAL_CONTRAST:
                continue
            cands.append((d, x1, y1, x2, y2, align, miss, contrast, fi, fj))
        print('gap candidates:', len(cands), flush=True)
        cands.sort(key=lambda c: -c[0])
        used = []
        kept = []
        for c in cands:
            d, x1, y1, x2, y2, align, miss, contrast, fi, fj = c
            mx = 0.5 * (x1 + x2)
            my = 0.5 * (y1 + y2)
            dup = False
            for ux1, uy1, ux2, uy2 in used:
                if math.hypot(mx - 0.5 * (ux1 + ux2), my - 0.5 * (uy1 + uy2)) < 4.0 and abs(math.hypot(x2 - x1, y2 - y1) - math.hypot(ux2 - ux1, uy2 - uy1)) < 4.0:
                    dup = True
                    break
            if dup:
                continue
            used.append((x1, y1, x2, y2))
            kept.append(c)
        print('unique bridges:', len(kept), flush=True)
        for c in kept:
            d, x1, y1, x2, y2, align, miss, contrast, fi, fj = c
            print(f'  bridge {x1:.0f},{y1:.0f} -> {x2:.0f},{y2:.0f} d={d:.1f} align={align:.2f} miss={miss:.2f} contrast={contrast:.0f}', flush=True)
        new_mask = base.copy()
        for c in kept:
            d, x1, y1, x2, y2, *_ = c
            poly = build_canny_ribbon(edges, base, x1, y1, x2, y2)
            if poly is not None:
                cv2.fillPoly(new_mask.view(np.uint8), [np.round(poly).astype(np.int32)], 1)
        n, lab, st, _ = cv2.connectedComponentsWithStats(new_mask.astype(np.uint8), 8)
        for k in range(1, n):
            if st[k, cv2.CC_STAT_AREA] < 20:
                new_mask[lab == k] = False
    else:
        new_mask = base.copy()
    print(f'new mask px={int(new_mask.sum())} added={int((new_mask & ~base).sum())}', flush=True)
    polys = mask_to_polygons(new_mask)
    feats = []
    for i, p in enumerate(polys):
        feats.append({'type': 'Feature', 'properties': {'outline_id': i, 'area_px': round(float(p.area), 1), 'holes': len(p.interiors)}, 'geometry': {'type': 'Polygon', 'coordinates': poly_coords(p)}})
    print(f'polygons={len(polys)} holes_total={sum((len(p.interiors) for p in polys))}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    cv2.imwrite(OUT_MASK, new_mask.astype(np.uint8) * 255)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'outline_canny'])
    prev = np.clip(bgr.astype(np.float32) * 0.42, 0, 255).astype(np.uint8)
    cnts, _ = cv2.findContours(new_mask.astype(np.uint8) * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(prev, cnts, -1, (0, 255, 255), 1, cv2.LINE_AA)
    cv2.imwrite(OUT_PREVIEW, prev)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_PREVIEW}', flush=True)
if __name__ == '__main__':
    main()
import os, json, math, subprocess, time
import numpy as np
import cv2
from scipy.spatial import cKDTree
from scipy import ndimage
from skimage.segmentation import watershed
from skimage.morphology import skeletonize
from skimage.measure import find_contours
import shapely
from shapely.geometry import Polygon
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
BASE_MASK = os.path.join(PROBE_DIR, 'outline_canny_mask.png')
IN_PATHS = os.path.join(PROBE_DIR, 'gray_ray_centerlines.geojson')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'outline_canny_snap.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'outline_canny_snap.gpkg')
OUT_MASK = os.path.join(PROBE_DIR, 'outline_canny_snap_mask.png')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'outline_canny_snap_preview.png')
SNAP_RADIUS = 8
TINY_HOLE_AREA = 80
MAX_GAP = 18.0
MIN_GAP = 3.0
MIN_ALIGN = 0.88
MIN_MISS_RATIO = 0.75
MIN_LOCAL_CONTRAST = 12.0
SIDE_OFFSET = 3.5
MAX_BRIDGE_HALF = 6.0
MIN_HOLE_AREA = 6
MIN_POLY_AREA = 20
SIMPLIFY_EPS = 0.6

def mask_to_polygons(mask_bool):
    cnts = find_contours(mask_bool.astype(np.float32), 0.5, fully_connected='low', positive_orientation='low')
    rings = []
    for c in cnts:
        if len(c) < 4:
            continue
        ring = [(float(col) + 0.5, -(float(row) + 0.5)) for row, col in c]
        if math.hypot(ring[0][0] - ring[-1][0], ring[0][1] - ring[-1][1]) > 1e-06:
            ring.append(ring[0])
        if len(ring) < 4:
            continue
        p = Polygon(ring)
        if not p.is_valid:
            p = shapely.make_valid(p)
            if p.geom_type == 'MultiPolygon':
                for g in p.geoms:
                    if g.geom_type == 'Polygon' and g.area >= MIN_HOLE_AREA:
                        rings.append((None, g, True))
                continue
            if p.geom_type != 'Polygon':
                continue
        if p.area < MIN_HOLE_AREA:
            continue
        rings.append((ring, p, False))
    real = [(ri, pi) for ri, pi, pre in rings if not pre]
    depths = []
    for i, (ri, pi) in enumerate(real):
        pt = pi.representative_point()
        depths.append(sum((1 for j, (rj, pj) in enumerate(real) if i != j and pj.area > pi.area and pj.contains(pt))))
    holes = {}
    for j, (rj, pj) in enumerate(real):
        if depths[j] % 2 == 1:
            pt = pj.representative_point()
            best = None
            for i, (ri, pi) in enumerate(real):
                if depths[i] % 2 == 0 and depths[i] == depths[j] - 1 and pi.contains(pt):
                    if best is None or pi.area < real[best][1].area:
                        best = i
            if best is not None:
                holes.setdefault(best, []).append(rj)
    res = [pi for ri, pi, pre in rings if pre]
    for i, (ring, p) in enumerate(real):
        if depths[i] % 2 != 0:
            continue
        hs = [hr for hr in holes.get(i, []) if Polygon(hr).is_valid and Polygon(hr).area >= MIN_HOLE_AREA]
        poly = Polygon(ring, hs)
        if not poly.is_valid:
            poly = shapely.make_valid(poly)
        parts = list(poly.geoms) if poly.geom_type == 'MultiPolygon' else [poly] if poly.geom_type == 'Polygon' else []
        for g in parts:
            if g.geom_type != 'Polygon' or g.area < MIN_POLY_AREA:
                continue
            try:
                g = g.simplify(SIMPLIFY_EPS, preserve_topology=True)
            except Exception:
                pass
            sub = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
            for g2 in sub:
                if g2.geom_type == 'Polygon' and g2.area >= MIN_POLY_AREA:
                    res.append(g2)
    return res

def poly_coords(poly):

    def ring_coords(ring):
        cs = list(ring.coords)
        if cs[0] != cs[-1]:
            cs.append(cs[0])
        return [[round(x, 3), round(y, 3)] for x, y in cs]
    out = [ring_coords(poly.exterior)]
    for h in poly.interiors:
        out.append(ring_coords(h))
    return out

def nearest_true(mask, x, y, radius=2):
    c0 = int(round(x))
    r0 = int(round(y))
    if 0 <= r0 < H and 0 <= c0 < W and mask[r0, c0]:
        return (c0, r0)
    best = None
    for rr in range(max(0, r0 - radius), min(H, r0 + radius + 1)):
        for cc in range(max(0, c0 - radius), min(W, c0 + radius + 1)):
            if mask[rr, cc]:
                d = (cc - x) ** 2 + (rr - y) ** 2
                if best is None or d < best[0]:
                    best = (d, cc, rr)
    return None if best is None else (best[1], best[2])

def ray_mask(mask, x, y, dx, dy, max_dist=12.0, step=0.25):
    t = 0.0
    last = 0.0
    while t < max_dist:
        t += step
        c = int(round(x + dx * t))
        r = int(round(y + dy * t))
        if r < 0 or r >= H or c < 0 or (c >= W) or (not mask[r, c]):
            break
        last = t
    return last

def ray_edge(edges, x, y, dx, dy, max_dist=7.0, step=0.25):
    t = 0.0
    while t < max_dist:
        t += step
        c = int(round(x + dx * t))
        r = int(round(y + dy * t))
        if r < 0 or r >= H or c < 0 or (c >= W):
            break
        if edges[r, c]:
            return t
    return None

def build_canny_ribbon(edges, base_mask, x1, y1, x2, y2):
    dx = x2 - x1
    dy = y2 - y1
    d = math.hypot(dx, dy)
    if d < 1e-06:
        return None
    ux = dx / d
    uy = dy / d
    nx, ny = (-uy, ux)
    hw1 = 0.5 * (ray_mask(base_mask, x1, y1, nx, ny) + ray_mask(base_mask, x1, y1, -nx, -ny))
    hw2 = 0.5 * (ray_mask(base_mask, x2, y2, nx, ny) + ray_mask(base_mask, x2, y2, -nx, -ny))
    hw_fallback = max(1.0, min(MAX_BRIDGE_HALF, 0.5 * (hw1 + hw2)))
    steps = max(2, int(math.ceil(d * 2)) + 1)
    left = []
    right = []
    for t in np.linspace(0, d, steps):
        x = x1 + ux * t
        y = y1 + uy * t
        dl = ray_edge(edges, x, y, nx, ny, max_dist=MAX_BRIDGE_HALF + 1)
        dr = ray_edge(edges, x, y, -nx, -ny, max_dist=MAX_BRIDGE_HALF + 1)
        if dl is not None and dr is not None and (dl + dr <= MAX_BRIDGE_HALF * 2):
            if dl < 0.5:
                dl = hw_fallback
            if dr < 0.5:
                dr = hw_fallback
        else:
            dl = dr = hw_fallback
        left.append((x + nx * dl, y + ny * dl))
        right.append((x - nx * dr, y - ny * dr))
    return np.array(left + right[::-1], np.float32)

def fill_tiny_holes(mask, max_area):
    inv = ~mask
    nh, lab, stats, _ = cv2.connectedComponentsWithStats(inv.astype(np.uint8), 8)
    filled = 0
    for k in range(1, nh):
        x, y, w, h, area = stats[k]
        if area >= max_area:
            continue
        if x == 0 or y == 0 or x + w == W or (y + h == H):
            continue
        mask[lab == k] = True
        filled += 1
    return (mask, filled)

def canny_snap(base, edges, radius):
    D = ndimage.distance_transform_edt(~edges).astype(np.float32)
    elev = -D
    u8 = base.astype(np.uint8) * 255
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1, 2 * radius + 1))
    eroded = cv2.erode(u8, se) > 0
    dilated = cv2.dilate(u8, se) > 0
    sure_in = eroded | skeletonize(base)
    sure_out = ~dilated | skeletonize(~base)
    markers = np.zeros(base.shape, np.int32)
    markers[sure_in] = 1
    markers[sure_out] = 2
    labels = watershed(elev, markers, mask=None, connectivity=1, compactness=0.0, watershed_line=False)
    out = labels == 1
    unlab = labels == 0
    if unlab.any():
        out[unlab] = base[unlab]
    return out

def main():
    t0 = time.time()
    bgr = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    base0 = cv2.imread(BASE_MASK, cv2.IMREAD_GRAYSCALE) > 127
    H, W = base0.shape
    fc = json.load(open(IN_PATHS, encoding='utf-8'))
    edges = cv2.Canny(np.clip(gray, 0, 255).astype(np.uint8), 20, 50, L2gradient=True) > 0
    print(f'trusted px={int(base0.sum())} canny edge px={int(edges.sum())}', flush=True)
    base = canny_snap(base0, edges, SNAP_RADIUS)
    print(f'after canny snap: px={int(base.sum())} changed={int((base ^ base0).sum())}', flush=True)
    base, filled0 = fill_tiny_holes(base.copy(), TINY_HOLE_AREA)
    print(f'filled tiny holes before bridges: {filled0} (area<{TINY_HOLE_AREA})', flush=True)
    u8 = base.astype(np.uint8) * 255
    mb = cv2.morphologyEx(u8, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
    by, bx = np.where(mb)
    btree = cKDTree(np.column_stack([bx, by]).astype(np.float32))
    ends = []
    for fi, f in enumerate(fc['features']):
        cs = f['geometry']['coordinates']
        if len(cs) < 3:
            continue
        pts = [(x - 0.5, -y - 0.5) for x, y in cs]
        for which, ip in ((0, 0), (1, -1)):
            if which == 0:
                p = pts[0]
                q = pts[min(4, len(pts) - 1)]
            else:
                p = pts[-1]
                q = pts[max(0, len(pts) - 5)]
            ox = p[0] - q[0]
            oy = p[1] - q[1]
            L = math.hypot(ox, oy)
            if L < 1e-06:
                continue
            ox /= L
            oy /= L
            d, idx = btree.query([p[0], p[1]], k=1)
            if d > 2.0:
                continue
            bp = (float(bx[idx]), float(by[idx]))
            ends.append((bp[0], bp[1], ox, oy, fi, which))
    print('boundary path endpoints:', len(ends), flush=True)
    if len(ends) >= 2:
        pts = np.array([(e[0], e[1]) for e in ends], np.float32)
        tree = cKDTree(pts)
        pairs = tree.query_pairs(MAX_GAP)
        cands = []
        for i, j in pairs:
            x1, y1, ox1, oy1, fi, a = ends[i]
            x2, y2, ox2, oy2, fj, b = ends[j]
            if fi == fj:
                continue
            dx = x2 - x1
            dy = y2 - y1
            d = math.hypot(dx, dy)
            if d < MIN_GAP or d > MAX_GAP:
                continue
            ux = dx / d
            uy = dy / d
            align = (ox1 * ux + oy1 * uy + -ox2 * ux + -oy2 * uy) * 0.5
            if align < MIN_ALIGN:
                continue
            steps = max(5, int(d * 2) + 1)
            ts = np.linspace(0, 1, steps)
            xs = x1 + dx * ts
            ys = y1 + dy * ts
            xi = np.clip(np.round(xs).astype(int), 0, W - 1)
            yi = np.clip(np.round(ys).astype(int), 0, H - 1)
            inner = np.arange(2, steps - 2) if steps > 5 else np.arange(1, steps - 1)
            if len(inner) == 0:
                continue
            miss = float((~base[yi[inner], xi[inner]]).mean())
            if miss < MIN_MISS_RATIO:
                continue
            nx, ny = (-uy, ux)

            def samp(x, y):
                c = int(round(x))
                r = int(round(y))
                return gray[r, c] if 0 <= r < H and 0 <= c < W else np.nan
            center = [samp(x, y) for x, y in zip(xs, ys)]
            s1 = [samp(x + nx * SIDE_OFFSET, y + ny * SIDE_OFFSET) for x, y in zip(xs, ys)]
            s2 = [samp(x - nx * SIDE_OFFSET, y - ny * SIDE_OFFSET) for x, y in zip(xs, ys)]
            cmed = np.nanmedian(center)
            a1 = np.nanmedian(s1)
            a2 = np.nanmedian(s2)
            contrast = max(cmed - max(a1, a2), min(a1, a2) - cmed)
            if contrast < MIN_LOCAL_CONTRAST:
                continue
            cands.append((d, x1, y1, x2, y2, align, miss, contrast, fi, fj))
        print('gap candidates:', len(cands), flush=True)
        cands.sort(key=lambda c: -c[0])
        used = []
        kept = []
        for c in cands:
            d, x1, y1, x2, y2, align, miss, contrast, fi, fj = c
            mx = 0.5 * (x1 + x2)
            my = 0.5 * (y1 + y2)
            dup = False
            for ux1, uy1, ux2, uy2 in used:
                if math.hypot(mx - 0.5 * (ux1 + ux2), my - 0.5 * (uy1 + uy2)) < 4.0 and abs(math.hypot(x2 - x1, y2 - y1) - math.hypot(ux2 - ux1, uy2 - uy1)) < 4.0:
                    dup = True
                    break
            if dup:
                continue
            used.append((x1, y1, x2, y2))
            kept.append(c)
        print('unique bridges:', len(kept), flush=True)
        for c in kept:
            d, x1, y1, x2, y2, align, miss, contrast, fi, fj = c
            print(f'  bridge {x1:.0f},{y1:.0f} -> {x2:.0f},{y2:.0f} d={d:.1f} align={align:.2f} miss={miss:.2f} contrast={contrast:.0f}', flush=True)
        new_mask = base.copy()
        for c in kept:
            d, x1, y1, x2, y2, *_ = c
            poly = build_canny_ribbon(edges, base, x1, y1, x2, y2)
            if poly is not None:
                cv2.fillPoly(new_mask.view(np.uint8), [np.round(poly).astype(np.int32)], 1)
        n, lab, st, _ = cv2.connectedComponentsWithStats(new_mask.astype(np.uint8), 8)
        for k in range(1, n):
            if st[k, cv2.CC_STAT_AREA] < 20:
                new_mask[lab == k] = False
    else:
        new_mask = base.copy()
    new_mask, filled1 = fill_tiny_holes(new_mask, TINY_HOLE_AREA)
    print(f'filled tiny holes after bridges: {filled1} (area<{TINY_HOLE_AREA})', flush=True)
    print(f'new mask px={int(new_mask.sum())} added_vs_snap={int((new_mask & ~base).sum())}', flush=True)
    polys = mask_to_polygons(new_mask)
    feats = []
    for i, p in enumerate(polys):
        feats.append({'type': 'Feature', 'properties': {'outline_id': i, 'area_px': round(float(p.area), 1), 'holes': len(p.interiors)}, 'geometry': {'type': 'Polygon', 'coordinates': poly_coords(p)}})
    print(f'polygons={len(polys)} holes_total={sum((len(p.interiors) for p in polys))}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    cv2.imwrite(OUT_MASK, new_mask.astype(np.uint8) * 255)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'outline_canny_snap'])
    prev = np.clip(bgr.astype(np.float32) * 0.42, 0, 255).astype(np.uint8)
    cnts, _ = cv2.findContours(new_mask.astype(np.uint8) * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(prev, cnts, -1, (0, 255, 255), 1, cv2.LINE_AA)
    cv2.imwrite(OUT_PREVIEW, prev)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_PREVIEW}', flush=True)
if __name__ == '__main__':
    main()
import os, json, math, subprocess, time, importlib.util
import numpy as np
import cv2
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
M_T = os.path.join(PROBE_DIR, 'road_outline_mask.png')
M18 = os.path.join(PROBE_DIR, 'outline_canny_mask.png')
M19 = os.path.join(PROBE_DIR, 'outline_canny_snap_mask.png')
M_OLD = os.path.join(PROBE_DIR, 'outline_union_mask.png')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'outline_union_v3.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'outline_union_v3.gpkg')
OUT_MASK = os.path.join(PROBE_DIR, 'outline_union_v3_mask.png')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'outline_union_v3_preview.png')
OUT_COMPARE = os.path.join(PROBE_DIR, 'union_v3_compare.png')
LOCAL_KEEP_RATIO = 0.35
RING_PAD = 6
m19 = sys.modules[__name__]

def filter_n19_additions(base, n19, gray):
    additions = n19 & ~base
    n, lab, st, _ = cv2.connectedComponentsWithStats(additions.astype(np.uint8), 8)
    kept = np.zeros_like(additions)
    rejected = 0
    rejected_area = 0
    kept_comps = 0
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (RING_PAD * 2 + 1, RING_PAD * 2 + 1))
    for k in range(1, n):
        x, y, w, h, a = st[k]
        x0 = max(0, x - RING_PAD)
        y0 = max(0, y - RING_PAD)
        x1 = min(W, x + w + RING_PAD)
        y1 = min(H, y + h + RING_PAD)
        comp = lab[y0:y1, x0:x1] == k
        b = base[y0:y1, x0:x1]
        ring = (cv2.dilate(comp.astype(np.uint8), se) > 0) & b
        if ring.sum() >= 5:
            g = gray[y0:y1, x0:x1]
            ref = float(np.median(g[ring]))
            val = float(np.median(g[comp]))
            ok = ref <= 0 or val >= LOCAL_KEEP_RATIO * ref
        else:
            ok = False
        if ok:
            kept[y0:y1, x0:x1] |= comp
            kept_comps += 1
        else:
            rejected += 1
            rejected_area += int(a)
    return (additions, kept, rejected, rejected_area, kept_comps)

def make_preview(bgr, mask):
    prev = np.clip(bgr.astype(np.float32) * 0.42, 0, 255).astype(np.uint8)
    cnts, _ = cv2.findContours(mask.astype(np.uint8) * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(prev, cnts, -1, (0, 255, 255), 1, cv2.LINE_AA)
    return prev

def main():
    t0 = time.time()
    bgr = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    T = cv2.imread(M_T, 0) > 127
    N18 = cv2.imread(M18, 0) > 127
    N19 = cv2.imread(M19, 0) > 127
    base = T | N18
    old_img = cv2.imread(M_OLD, 0)
    old = old_img > 127 if old_img is not None else base.copy()
    for n, m in (('T', T), ('N18', N18), ('N19', N19)):
        if m.shape != (H, W):
            raise RuntimeError(f'bad shape {n}: {m.shape}')
    additions, kept, rejected, rejected_area, kept_comps = filter_n19_additions(base, N19, gray)
    mask = base | kept
    print(f'base(T|N18)={int(base.sum())} n19_add={int(additions.sum())} kept={int(kept.sum())} ({kept_comps} comps) rejected={rejected} ({rejected_area}px)', flush=True)
    if H >= 1010 and W >= 1010:
        y0, y1, x0, x1 = (480, 555, 935, 1010)
    else:
        y0, y1, x0, x1 = (0, H, 0, W)
    print('crop black(<50) inside mask: base', int((base[y0:y1, x0:x1] & (gray[y0:y1, x0:x1] < 50)).sum()), 'kept', int((mask[y0:y1, x0:x1] & (gray[y0:y1, x0:x1] < 50)).sum()), 'old', int((old[y0:y1, x0:x1] & (gray[y0:y1, x0:x1] < 50)).sum()), flush=True)
    polys = m19.mask_to_polygons(mask)
    feats = []
    for i, p in enumerate(polys):
        feats.append({'type': 'Feature', 'properties': {'outline_id': i, 'area_px': round(float(p.area), 1), 'holes': len(p.interiors)}, 'geometry': {'type': 'Polygon', 'coordinates': m19.poly_coords(p)}})
    print(f'polygons={len(polys)} holes_total={sum((len(p.interiors) for p in polys))}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    cv2.imwrite(OUT_MASK, mask.astype(np.uint8) * 255)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'outline_union_v3'])
    prev = make_preview(bgr, mask)
    cv2.imwrite(OUT_PREVIEW, prev)
    base_prev = make_preview(bgr, base)
    old_prev = make_preview(bgr, old)

    def panel(img, label):
        crop = img[y0:y1, x0:x1]
        crop = cv2.resize(crop, None, fx=5, fy=5, interpolation=cv2.INTER_NEAREST)
        bar = np.zeros((34, crop.shape[1], 3), np.uint8)
        cv2.putText(bar, label, (6, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)
        return np.vstack([bar, crop])
    row = np.hstack([panel(bgr, 'ORIGINAL'), panel(base_prev, 'T|N18 (base)'), panel(old_prev, 'OLD UNION'), panel(prev, 'NEW v3')])
    cv2.imwrite(OUT_COMPARE, row)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_PREVIEW} / {OUT_COMPARE}', flush=True)
if __name__ == '__main__':
    main()
