# -*- coding: utf-8 -*-
"""
03_mask_auto.py - single automatic QGIS mask stage.

Runs sequentially, with no manual work between steps:
  03_build_mask -> 03_5_filter_mask -> 03_6_refine_edges -> 03_8_autoclean
Output: sculpt_autoclean.gpkg in the map project folder.

Run in QGIS Python Console after 01_init_project.py (optional: 02_sample_points.py):
  import sys; sys.path.insert(0, r".../good_scripts/01_mask_stage")
  exec(open(r".../good_scripts/01_mask_stage/03_mask_auto.py", encoding="utf-8").read())

The mask is built ONLY from the current image; never reuse a mask from another tile.
"""
import os
import json
import importlib
import processing
import sculpt_config as cfg
importlib.reload(cfg)
cfg.adopt_current_project()
cfg.seed_templates()
os.makedirs(cfg.WORK_DIR, exist_ok=True)
from qgis.core import QgsProject, QgsRasterLayer, QgsVectorLayer, QgsCoordinateTransformContext, QgsFillSymbol
from qgis.analysis import QgsRasterCalculator, QgsRasterCalculatorEntry
from qgis.utils import iface
project = QgsProject.instance()

def find_layer(name):
    layers = project.mapLayersByName(name)
    return layers[0] if layers else None

def remove_layer(name):
    for lyr in project.mapLayersByName(name):
        project.removeMapLayer(lyr.id())

def set_visible(layer, visible):
    if layer is None:
        return
    node = project.layerTreeRoot().findLayer(layer.id())
    if node is not None:
        node.setItemVisibilityChecked(bool(visible))

def entry(layer, band, ref):
    e = QgsRasterCalculatorEntry()
    e.raster = layer
    e.bandNumber = band
    e.ref = ref
    return e

def raster_calc(expr, out_path, entries, name, base_layer):
    if os.path.exists(out_path):
        os.remove(out_path)
    calc = QgsRasterCalculator(expr, out_path, 'GTiff', base_layer.extent(), base_layer.crs(), base_layer.width(), base_layer.height(), entries, QgsCoordinateTransformContext())
    res = calc.processCalculation()
    if res != 0:
        raise RuntimeError('Raster calculator error: ' + calc.lastError())
    lyr = QgsRasterLayer(out_path, name)
    if not lyr.isValid():
        raise RuntimeError('Cannot read the result: ' + out_path)
    project.addMapLayer(lyr)
    return lyr
src = find_layer(cfg.RASTER_NAME)
if src is None:
    for lyr in project.mapLayers().values():
        if isinstance(lyr, QgsRasterLayer) and lyr.bandCount() >= 3 and ('lum' not in lyr.name().lower()):
            src = lyr
            break
if src is None:
    raise RuntimeError('No source RGB raster found. First run 01_init_project.py')
if not os.path.exists(cfg.RULES_PATH):
    raise RuntimeError('Rules file not found: ' + cfg.RULES_PATH)
if not os.path.exists(cfg.MASK_EXPR_TEMPLATE_PATH):
    raise RuntimeError('Expression template not found: ' + cfg.MASK_EXPR_TEMPLATE_PATH)
with open(cfg.RULES_PATH, 'r', encoding='utf-8') as f:
    rules = json.load(f)
