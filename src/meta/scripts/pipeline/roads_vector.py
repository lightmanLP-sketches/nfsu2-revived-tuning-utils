import sys
import os, json, math, subprocess, time
import numpy as np
import cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.segmentation import watershed
from skimage.filters import sobel, gaussian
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
IN_PATHS = os.path.join(PROBE_DIR, 'gray_ray_centerlines.geojson')
FINAL_MASK_PNG = os.path.join(PROBE_DIR, 'outline_union_v3_mask.png')
OUT_GEOJSON = os.path.join(PROBE_DIR, 'road_outline_final.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, 'road_outline_final.gpkg')
OUT_PREVIEW = os.path.join(PROBE_DIR, 'road_outline_final_preview.png')
OUT_CLASSES = os.path.join(PROBE_DIR, 'road_outline_final_classes.png')
WHITE_MIN_L = 180.0
GRAY_MIN_L = 100.0
DARK_MIN_L = 52.0
PATH_STEP = 0.75
SMOOTH_SIGMA = 1.0
WATERSHED_COMPACTNESS = 0.0
SIMPLIFY_EPS = 0.6
MIN_COMPONENT_AREA = 20
MIN_HOLE_AREA = 8
CLASSES = ('white', 'gray', 'dark')
CLASS_ID = {'white': 1, 'gray': 2, 'dark': 3}
ID_CLASS = {v: k for k, v in CLASS_ID.items()}
CLASS_COLORS_BGR = {'white': (0, 255, 255), 'gray': (255, 255, 0), 'dark': (255, 0, 255)}

def resample(pts, step):
    out = []
    for a, b in zip(pts, pts[1:]):
        dx = b[0] - a[0]
        dy = b[1] - a[1]
        d = math.hypot(dx, dy)
        if d < 1e-09:
            continue
        n = max(1, int(math.ceil(d / step)))
        for k in range(n):
            t = k / n
            out.append((a[0] + dx * t, a[1] + dy * t))
    if pts:
        out.append(pts[-1])
    return out

def classify_feature(feature, gray_f):
    vals = []
    for x, y in feature['geometry']['coordinates']:
        c = int(round(x - 0.5))
        r = int(round(-y - 0.5))
        if 0 <= r < H and 0 <= c < W:
            patch = gray_f[max(0, r - 2):r + 3, max(0, c - 2):c + 3]
            vals.append(float(np.percentile(patch, 80)))
    med = float(np.median(vals)) if vals else 0.0
    if med >= WHITE_MIN_L:
        return 1
    if med >= GRAY_MIN_L:
        return 2
    return 3

def pixel_confident_class(L):
    if L >= WHITE_MIN_L:
        return 1
    if L >= 98.0:
        return 2
    if L >= DARK_MIN_L:
        return 3
    return 0

def find_nearest_true(mask, x, y, radius=2):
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
    if best is None:
        return None
    return (best[1], best[2])

def clean_small_components(label, mask):
    for _ in range(2):
        changed = 0
        for cid in (1, 2, 3):
            m = label == cid
            n, lab, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
            for k in range(1, n):
                if stats[k, cv2.CC_STAT_AREA] >= MIN_COMPONENT_AREA:
                    continue
                ys, xs = np.where(lab == k)
                if len(xs) == 0:
                    continue
                y0 = max(0, ys.min() - 6)
                y1 = min(H, ys.max() + 7)
                x0 = max(0, xs.min() - 6)
                x1 = min(W, xs.max() + 7)
                sub = label[y0:y1, x0:x1]
                other = (sub != 0) & (sub != cid)
                sy, sx = np.where(other)
                if len(sx) == 0:
                    continue
                sy = sy + y0
                sx = sx + x0
                tree = cKDTree(np.column_stack([sx, sy]).astype(np.float32))
                _, idx = tree.query(np.column_stack([xs, ys]).astype(np.float32), k=1)
                label[ys, xs] = label[sy[idx], sx[idx]]
                changed += len(xs)
        if changed == 0:
            break
    return label

def mask_to_polygons(mask_bool):
    arr = mask_bool.astype(np.float32)
    cnts = find_contours(arr, 0.5, fully_connected='low', positive_orientation='low')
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
        depth = 0
        for j, (rj, pj) in enumerate(rings):
            if i == j:
                continue
            if pj.area > pi.area and pj.contains(pt):
                depth += 1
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
    result_polys = []
    for i, (ring, p) in enumerate(rings):
        if depths[i] % 2 != 0:
            continue
        holes = hole_assignment.get(i, [])
        try:
            poly = Polygon(ring, holes)
        except Exception:
            poly = p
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
            parts2 = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
            for g2 in parts2:
                if g2.geom_type == 'Polygon' and g2.area >= 1.0:
                    result_polys.append(g2)
    return result_polys

def poly_to_geojson_coords(poly):

    def coords(ring):
        cs = list(ring.coords)
        if cs[0] != cs[-1]:
            cs.append(cs[0])
        return [[round(x, 3), round(y, 3)] for x, y in cs]
    rings = [coords(poly.exterior)]
    for hole in poly.interiors:
        rings.append(coords(hole))
    return rings

def main():
    t0 = time.time()
    img = cv2.imread(ORIGINAL_PNG, cv2.IMREAD_COLOR)
    gray_f = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    T = cv2.imread(FINAL_MASK_PNG, cv2.IMREAD_GRAYSCALE) > 127
    if T.shape != (H, W):
        raise RuntimeError(f'mask shape {T.shape} != image {(H, W)}')
    print(f'final mask px={int(T.sum())}', flush=True)
    markers = np.zeros((H, W), np.int32)
    path_counts = {1: 0, 2: 0, 3: 0}
    marker_counts = {1: 0, 2: 0, 3: 0}
    fc = json.load(open(IN_PATHS, encoding='utf-8'))
    for fi, f in enumerate(fc['features']):
        coords = f['geometry']['coordinates']
        if len(coords) < 2:
            continue
        cid = classify_feature(f, gray_f)
        path_counts[cid] += 1
        pts = resample([(x - 0.5, -y - 0.5) for x, y in coords], PATH_STEP)
        for x, y in pts:
            near = find_nearest_true(T, x, y, radius=2)
            if near is None:
                continue
            c, r = near
            if pixel_confident_class(float(gray_f[r, c])) != cid:
                continue
            if markers[r, c] == 0:
                markers[r, c] = cid
                marker_counts[cid] += 1
            elif markers[r, c] != cid:
                pc = pixel_confident_class(float(gray_f[r, c]))
                if pc == cid:
                    markers[r, c] = cid
        if (fi + 1) % 300 == 0:
            print(f"  markers from paths: {fi + 1}/{len(fc['features'])}", flush=True)
    print('paths by class:', {ID_CLASS[k]: v for k, v in path_counts.items()}, flush=True)
    print('marker px:', {ID_CLASS[k]: v for k, v in marker_counts.items()}, flush=True)
    active = [cid for cid in (1, 2, 3) if marker_counts[cid] > 0]
    elev = sobel(gaussian(gray_f, sigma=SMOOTH_SIGMA, preserve_range=True)).astype(np.float32)
    print(f'elevation min={elev.min():.3f} max={elev.max():.3f} median={np.median(elev[T]):.3f}', flush=True)
    labels = watershed(elev, markers=markers, mask=T, compactness=WATERSHED_COMPACTNESS, watershed_line=False).astype(np.uint8)
    print(f'watershed labels px: active={ {ID_CLASS[k]: int((labels == k).sum()) for k in active}}, unlabeled_in_T={int((T & (labels == 0)).sum())}', flush=True)
    unlabeled = T & (labels == 0)
    if unlabeled.any():
        seeded = labels > 0
        if seeded.any():
            _, inds = ndimage.distance_transform_edt(~seeded, return_indices=True)
            ys, xs = np.where(unlabeled)
            labels[ys, xs] = labels[inds[0, ys, xs], inds[1, ys, xs]]
        else:
            labels[T] = 2
    labels[~T] = 0
    labels = clean_small_components(labels, T)
    for cid in (1, 2, 3):
        m = T & (labels == cid)
        ncomp = cv2.connectedComponents(m.astype(np.uint8), 8)[0] - 1
        print(f'{ID_CLASS[cid]}: px={int(m.sum())} comps={ncomp}', flush=True)
    feats = []
    class_masks = {}
    class_counter = {}
    for cid in (1, 2, 3):
        cls = ID_CLASS[cid]
        m = T & (labels == cid)
        class_masks[cls] = m
        polys = mask_to_polygons(m)
        polys = [p for p in polys if p.area >= MIN_COMPONENT_AREA]
        class_counter[cls] = len(polys)
        for j, p in enumerate(polys):
            feats.append({'type': 'Feature', 'properties': {'outline_id': len(feats), 'road_class': cls, 'class_id': j, 'area_px': round(float(p.area), 1), 'holes': len(p.interiors)}, 'geometry': {'type': 'Polygon', 'coordinates': poly_to_geojson_coords(p)}})
        print(f'vectorized {cls}: {len(polys)} polygons', flush=True)
    print('features by class:', class_counter, 'total:', len(feats), flush=True)
    union = np.zeros((H, W), bool)
    for cls in CLASSES:
        union |= class_masks[cls]
    inter = int((union & T).sum())
    up = int((union | T).sum())
    print(f'T coverage: {inter}/{int(T.sum())} ({inter / T.sum() * 100:.3f}%), IoU={inter / up:.5f}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    cv2.imwrite(OUT_CLASSES, labels.astype(np.uint8))
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'road_outline_final'])
    out = img.astype(np.float32).copy()
    for cls in CLASSES:
        m = class_masks[cls]
        col = np.array(CLASS_COLORS_BGR[cls], dtype=np.float32)
        out[m] = 0.82 * out[m] + 0.18 * col
    out = np.clip(out, 0, 255).astype(np.uint8)
    for cls in CLASSES:
        u8 = class_masks[cls].astype(np.uint8) * 255
        cnts, _ = cv2.findContours(u8, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(out, cnts, -1, CLASS_COLORS_BGR[cls], 1, cv2.LINE_AA)
    cv2.imwrite(OUT_PREVIEW, out)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_PREVIEW} / {OUT_CLASSES}', flush=True)
if __name__ == '__main__':
    main()
import os, json, math, time, subprocess
import numpy as np
import cv2
from scipy import ndimage
from scipy.ndimage import gaussian_filter1d
from skimage.morphology import skeletonize
import shapely
from shapely.geometry import LineString
PROBE_DIR = os.environ.get('QGIS_SCULPT_PROBE_DIR', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000_probe')
ORIGINAL_PNG = os.environ.get('QGIS_SCULPT_ORIGINAL_PNG', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000.png')
QGIS_BIN = os.environ.get('QGIS_SCULPT_QGIS_BIN', 'C:\\Program Files\\QGIS 3.44.16\\bin')
IN_CLASSES = os.path.join(PROBE_DIR, 'road_outline_final_classes.png')
TAG = os.environ.get('CENTERLINE_TAG', 'roads')
MERGE_LEN = float(os.environ.get('CENTERLINE_MERGE_LEN', '7.0'))
SPUR_LEN = float(os.environ.get('CENTERLINE_SPUR_LEN', '6.0'))
LOOP_MIN = float(os.environ.get('CENTERLINE_LOOP_MIN', '18.0'))
SMOOTH_SIGMA = float(os.environ.get('CENTERLINE_SIGMA', '1.8'))
RDP_EPS = float(os.environ.get('CENTERLINE_RDP', '1.0'))
MIN_WIDTH = 2.0
MAX_WIDTH = 42.0
BEZIER_EVAL = 12
OUT_GEOJSON = os.path.join(PROBE_DIR, f'road_outline_{TAG}.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, f'road_outline_{TAG}.gpkg')
OUT_SVG = os.path.join(PROBE_DIR, f'road_outline_{TAG}.svg')
OUT_PREVIEW = os.path.join(PROBE_DIR, f'road_outline_{TAG}_preview.png')
COLORS = {'white': '#f2f2f2', 'gray': '#8f8f8f', 'dark': '#4a4a4a'}
COLORS_BGR = {'white': (242, 242, 242), 'gray': (143, 143, 143), 'dark': (74, 74, 74)}
CLASS_NAME = {1: 'white', 2: 'gray', 3: 'dark'}

def resample(pts, step):
    pts = np.asarray(pts, dtype=np.float64)
    if len(pts) < 2:
        return pts
    seg = np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1]))
    keep = np.concatenate([[True], seg > 1e-09])
    pts = pts[keep]
    if len(pts) < 2:
        return pts
    seg = np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1]))
    s = np.concatenate([[0.0], np.cumsum(seg)])
    L = s[-1]
    n = max(2, int(round(L / step)) + 1)
    u = np.linspace(0, L, n)
    return np.column_stack([np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])])