with open(cfg.MASK_EXPR_TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    expr_template = f.read().strip()
for name in ('luminance', 'mask_all', cfg.SCULPT_BASE_DISPLAY):
    remove_layer(name)
for path in (cfg.LUM_RASTER_PATH, cfg.MASK_RASTER_PATH, cfg.MASK_POLY_PATH, cfg.SCULPT_BASE_PATH):
    if os.path.exists(path):
        os.remove(path)
lum = raster_calc('red@1 * 0.299 + green@1 * 0.587 + blue@1 * 0.114', cfg.LUM_RASTER_PATH, [entry(src, 1, 'red@1'), entry(src, 2, 'green@1'), entry(src, 3, 'blue@1')], 'luminance', src)
expr = expr_template.format(**rules)
mask = raster_calc(expr, cfg.MASK_RASTER_PATH, [entry(lum, 1, 'lum@1'), entry(src, 1, 'red@1'), entry(src, 2, 'green@1'), entry(src, 3, 'blue@1')], 'mask_all', src)
processing.run('gdal:polygonize', {'INPUT': cfg.MASK_RASTER_PATH, 'BAND': 1, 'FIELD': 'DN', 'EIGHT_CONNECTEDNESS': False, 'OUTPUT': cfg.MASK_POLY_PATH})
processing.run('native:extractbyexpression', {'INPUT': cfg.MASK_POLY_PATH, 'EXPRESSION': '"DN" = 1', 'OUTPUT': cfg.SCULPT_BASE_PATH})
base = QgsVectorLayer(cfg.SCULPT_BASE_PATH, cfg.SCULPT_BASE_DISPLAY, 'ogr')
if not base.isValid():
    raise RuntimeError('Cannot read ' + cfg.SCULPT_BASE_PATH)
project.addMapLayer(base)
try:
    sym = QgsFillSymbol.createSimple({'color': '102,204,255,90', 'outline_color': '255,50,50,255', 'outline_width': '0.25', 'style': 'solid'})
    base.renderer().setSymbol(sym)
except Exception:
    pass
set_visible(src, True)
set_visible(lum, False)
set_visible(mask, False)
for pname in (cfg.GOOD_DISPLAY, cfg.BAD_DISPLAY):
    set_visible(find_layer(pname), False)
project.write(cfg.PROJECT_FILE)
iface.setActiveLayer(base)
iface.zoomToActiveLayer()
print('Rule:', rules)
print('Luminance:', cfg.LUM_RASTER_PATH)
print('Mask:', cfg.MASK_RASTER_PATH)
print('Sculpt base (roads only):', cfg.SCULPT_BASE_PATH, '-> layer', cfg.SCULPT_BASE_DISPLAY)
print('Features in sculpt base:', base.featureCount())
if base.featureCount() == 0:
    print('WARNING: sculpt base is empty — check the numbers in templates/rules.json')
import os
import json
import math
import importlib
import processing
import sculpt_config as cfg
importlib.reload(cfg)
cfg.adopt_current_project()
cfg.seed_templates()
os.makedirs(cfg.WORK_DIR, exist_ok=True)
from qgis.core import QgsProject, QgsVectorLayer, QgsVectorFileWriter, QgsCoordinateTransformContext, QgsFillSymbol, QgsField, QgsFeature, QgsWkbTypes
from qgis.PyQt.QtCore import QVariant
from qgis.utils import iface
project = QgsProject.instance()

def remove_layer(name):
    for lyr in project.mapLayersByName(name):
        project.removeMapLayer(lyr.id())

def set_visible(layer, visible):
    if layer is None:
        return
    node = project.layerTreeRoot().findLayer(layer.id())
    if node is not None:
        node.setItemVisibilityChecked(bool(visible))
if not os.path.exists(cfg.SCULPT_BASE_PATH):
    raise RuntimeError('sculpt_base.gpkg not found — first run 03_build_mask.py')
with open(cfg.RULES_PATH, 'r', encoding='utf-8') as f:
    rules = json.load(f)
min_area = float(rules.get('min_component_area', 25))
compact_drop_area = float(rules.get('compact_drop_below_area', 80))
max_compactness = float(rules.get('max_compactness', 0.55))
remove_layer(cfg.SCULPT_CLEAN_DISPLAY)
if os.path.exists(cfg.SCULPT_CLEAN_PATH):
    os.remove(cfg.SCULPT_CLEAN_PATH)
dissolved_path = os.path.join(cfg.WORK_DIR, '_clean_dissolved.gpkg')
parts_path = os.path.join(cfg.WORK_DIR, '_clean_parts.gpkg')
for p in (dissolved_path, parts_path):
    if os.path.exists(p):
        os.remove(p)
processing.run('native:dissolve', {'INPUT': cfg.SCULPT_BASE_PATH, 'FIELD': [], 'OUTPUT': dissolved_path})
processing.run('native:multiparttosingleparts', {'INPUT': dissolved_path, 'OUTPUT': parts_path})
src = QgsVectorLayer(parts_path, 'parts', 'ogr')
if not src.isValid():
    raise RuntimeError('Failed to parse the mask components')
geom_type = QgsWkbTypes.displayString(src.wkbType())
mem = QgsVectorLayer('%s?crs=%s' % (geom_type, src.crs().authid()), cfg.SCULPT_CLEAN_KEY, 'memory')
if not mem.isValid():
    raise RuntimeError('Failed to create the temporary cleaning layer')
mem.dataProvider().addAttributes([QgsField('area', QVariant.Double), QgsField('compact', QVariant.Double)])
mem.updateFields()
kept = 0
dropped = 0
small_compact = 0
for f in src.getFeatures():
    geom = f.geometry()
    if geom.isEmpty():
        continue
    area = geom.area()
    perimeter = geom.length()
    compact = 4.0 * math.pi * area / (perimeter * perimeter) if perimeter > 0 else 0.0
    drop_small = area < min_area
    drop_blob = area < compact_drop_area and compact >= max_compactness
    if drop_small or drop_blob:
        dropped += 1
        if drop_blob and (not drop_small):
            small_compact += 1
        continue
    nf = QgsFeature(mem.fields())
    nf.setGeometry(geom)
    nf.setAttributes([round(area, 2), round(compact, 3)])
    mem.dataProvider().addFeature(nf)
    kept += 1
options = QgsVectorFileWriter.SaveVectorOptions()
options.driverName = 'GPKG'
options.layerName = cfg.SCULPT_CLEAN_KEY
options.fileEncoding = 'UTF-8'
res = QgsVectorFileWriter.writeAsVectorFormatV3(mem, cfg.SCULPT_CLEAN_PATH, QgsCoordinateTransformContext(), options)
if res[0] != 0:
    raise RuntimeError('Failed to write sculpt_clean.gpkg: ' + str(res))
for p in (dissolved_path, parts_path):
    try:
        if os.path.exists(p):
            os.remove(p)
    except Exception:
        pass
clean = QgsVectorLayer(cfg.SCULPT_CLEAN_PATH + '|layername=' + cfg.SCULPT_CLEAN_KEY, cfg.SCULPT_CLEAN_DISPLAY, 'ogr')
if not clean.isValid():
    raise RuntimeError('Failed to open ' + cfg.SCULPT_CLEAN_PATH)
try:
    sym = QgsFillSymbol.createSimple({'color': '0,230,120,80', 'outline_color': '255,60,0,255', 'outline_width': '0.3', 'style': 'solid'})
    clean.renderer().setSymbol(sym)
except Exception:
    pass
project.addMapLayer(clean)
base_layer = None
for lyr in project.mapLayers().values():
    if lyr.name() == cfg.SCULPT_BASE_DISPLAY:
        base_layer = lyr
        break
set_visible(base_layer, False)
for pname in (cfg.GOOD_DISPLAY, cfg.BAD_DISPLAY):
    for lyr in project.mapLayersByName(pname):
        set_visible(lyr, False)
set_visible(clean, True)
project.write(cfg.PROJECT_FILE)
iface.setActiveLayer(clean)
iface.zoomToActiveLayer()
print('Area threshold:', min_area, '| small compact (<%s and compact>=%s)' % (compact_drop_area, max_compactness))
print('Components kept:', kept, '| dropped:', dropped, '| of them small compact:', small_compact)
print('Clean layer:', cfg.SCULPT_CLEAN_PATH, '->', cfg.SCULPT_CLEAN_DISPLAY)
print('The layer is ready for editing: enable Toggle Editing and sculpt.')
import os
import json
import math
import importlib
import sculpt_config as cfg
importlib.reload(cfg)
cfg.adopt_current_project()
cfg.seed_templates()
os.makedirs(cfg.WORK_DIR, exist_ok=True)
from qgis.core import QgsProject, QgsVectorLayer, QgsRasterLayer, QgsVectorFileWriter, QgsCoordinateTransformContext, QgsGeometry, QgsPointXY, QgsFillSymbol, QgsFeature
from qgis.utils import iface
project = QgsProject.instance()

def remove_layer(name):
    for lyr in project.mapLayersByName(name):
        project.removeMapLayer(lyr.id())

def set_visible(layer, visible):
    if layer is None:
        return
    node = project.layerTreeRoot().findLayer(layer.id())
    if node is not None:
        node.setItemVisibilityChecked(bool(visible))

def sample_rgb(provider, x, y):
    vals = []
    for band in (1, 2, 3):
        v, ok = provider.sample(QgsPointXY(x, y), band)
        if not ok or v is None:
            return None
        vals.append(float(v))
    return vals

def color_dist(c1, c2):
    return math.sqrt(sum(((a - b) ** 2 for a, b in zip(c1, c2))))

def segment_contrast(p, nx, ny, provider, half_len, step_len):
    """Full contrast on a short segment: maximum RGB distance between ANY two points."""
    colors = []
    n_steps = int(round(2.0 * half_len / step_len))
    for k in range(n_steps + 1):
        t = -half_len + k * step_len
        c = sample_rgb(provider, p.x() + nx * t, p.y() + ny * t)
        if c is not None:
            colors.append(c)
    if len(colors) < 2:
        return 0.0
    mx = 0.0
    for i in range(len(colors)):
        for j in range(i + 1, len(colors)):
            d = color_dist(colors[i], colors[j])
            if d > mx:
                mx = d
    return mx

def hole_contrast(ring, provider, half_len, step_len):
    """Median local contrast over the hole boundary segments."""
    n = len(ring) - 1
    if n < 2:
        return 0.0
    step = max(1, n // 24)
    vals = []
    for i in range(0, n, step):
        a = ring[i]
        b = ring[i + 1]
        tx, ty = (b.x() - a.x(), b.y() - a.y())
        tl = math.hypot(tx, ty)
        if tl == 0:
            continue
        nx, ny = (-ty / tl, tx / tl)
        mid = QgsPointXY((a.x() + b.x()) * 0.5, (a.y() + b.y()) * 0.5)
        vals.append(segment_contrast(mid, nx, ny, provider, half_len, step_len))
    if not vals:
        return 0.0
    vals.sort()
    return vals[len(vals) // 2]

def filter_holes(geom, provider, threshold, half_len, step_len):
    if geom.isEmpty():
        return (geom, 0, 0)
    if geom.isMultipart():
        polys = geom.asMultiPolygon()
    else:
        polys = [geom.asPolygon()]
    filled = 0
    kept = 0
    new_polys = []
    for poly in polys:
        if not poly:
            continue
        ext = poly[0]
        kept_holes = []
        for hole in poly[1:]:
            c = hole_contrast(hole, provider, half_len, step_len)
            if c < threshold:
                filled += 1
                continue
            kept_holes.append(hole)
            kept += 1
        new_polys.append([ext] + kept_holes)
    if not new_polys:
        return (QgsGeometry(), filled, kept)
    return (QgsGeometry.fromMultiPolygonXY(new_polys), filled, kept)
src_path = cfg.SCULPT_CLEAN_PATH if os.path.exists(cfg.SCULPT_CLEAN_PATH) else cfg.SCULPT_BASE_PATH
if not os.path.exists(src_path):
    raise RuntimeError('sculpt_clean.gpkg / sculpt_base.gpkg not found — first run 03 and 03_5')
with open(cfg.RULES_PATH, 'r', encoding='utf-8') as f:
    rules = json.load(f)
simplify_tolerance = float(rules.get('simplify_tolerance', 0.7))
low_contrast_ratio = float(rules.get('low_contrast_ratio', 0.12))
smooth_iterations = int(rules.get('smooth_iterations', 2))
raster = None
for lyr in project.mapLayers().values():
    if isinstance(lyr, QgsRasterLayer) and lyr.name() == cfg.RASTER_NAME:
        raster = lyr
        break
if raster is None:
    for lyr in project.mapLayers().values():
        if isinstance(lyr, QgsRasterLayer) and lyr.bandCount() >= 3 and ('mask' not in lyr.name().lower()):
            raster = lyr
            break
if raster is None or raster.bandCount() < 3:
    raise RuntimeError('Source RGB raster map not found for contrast evaluation')
pixel_size = max(abs(raster.rasterUnitsPerPixelX()), abs(raster.rasterUnitsPerPixelY()), 1e-06)
half_len = 2.0 * pixel_size
step_len = 0.5 * pixel_size
threshold = low_contrast_ratio * math.sqrt(3.0) * 255.0
provider = raster.dataProvider()
remove_layer(cfg.SCULPT_REFINED_DISPLAY)
if os.path.exists(cfg.SCULPT_REFINED_PATH):
    os.remove(cfg.SCULPT_REFINED_PATH)
src_lyr = QgsVectorLayer(src_path, 'ref_src', 'ogr')
if not src_lyr.isValid():
    raise RuntimeError('Failed to open source: ' + src_path)
mem = QgsVectorLayer('MultiPolygon?crs=' + src_lyr.crs().authid(), 'ref_filtered', 'memory')
if not mem.isValid():
    raise RuntimeError('Failed to create the temporary layer')
total_filled = 0
total_kept = 0
kept_features = 0
for f in src_lyr.getFeatures():
    g, filled, kept = filter_holes(f.geometry(), provider, threshold, half_len, step_len)
    total_filled += filled
    total_kept += kept
    if g.isEmpty():
        continue
    try:
        g2 = g.simplify(simplify_tolerance)
        if g2 is not None and (not g2.isEmpty()):
            g = g2
    except Exception:
        pass
    try:
        g2 = g.smooth(smooth_iterations, 0.25)
        if g2 is not None and (not g2.isEmpty()):
            g = g2
    except Exception:
        pass
    try:
        if not g.isGeosValid():
            g2 = g.makeValid()
            if g2 is not None and (not g2.isEmpty()):
                g = g2
    except Exception:
        pass
    nf = QgsFeature(mem.fields())
    nf.setGeometry(g)
    mem.dataProvider().addFeature(nf)
    kept_features += 1
options = QgsVectorFileWriter.SaveVectorOptions()
options.driverName = 'GPKG'
options.layerName = 'ref_filtered'
options.fileEncoding = 'UTF-8'
res = QgsVectorFileWriter.writeAsVectorFormatV3(mem, cfg.SCULPT_REFINED_PATH, QgsCoordinateTransformContext(), options)
if res[0] != 0:
    raise RuntimeError('Failed to write sculpt_refined.gpkg: ' + str(res))
ref = QgsVectorLayer(cfg.SCULPT_REFINED_PATH, cfg.SCULPT_REFINED_DISPLAY, 'ogr')
if not ref.isValid():
    raise RuntimeError('Failed to open ' + cfg.SCULPT_REFINED_PATH)
try:
    sym = QgsFillSymbol.createSimple({'color': '0,220,255,70', 'outline_color': '255,120,0,255', 'outline_width': '0.3', 'style': 'solid'})
    ref.renderer().setSymbol(sym)
except Exception:
    pass
project.addMapLayer(ref)
for lyr in project.mapLayers().values():
    role = lyr.name()
    if role in (cfg.SCULPT_BASE_DISPLAY, cfg.SCULPT_CLEAN_DISPLAY, cfg.GOOD_DISPLAY, cfg.BAD_DISPLAY, 'luminance', 'mask_all'):
        set_visible(lyr, False)
set_visible(ref, True)
project.write(cfg.PROJECT_FILE)
iface.setActiveLayer(ref)
iface.zoomToActiveLayer()
print('3.6: simplify=%s smooth=%s | contrast threshold=%.1f (%.0f%% RGB max), segment ±%.1f px' % (simplify_tolerance, smooth_iterations, threshold, low_contrast_ratio * 100, half_len))
print('Holes filled (low contrast): %d | kept (high contrast): %d' % (total_filled, total_kept))
print('Features in 3.6:', kept_features, '| layer:', cfg.SCULPT_REFINED_PATH)
print('Ready for Toggle Editing.')
import os
import json
import math
import importlib
import sculpt_config as cfg
importlib.reload(cfg)
cfg.adopt_current_project()
from qgis.core import QgsProject, QgsVectorLayer, QgsRasterLayer, QgsPointXY, QgsVectorFileWriter, QgsCoordinateTransformContext, QgsGeometry, QgsFeature, QgsFillSymbol
from qgis.utils import iface
project = QgsProject.instance()
if not os.path.exists(cfg.SCULPT_REFINED_PATH):
    raise RuntimeError('sculpt_refined.gpkg not found — first run 03_6_refine_edges.py')
OUT_KEY = 'sculpt_autoclean'
OUT_NAME = '3.8 SCULPT autoclean'
OUT_PATH = os.path.join(cfg.WORK_DIR, 'sculpt_autoclean.gpkg')

def remove_layer(name):
    for lyr in project.mapLayersByName(name):
        project.removeMapLayer(lyr.id())

def set_visible(layer, visible):
    if layer is None:
        return
    node = project.layerTreeRoot().findLayer(layer.id())
    if node is not None:
        node.setItemVisibilityChecked(bool(visible))
pixel_size = 1.0
for lyr in project.mapLayers().values():
    if lyr.name() == cfg.RASTER_NAME:
        try:
            pixel_size = max(abs(lyr.rasterUnitsPerPixelX()), abs(lyr.rasterUnitsPerPixelY()))
        except Exception:
            pass
        break
closing_r = 0.0
opening_r = 1.0 * pixel_size
min_part_area = 40.0 * pixel_size * pixel_size
min_hole_area = 120.0 * pixel_size * pixel_size
simplify_tol = 1.2 * pixel_size
smooth_iterations = 2
smooth_offset = 0.3
raster = None
for lyr in project.mapLayers().values():
    if isinstance(lyr, QgsRasterLayer) and lyr.name() == cfg.RASTER_NAME:
        raster = lyr
        break
if raster is None:
    for lyr in project.mapLayers().values():
        if isinstance(lyr, QgsRasterLayer) and lyr.bandCount() >= 3 and ('mask' not in lyr.name().lower()):
            raster = lyr
            break
if raster is None or raster.bandCount() < 3:
    raise RuntimeError('Source RGB raster map not found for gradient checking')
provider = raster.dataProvider()
half_len = 2.0 * pixel_size
step_len = 0.5 * pixel_size
low_contrast_ratio = 0.12
try:
    with open(cfg.RULES_PATH, 'r', encoding='utf-8') as f:
        low_contrast_ratio = float(json.load(f).get('low_contrast_ratio', 0.12))
except Exception:
    pass
contrast_threshold = low_contrast_ratio * math.sqrt(3.0) * 255.0
added_min_lum = 60.0

def sample_rgb(x, y):
    vals = []
    for band in (1, 2, 3):
        v, ok = provider.sample(QgsPointXY(x, y), band)
        if not ok or v is None:
            return None
        vals.append(float(v))
    return vals

def color_dist(c1, c2):
    return math.sqrt(sum(((a - b) ** 2 for a, b in zip(c1, c2))))

def segment_contrast(p, nx, ny):
    """Maximum RGB jump on a short segment ±2 px."""
    colors = []
    n_steps = int(round(2.0 * half_len / step_len))
    for k in range(n_steps + 1):
        t = -half_len + k * step_len
        c = sample_rgb(p.x() + nx * t, p.y() + ny * t)
        if c is not None:
            colors.append(c)
    if len(colors) < 2:
        return 0.0
    mx = 0.0
    for i in range(len(colors)):
        for j in range(i + 1, len(colors)):
            d = color_dist(colors[i], colors[j])
            if d > mx:
                mx = d
    return mx

def hole_contrast(ring):
    """Median local contrast over the hole boundary segments."""
    n = len(ring) - 1
    if n < 2:
        return 0.0
    step = max(1, n // 24)
    vals = []
    for i in range(0, n, step):
        a = ring[i]
        b = ring[i + 1]
        tx, ty = (b.x() - a.x(), b.y() - a.y())
        tl = math.hypot(tx, ty)
        if tl == 0:
            continue
        nx, ny = (-ty / tl, tx / tl)
        mid = QgsPointXY((a.x() + b.x()) * 0.5, (a.y() + b.y()) * 0.5)
        vals.append(segment_contrast(mid, nx, ny))
    if not vals:
        return 0.0
    vals.sort()
    return vals[len(vals) // 2]

def polygon_area(ring):
    if not ring or len(ring) < 3:
        return 0.0
    return QgsGeometry.fromPolygonXY([ring]).area()

def extract_polygons(g):
    if g.isEmpty():
        return []
    if g.isMultipart():
        return g.asMultiPolygon()
    return [g.asPolygon()]

def count_holes(polys):
    return sum((max(0, len(p) - 1) for p in polys))

def point_lum(x, y):
    c = sample_rgb(x, y)
    if c is None:
        return None
    return sum(c) / 3.0

def strip_dark_added(g_new, g_base, stats):
    """Removes pieces added by simplify/smooth that landed on the dark background."""
    if g_base is None or g_base.isEmpty():
        return g_new
    try:
        added = g_new.difference(g_base)
    except Exception:
        return g_new
    if added.isEmpty():
        return g_new
    bad = []
    bad_area = 0.0
    for poly in extract_polygons(added):
        if not poly:
            continue
        part = QgsGeometry.fromPolygonXY(poly)
        if part.isEmpty():
            continue
        pos = part.pointOnSurface()
        if pos is None or pos.isEmpty():
            continue
        p = pos.asPoint()
        l = point_lum(p.x(), p.y())
        if l is not None and l < added_min_lum:
            bad.append(part)
            bad_area += part.area()
    if not bad:
        return g_new
    stats['dark_added_cut'] += len(bad)
    stats['dark_added_area'] += bad_area
    try:
        bad_union = QgsGeometry.unaryUnion(bad)
        fixed = g_new.difference(bad_union)
        if fixed is not None and (not fixed.isEmpty()):
            return fixed
    except Exception:
        pass
    return g_new

def clean_geometry(geom):
    stats = {'parts_cut': 0, 'holes_filled': 0, 'holes_kept_high': 0, 'dark_added_cut': 0, 'dark_added_area': 0.0}
    if geom.isEmpty():
        return (None, stats)
    g = geom
    try:
        if not g.isGeosValid():
            g2 = g.makeValid()
            if g2 is not None and (not g2.isEmpty()):
                g = g2
    except Exception:
        pass
    if closing_r > 0:
        try:
            g = g.buffer(closing_r, 6).buffer(-closing_r, 6)
        except Exception:
            pass
    if opening_r > 0:
        try:
            g = g.buffer(-opening_r, 6).buffer(opening_r, 6)
        except Exception:
            pass
    if g is None or g.isEmpty():
        return (None, stats)
    polys = extract_polygons(g)
    new_polys = []
    for poly in polys:
        if not poly:
            continue
        ext = poly[0]
        if polygon_area(ext) < min_part_area:
            stats['parts_cut'] += 1
            continue
        kept_holes = []
        for hole in poly[1:]:
            if polygon_area(hole) < min_hole_area:
                c = hole_contrast(hole)
                if c < contrast_threshold:
                    stats['holes_filled'] += 1
                    continue
                stats['holes_kept_high'] += 1
            kept_holes.append(hole)
        new_polys.append([ext] + kept_holes)
    if not new_polys:
        return (None, stats)
    g = QgsGeometry.fromMultiPolygonXY(new_polys)
    g_base = QgsGeometry(g)
    try:
        g2 = g.simplify(simplify_tol)
        if g2 is not None and (not g2.isEmpty()):
            g = g2
    except Exception:
        pass
    try:
        g2 = g.smooth(smooth_iterations, smooth_offset)
        if g2 is not None and (not g2.isEmpty()):
            g = g2
    except Exception:
        pass
    try:
        if not g.isGeosValid():
            g2 = g.makeValid()
            if g2 is not None and (not g2.isEmpty()):
                g = g2
    except Exception:
        pass
    g = strip_dark_added(g, g_base, stats)
    final_polys = []
    for poly in extract_polygons(g):
        if not poly:
            continue
        if polygon_area(poly[0]) < min_part_area:
            stats['parts_cut'] += 1
            continue
        final_polys.append(poly)
    if not final_polys:
        return (None, stats)
    g = QgsGeometry.fromMultiPolygonXY(final_polys)
    return (g, stats)
src = QgsVectorLayer(cfg.SCULPT_REFINED_PATH, 'ref_src', 'ogr')
if not src.isValid():
    raise RuntimeError('Failed to open source 3.6: ' + cfg.SCULPT_REFINED_PATH)
src_parts = 0
src_holes = 0
src_vertices = 0
for f in src.getFeatures():
    g = f.geometry()
    src_parts += len(extract_polygons(g))
    src_holes += count_holes(extract_polygons(g))
    try:
        src_vertices += g.constGet().nCoordinates()
    except Exception:
        pass
mem = QgsVectorLayer('MultiPolygon?crs=' + src.crs().authid(), OUT_KEY, 'memory')
if not mem.isValid():
    raise RuntimeError('Failed to create the temporary autoclean layer')
out_features = 0
parts_cut = 0
holes_filled = 0
holes_kept_high = 0
dark_added_cut = 0
dark_added_area = 0.0
out_parts = 0
out_holes = 0
out_vertices = 0
for f in src.getFeatures():
    g, st = clean_geometry(f.geometry())
    parts_cut += st['parts_cut']
    holes_filled += st['holes_filled']
    holes_kept_high += st['holes_kept_high']
    dark_added_cut += st['dark_added_cut']
    dark_added_area += st['dark_added_area']
    if g is None or g.isEmpty():
        continue
    nf = QgsFeature(mem.fields())
    nf.setGeometry(g)
    ok = mem.dataProvider().addFeature(nf)
    if not ok:
        continue
    out_features += 1
    polys = extract_polygons(g)
    out_parts += len(polys)
    out_holes += count_holes(polys)
    try:
        out_vertices += g.constGet().nCoordinates()
    except Exception:
        pass
if out_features == 0:
    raise RuntimeError('No geometries left after autoclean')
remove_layer(OUT_NAME)
if os.path.exists(OUT_PATH):
    try:
        os.remove(OUT_PATH)
    except Exception:
        raise RuntimeError('File is locked: ' + OUT_PATH + ' — close layer 3.8 in QGIS and retry')
options = QgsVectorFileWriter.SaveVectorOptions()
options.driverName = 'GPKG'
options.layerName = OUT_KEY
options.fileEncoding = 'UTF-8'
res = QgsVectorFileWriter.writeAsVectorFormatV3(mem, OUT_PATH, QgsCoordinateTransformContext(), options)
if res[0] != 0:
    raise RuntimeError('Failed to write sculpt_autoclean.gpkg: ' + str(res))
clean = QgsVectorLayer(OUT_PATH + '|layername=' + OUT_KEY, OUT_NAME, 'ogr')
if not clean.isValid():
    clean = QgsVectorLayer(OUT_PATH, OUT_NAME, 'ogr')
if not clean.isValid():
    raise RuntimeError('Failed to open sculpt_autoclean.gpkg')
try:
    sym = QgsFillSymbol.createSimple({'color': '0,220,160,80', 'outline_color': '255,80,0,255', 'outline_width': '0.3', 'style': 'solid'})
    clean.renderer().setSymbol(sym)
except Exception:
    pass
project.addMapLayer(clean)
for lyr in project.mapLayers().values():
    if lyr.name() in (cfg.SCULPT_REFINED_DISPLAY, cfg.SCULPT_BASE_DISPLAY, cfg.SCULPT_CLEAN_DISPLAY, 'GUIDE dense', 'GUIDE dense', cfg.GOOD_DISPLAY, cfg.BAD_DISPLAY, 'luminance', 'mask_all'):
        set_visible(lyr, False)
set_visible(clean, True)
project.write(cfg.PROJECT_FILE)
iface.setActiveLayer(clean)
iface.zoomToActiveLayer()
print('Autoclean 3.8 is ready:', OUT_PATH)
print('Parts: %d -> %d | holes: %d -> %d | vertices: %d -> %d' % (src_parts, out_parts, src_holes, out_holes, src_vertices, out_vertices))
print('Small parts dropped: %d | small holes filled (low contrast): %d | holes kept (high contrast): %d' % (parts_cut, holes_filled, holes_kept_high))
print('Contrast threshold: %.1f (%.0f%% RGB), segment ±%.1f px | closing=%s' % (contrast_threshold, low_contrast_ratio * 100, half_len, closing_r))
print('Dark additions cut from smoothing: %d pieces, %.0f px² (luminance threshold %.0f)' % (dark_added_cut, dark_added_area, added_min_lum))
print('Parameters (px): opening=%.2f min_part_area=%.1f min_hole_area=%.1f simplify=%.2f' % (opening_r, min_part_area, min_hole_area, simplify_tol))
print('Layer:', OUT_NAME)