def rdp(pts, eps):
    pts = np.asarray(pts, dtype=np.float64)
    n = len(pts)
    if n < 3 or eps <= 0:
        return pts
    keep = np.zeros(n, bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        pa, pb = (pts[a], pts[b])
        ab = pb - pa
        den = float(ab @ ab)
        seg = pts[a + 1:b] - pa
        if den < 1e-12:
            d2 = np.sum(seg * seg, axis=1)
        else:
            t = np.clip(seg @ ab / den, 0.0, 1.0)
            proj = seg - t[:, None] * ab[None, :]
            d2 = np.sum(proj * proj, axis=1)
        k = int(np.argmax(d2))
        if d2[k] > eps * eps:
            idx = a + 1 + k
            keep[idx] = True
            stack.append((a, idx))
            stack.append((idx, b))
    return pts[keep]

def bezier_controls(pts):
    P = np.asarray(pts, dtype=np.float64)
    n = len(P)
    if n < 2:
        return []
    d = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
    good = np.concatenate([[True], d > 1e-06])
    P = P[good]
    n = len(P)
    if n < 2:
        return []
    d = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
    M = np.zeros_like(P)
    M[0] = (P[1] - P[0]) / d[0]
    M[-1] = (P[-1] - P[-2]) / d[-1]
    for i in range(1, n - 1):
        dtp, dtn = (d[i - 1], d[i])
        sp = (P[i] - P[i - 1]) / dtp
        sn = (P[i + 1] - P[i]) / dtn
        M[i] = (sp * dtn + sn * dtp) / (dtp + dtn)
    segs = []
    for i in range(n - 1):
        dt = d[i]
        c1 = P[i] + M[i] * dt / 3.0
        c2 = P[i + 1] - M[i + 1] * dt / 3.0
        segs.append((P[i], c1, c2, P[i + 1]))
    return segs

def eval_beziers(segs, k=BEZIER_EVAL):
    out = []
    for p0, c1, c2, p1 in segs:
        t = np.linspace(0, 1, k + 1)[1:]
        mt = 1 - t
        pts = (mt ** 3)[:, None] * p0 + (3 * mt * mt * t)[:, None] * c1 + (3 * mt * t * t)[:, None] * c2 + (t ** 3)[:, None] * p1
        out.append(pts)
    if not out:
        return np.zeros((0, 2))
    return np.vstack([np.asarray([segs[0][0]])] + out)

def trace_graph(sk, lab, edt):
    H, W = sk.shape
    deg = np.zeros(sk.shape, np.uint8)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx == 0 and dy == 0:
                continue
            deg += np.roll(np.roll(sk.astype(np.uint8), dy, 0), dx, 1)
    deg *= sk
    nodemask = sk & (deg != 2)
    nlab, ncomp = ndimage.label(nodemask, structure=np.ones((3, 3)))
    ys, xs = np.where(sk)
    n = len(ys)
    pix_id = np.full((H, W), -1, np.int32)
    pix_id[ys, xs] = np.arange(n)
    nbrs = []
    for i, (y, x) in enumerate(zip(ys, xs)):
        li = []
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                ny, nx = (y + dy, x + dx)
                if 0 <= ny < H and 0 <= nx < W:
                    j = pix_id[ny, nx]
                    if j >= 0:
                        li.append(int(j))
        nbrs.append(li)
    node_of = np.full(n, -1, np.int32)
    for i, (y, x) in enumerate(zip(ys, xs)):
        if nodemask[y, x]:
            node_of[i] = int(nlab[y, x] - 1)
    node_cent = np.zeros((ncomp, 2), np.float64)
    node_xy = [[] for _ in range(ncomp)]
    node_endpoint = np.zeros(ncomp, bool)
    for i in np.where(node_of >= 0)[0]:
        u = int(node_of[i])
        node_xy[u].append(i)
        if deg[ys[i], xs[i]] == 1:
            node_endpoint[u] = True
    for u in range(ncomp):
        ii = node_xy[u]
        node_cent[u] = [np.mean(xs[ii]) + 0.5, np.mean(ys[ii]) + 0.5]
    visited_dir = set()
    visited_deg2 = np.zeros(n, bool)
    edges = []
    for i in range(n):
        u = int(node_of[i])
        if u < 0:
            continue
        for j in nbrs[i]:
            v = int(node_of[j])
            if v == u:
                continue
            key0 = (min(i, j), max(i, j))
            if key0 in visited_dir:
                continue
            if v >= 0:
                visited_dir.add(key0)
                edges.append({'u': u, 'v': v, 'path': [i, j]})
                continue
            visited_dir.add(key0)
            path = [i, j]
            visited_deg2[j] = True
            prev, cur = (i, j)
            while True:
                nxts = [k for k in nbrs[cur] if k != prev]
                if not nxts:
                    edges.append({'u': u, 'v': None, 'path': path})
                    break
                k = nxts[0]
                visited_dir.add((min(cur, k), max(cur, k)))
                path.append(k)
                vk = int(node_of[k])
                if vk >= 0:
                    visited_dir.add((min(k, prev), max(k, prev)))
                    edges.append({'u': u, 'v': vk, 'path': path})
                    break
                if visited_deg2[k]:
                    edges.append({'u': u, 'v': u, 'path': path, 'loop': True})
                    break
                visited_deg2[k] = True
                prev, cur = (cur, k)
    for i in range(n):
        if node_of[i] >= 0 or visited_deg2[i]:
            continue
        path = [i]
        visited_deg2[i] = True
        prev = -1
        cur = i
        while True:
            nxts = [k for k in nbrs[cur] if k != prev]
            if not nxts:
                break
            k = nxts[0]
            if k == path[0]:
                edges.append({'u': None, 'v': None, 'path': path, 'loop': True})
                break
            if visited_deg2[k]:
                break
            visited_deg2[k] = True
            path.append(k)
            prev, cur = (cur, k)
    for e in edges:
        pids = e['path']
        coords = [[float(xs[k]) + 0.5, float(ys[k]) + 0.5] for k in pids]
        u, v = (e['u'], e['v'])
        if u is not None:
            coords[0] = node_cent[u].tolist()
        else:
            coords.append(coords[0][:])
        if v is not None:
            coords[-1] = node_cent[v].tolist()
        pts = np.asarray(coords, np.float64)
        seg = np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1]))
        length = float(seg.sum())
        inner = pids[1:-1] if len(pids) > 2 else pids
        vals = []
        wvals = []
        for k in inner:
            c = int(lab[ys[k], xs[k]])
            if c in (1, 2, 3):
                vals.append(c)
            wvals.append(float(edt[ys[k], xs[k]]))
        if not wvals:
            wvals = [float(edt[ys[k], xs[k]]) for k in pids]
        cls = max((1, 2, 3), key=lambda c: vals.count(c)) if vals else 1
        width = float(np.median(wvals)) * 2.0
        width = max(MIN_WIDTH, min(MAX_WIDTH, width))
        e.update({'pts': pts, 'length': length, 'cls': cls, 'width': width, 'npx': len(pids), 'endpoint_u': bool(node_endpoint[u]) if u is not None else False, 'endpoint_v': bool(node_endpoint[v]) if v is not None else False})
    return (edges, node_cent, node_endpoint, ncomp)

def clean_edges(edges, node_cent, node_endpoint, ncomp):
    parent = list(range(ncomp))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a, b):
        ra, rb = (find(a), find(b))
        if ra != rb:
            parent[rb] = ra
    for e in edges:
        u, v = (e['u'], e['v'])
        if u is None or v is None or u == v:
            continue
        if not node_endpoint[u] and (not node_endpoint[v]) and (e['length'] < MERGE_LEN):
            union(u, v)
    groups = {}
    for u in range(ncomp):
        groups.setdefault(find(u), []).append(u)
    super_cent = {}
    for root, mem in groups.items():
        super_cent[root] = np.mean([node_cent[u] for u in mem], axis=0)
    kept = []
    for e in edges:
        u, v = (e['u'], e['v'])
        if u is None:
            if e['length'] >= LOOP_MIN:
                kept.append(e)
            continue
        ru = find(u)
        rv = find(v)
        if ru == rv and u != v:
            if e['length'] < MERGE_LEN and (not node_endpoint[u]) and (not node_endpoint[v]):
                continue
        if e['length'] < SPUR_LEN and (e['endpoint_u'] or e['endpoint_v']) and (ru != rv or u == v):
            continue
        if ru == rv and e['length'] < LOOP_MIN:
            continue
        pts = e['pts'].copy()
        if ru in super_cent:
            pts[0] = super_cent[ru]
        if rv in super_cent:
            pts[-1] = super_cent[rv]
        e['pts'] = pts
        e['ru'] = ru
        e['rv'] = rv
        kept.append(e)
    deg = {}
    for e in kept:
        if e['u'] is None:
            continue
        deg[e['ru']] = deg.get(e['ru'], 0) + 1
        if e['rv'] != e['ru']:
            deg[e['rv']] = deg.get(e['rv'], 0) + 1
    kept2 = []
    for e in kept:
        if e['u'] is not None:
            ru, rv = (e['ru'], e['rv'])
            if ru != rv and (deg.get(ru, 0) == 1 and e['length'] < SPUR_LEN * 1.8 or (deg.get(rv, 0) == 1 and e['length'] < SPUR_LEN * 1.8)):
                continue
        kept2.append(e)
    return kept2
import os, json, math, time, subprocess, importlib.util
import numpy as np
import cv2
from scipy import ndimage
from scipy.ndimage import gaussian_filter1d
from skimage.morphology import skeletonize
PROBE_DIR = os.environ.get('QGIS_SCULPT_PROBE_DIR', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000_probe')
ORIGINAL_PNG = os.environ.get('QGIS_SCULPT_ORIGINAL_PNG', 'D:\\desk\\projs\\nfsu2-tuning\\.tmp\\maps-png\\4000.png')
QGIS_BIN = os.environ.get('QGIS_SCULPT_QGIS_BIN', 'C:\\Program Files\\QGIS 3.44.16\\bin')
IN_CLASSES = os.path.join(PROBE_DIR, 'road_outline_final_classes.png')
TAG = os.environ.get('CENTERLINE_TAG', 'final')
OUT_GEOJSON = os.path.join(PROBE_DIR, f'road_outline_{TAG}.geojson')
OUT_GPKG = os.path.join(PROBE_DIR, f'road_outline_{TAG}.gpkg')
OUT_SVG = os.path.join(PROBE_DIR, f'road_outline_{TAG}.svg')
OUT_PREVIEW = os.path.join(PROBE_DIR, f'road_outline_{TAG}_preview.png')
COLORS = {'white': '#f2f2f2', 'gray': '#8f8f8f', 'dark': '#4a4a4a'}
COLORS_BGR = {'white': (242, 242, 242), 'gray': (143, 143, 143), 'dark': (74, 74, 74)}
CLASS_NAME = {1: 'white', 2: 'gray', 3: 'dark'}
ASPECT_FACTOR = float(os.environ.get('JOIN_ASPECT', '1.35'))
PAIR_DOT = float(os.environ.get('JOIN_PAIR_DOT', '-0.5'))
MAX_WIDTH_RATIO = float(os.environ.get('JOIN_WIDTH_RATIO', '1.6'))
SMOOTH_SIGMA = float(os.environ.get('JOIN_SIGMA', '1.8'))
RDP_EPS = float(os.environ.get('JOIN_RDP', '1.0'))

def load_mod(filename, name):
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), filename)
    spec = importlib.util.spec_from_file_location(name, p)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

def arc_point(pts, dist):
    pts = np.asarray(pts, float)
    seg = np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1]))
    s = np.concatenate([[0.0], np.cumsum(seg)])
    L = s[-1]
    d = max(0.0, min(L, dist))
    return np.array([np.interp(d, s, pts[:, 0]), np.interp(d, s, pts[:, 1])])

def main():
    t0 = time.time()
    import sys
    m29 = sys.modules[__name__]
    m29.MERGE_LEN = float(os.environ.get('CENTERLINE_MERGE_LEN', '7.0'))
    m29.SPUR_LEN = float(os.environ.get('CENTERLINE_SPUR_LEN', '4.0'))
    m29.LOOP_MIN = float(os.environ.get('CENTERLINE_LOOP_MIN', '18.0'))
    lab = cv2.imread(IN_CLASSES, cv2.IMREAD_GRAYSCALE)
    if lab is None:
        raise SystemExit(f'missing {IN_CLASSES}')
    H, W = lab.shape
    chains = []
    for cid in (1, 2, 3):
        cmask = lab == cid
        edt_c = ndimage.distance_transform_edt(cmask).astype(np.float32)
        sk = skeletonize(cmask)
        pseudo = np.where(cmask, cid, 0).astype(np.uint8)
        edges, node_cent, node_ep, ncomp = m29.trace_graph(sk, pseudo, edt_c)
        edges = m29.clean_edges(edges, node_cent, node_ep, ncomp)
        kept = []
        dropped_stub = 0
        for e in edges:
            if e.get('u') is None:
                kept.append(e)
                continue
            thr = max(5.0, ASPECT_FACTOR * e['width'])
            if e['length'] < thr:
                dropped_stub += 1
                continue
            kept.append(e)
        edges = kept
        print(f'class {CLASS_NAME[cid]}: branches={len(edges)} (dropped stub={dropped_stub})', flush=True)
        if not edges:
            continue
        inc = {}
        for ei, e in enumerate(edges):
            if e.get('u') is None:
                continue
            inc.setdefault(e['ru'], []).append((ei, 0))
            inc.setdefault(e['rv'], []).append((ei, 1))
        node_deg = {n: len(v) for n, v in inc.items()}
        endpoints = {}
        for n, lst in inc.items():
            for ei, side in lst:
                pts = np.asarray(edges[ei]['pts'], float)
                L = float(e['length']) if False else float(np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1])).sum())
                d = min(4.0, max(1.0, L * 0.35))
                if side == 0:
                    p0 = pts[0]
                    p1 = arc_point(pts, d)
                else:
                    p0 = pts[-1]
                    p1 = arc_point(pts[::-1], d)
                v = p1 - p0
                nv = np.hypot(v[0], v[1])
                if nv < 1e-06:
                    v = np.array([0.0, 0.0])
                else:
                    v = v / nv
                endpoints[n, ei, side] = v
        pair = {}
        for n, lst in inc.items():
            cand = []
            for a in range(len(lst)):
                ei, s = lst[a]
                ur = edges[ei]['width']
                va = endpoints[n, ei, s]
                for b in range(a + 1, len(lst)):
                    ej, t = lst[b]
                    if ei == ej and s == t:
                        continue
                    wr = edges[ej]['width']
                    if max(ur, wr) / max(0.1, min(ur, wr)) > MAX_WIDTH_RATIO:
                        continue
                    vb = endpoints[n, ej, t]
                    dot = float(va @ vb)
                    if dot <= PAIR_DOT:
                        cand.append((dot, (ei, s), (ej, t)))
            cand.sort(key=lambda z: z[0])
            used = set()
            for dot, ka, kb in cand:
                if ka in used or kb in used:
                    continue
                pair[ka] = kb
                pair[kb] = ka
                used.add(ka)
                used.add(kb)
        visited = set()
        for start_ei in range(len(edges)):
            if start_ei in visited:
                continue
            e0 = edges[start_ei]
            if e0.get('u') is None:
                chains.append({'cls': cid, 'pts': np.asarray(e0['pts'], float), 'width': e0['width'], 'dead0': False, 'dead1': False, 'closed': True})
                visited.add(start_ei)
                continue
            start_side = 0
            if (e0['ru'], start_ei, 0) in pair and (e0['rv'], start_ei, 1) not in pair:
                start_side = 1
            elif (e0['ru'], start_ei, 0) in pair and (e0['rv'], start_ei, 1) in pair:
                start_side = 0
            cur_ei = start_ei
            cur_side = start_side
            parts = []
            widths = []
            closed = False
            dead_start = None
            dead_end = None
            seen_local = set()
            while True:
                e = edges[cur_ei]
                if cur_ei in seen_local:
                    closed = True
                    break
                seen_local.add(cur_ei)
                visited.add(cur_ei)
                pts = np.asarray(e['pts'], float)
                if cur_side == 0:
                    seg = pts
                    exit_side = 1
                    exit_node = e['rv']
                else:
                    seg = pts[::-1]
                    exit_side = 0
                    exit_node = e['ru']
                if parts:
                    if np.hypot(seg[0, 0] - parts[-1][-1, 0], seg[0, 1] - parts[-1][-1, 1]) < 0.75:
                        seg = seg[1:]
                    if len(seg) == 0:
                        pass
                parts.append(seg)
                widths.append((e['width'], max(1.0, e['length'])))
                entry_node = e['ru'] if cur_side == 0 else e['rv']
                if not parts[:-1] and dead_start is None:
                    dead_start = node_deg.get(entry_node, 0) == 1
                key = (exit_node, cur_ei, exit_side)
                if key in pair:
                    nxt_ei, nxt_side = pair[key]
                    if nxt_ei == start_ei and nxt_side == start_side:
                        closed = True
                        dead_end = False
                        break
                    cur_ei, cur_side = (nxt_ei, nxt_side)
                    continue
                else:
                    dead_end = node_deg.get(exit_node, 0) == 1
                    break
            pts = np.vstack([p for p in parts if len(p)])
            if len(pts) < 2:
                continue
            wsum = sum((w * l for w, l in widths))
            lsum = sum((l for w, l in widths))
            width = wsum / max(1e-06, lsum)
            chains.append({'cls': cid, 'pts': pts, 'width': width, 'dead0': bool(dead_start), 'dead1': bool(dead_end), 'closed': bool(closed)})
        print(f'  joined chains for class {CLASS_NAME[cid]}: total_sofar={len(chains)}', flush=True)
    print(f"TOTAL chains={len(chains)} lengths_pct={np.percentile([np.hypot(np.diff(c['pts'][:, 0]), np.diff(c['pts'][:, 1])).sum() for c in chains], [10, 50, 90, 99]).round(1)} width_pct={np.percentile([c['width'] for c in chains], [10, 50, 90, 99]).round(1)}", flush=True)
    feats = []
    svg_paths = []
    dead_caps = []
    for ch in chains:
        pts = np.asarray(ch['pts'], float)
        step = 1.0
        pts_s = m29.resample(pts, step)
        if len(pts_s) >= 4:
            sig = max(0.5, SMOOTH_SIGMA / step)
            xs = gaussian_filter1d(pts_s[:, 0], sig, mode='nearest')
            ys = gaussian_filter1d(pts_s[:, 1], sig, mode='nearest')
            xs[0], ys[0] = pts_s[0]
            xs[-1], ys[-1] = pts_s[-1]
            if ch.get('closed'):
                xs = gaussian_filter1d(pts_s[:, 0], sig, mode='wrap')
                ys = gaussian_filter1d(pts_s[:, 1], sig, mode='wrap')
                xs = np.append(xs, xs[0])
                ys = np.append(ys, ys[0])
            pts_s = np.column_stack([xs, ys])
        ctrl = m29.rdp(pts_s, RDP_EPS)
        if len(ctrl) < 2:
            ctrl = pts_s[[0, -1]]
        segs = m29.bezier_controls(ctrl)
        if not segs:
            continue
        dense = m29.eval_beziers(segs, m29.BEZIER_EVAL)
        if len(dense) < 2:
            continue
        length = float(np.hypot(np.diff(dense[:, 0]), np.diff(dense[:, 1])).sum())
        if length < 1.0:
            continue
        cls = CLASS_NAME[ch['cls']]
        props = {'road_id': len(feats), 'road_class': cls, 'class_id': int(ch['cls']), 'width': round(float(ch['width']), 2), 'length_px': round(length, 2), 'n_control': int(len(ctrl)), 'closed': bool(ch.get('closed'))}
        feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'LineString', 'coordinates': [[round(float(x), 3), round(float(-y), 3)] for x, y in dense]}})
        svg_paths.append({'cls': cls, 'width': float(ch['width']), 'segs': segs, 'closed': bool(ch.get('closed'))})
        if not ch.get('closed'):
            if ch.get('dead0'):
                dead_caps.append((cls, dense[0], float(ch['width']) / 2))
            if ch.get('dead1'):
                dead_caps.append((cls, dense[-1], float(ch['width']) / 2))
    print(f'features={len(feats)} dead_caps={len(dead_caps)}', flush=True)
    with open(OUT_GEOJSON, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False)
    ogr = os.path.join(QGIS_BIN, 'ogr2ogr.exe')
    if os.path.exists(OUT_GPKG):
        os.remove(OUT_GPKG)
    subprocess.check_call([ogr, '-f', 'GPKG', OUT_GPKG, OUT_GEOJSON, '-nln', 'road_outline'])

    def dstr(segs):
        p0 = segs[0][0]
        parts = [f'M{p0[0]:.2f},{p0[1]:.2f}']
        for a, b, c, d in segs:
            parts.append(f'C{b[0]:.2f},{b[1]:.2f} {c[0]:.2f},{c[1]:.2f} {d[0]:.2f},{d[1]:.2f}')
        return ' '.join(parts)
    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" version="1.1">']
    for cls in ('white', 'gray', 'dark'):
        grp = [b for b in svg_paths if b['cls'] == cls]
        if not grp:
            continue
        lines.append(f'  <g id="{cls}" fill="none" stroke="{COLORS[cls]}" stroke-linecap="butt" stroke-linejoin="round">')
        for b in grp:
            d = dstr(b['segs']) + (' Z' if b.get('closed') else '')
            lines.append(f'''    <path d="{d}" stroke-width="{b['width']:.2f}"/>''')
        lines.append('  </g>')
        caps = [c for c in dead_caps if c[0] == cls]
        if caps:
            lines.append(f'  <g id="{cls}-caps" fill="{COLORS[cls]}" stroke="none">')
            for _, (x, y), r in caps:
                lines.append(f'    <circle cx="{x:.2f}" cy="{y:.2f}" r="{r:.2f}"/>')
            lines.append('  </g>')
    lines.append('</svg>')
    with open(OUT_SVG, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print(f'SVG: {OUT_SVG} ({os.path.getsize(OUT_SVG)} bytes)', flush=True)
    S = 4
    big = np.full((H * S, W * S, 3), (28, 28, 28), np.uint8)
    for b in svg_paths:
        dense = m29.eval_beziers(b['segs'], 24)
        pts = np.round(np.column_stack([dense[:, 0] * S, dense[:, 1] * S])).astype(np.int32)
        cv2.polylines(big, [pts], bool(b.get('closed')), COLORS_BGR[b['cls']], max(1, int(round(b['width'] * S))), cv2.LINE_AA)
    for cls, p, r in dead_caps:
        cv2.circle(big, (int(round(p[0] * S)), int(round(p[1] * S))), max(1, int(round(r * S))), COLORS_BGR[cls], -1, cv2.LINE_AA)
    prev = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA)
    cv2.imwrite(OUT_PREVIEW, prev)
    print(f'done in {time.time() - t0:.1f}s: {OUT_GPKG} / {OUT_GEOJSON} / {OUT_SVG} / {OUT_PREVIEW}', flush=True)
if __name__ == '__main__':
    main()
