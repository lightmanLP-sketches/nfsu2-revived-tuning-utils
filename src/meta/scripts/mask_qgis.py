# -*- coding: utf-8 -*-
"""
QGIS mask entry point.

Headless:
  python-qgis-ltr.bat mask_qgis.py C:/maps/4000.png [--work-dir DIR]

QGIS Python Console:
  MAP_PNG = r"C:/maps/4000.png"
  exec(open(r"C:/Users/lightmanLP/Desktop/road_pipeline_clean/mask_qgis.py", encoding="utf-8").read())
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.join(HERE, "pipeline")
if PIPE not in sys.path:
    sys.path.insert(0, PIPE)

import sculpt_config as cfg


def _parse_args(args):
    png = None
    work_dir = None
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--work-dir" and i + 1 < len(args):
            work_dir = args[i + 1]
            i += 2
        elif not a.startswith("-") and png is None:
            png = a
            i += 1
        else:
            i += 1
    return png, work_dir


def run_mask(png, work_dir=None):
    png = os.path.abspath(png)
    if not os.path.isfile(png):
        raise RuntimeError("PNG not found: " + png)
    stem = os.path.splitext(os.path.basename(png))[0]
    if not work_dir:
        work_dir = os.path.join(os.path.dirname(png), stem + "_probe")
    work_dir = os.path.abspath(work_dir)
    os.makedirs(work_dir, exist_ok=True)

    from qgis.core import (
        QgsApplication,
        QgsProject,
        QgsRasterLayer,
        QgsCoordinateReferenceSystem,
    )
    app = QgsApplication.instance()
    if app is None:
        app = QgsApplication([], False)
        app.initQgis()
    plugins = r"C:\Program Files\QGIS 3.44.16\apps\qgis-ltr\python\plugins"
    if os.path.isdir(plugins) and plugins not in sys.path:
        sys.path.append(plugins)
    try:
        import processing
    except Exception:
        pass
    try:
        from processing.core.Processing import Processing
        Processing.initialize()
    except Exception:
        pass

    import qgis.utils
    iface = getattr(qgis.utils, "iface", None)
    if iface is None or not hasattr(iface, "setActiveLayer"):
        class DummyIface:
            def setActiveLayer(self, *a, **k):
                pass
            def zoomToActiveLayer(self, *a, **k):
                pass
        qgis.utils.iface = DummyIface()

    cfg.set_work_dir(work_dir)
    cfg.seed_templates()

    project = QgsProject.instance()
    project.clear()
    rl = QgsRasterLayer(png, cfg.RASTER_NAME)
    if not rl.isValid():
        raise RuntimeError("Invalid raster: " + png)
    rl.setCrs(QgsCoordinateReferenceSystem(cfg.TARGET_CRS))
    project.addMapLayer(rl)
    project.setCrs(rl.crs())
    if not project.write(cfg.PROJECT_FILE):
        raise RuntimeError("Failed to write project: " + cfg.PROJECT_FILE)

    stage = os.path.join(PIPE, "mask_stage.py")
    code = compile(open(stage, encoding="utf-8").read(), stage, "exec")
    exec(code, {"__name__": "__main__", "__file__": stage})

    out = os.path.join(work_dir, "sculpt_autoclean.gpkg")
    if not os.path.isfile(out):
        raise RuntimeError("Mask stage did not produce: " + out)
    print("MASK OUTPUT:", out, flush=True)
    return out


def _main():
    if __name__ == "__main__":
        if "MAP_PNG" in globals() and globals()["MAP_PNG"]:
            png, wd = globals()["MAP_PNG"], globals().get("WORK_DIR")
        else:
            png, wd = _parse_args(sys.argv[1:])
        if not png:
            png = os.environ.get("QGIS_SCULPT_ORIGINAL_PNG")
        if not png:
            raise SystemExit("Usage: mask_qgis.py <map.png> [--work-dir DIR]")
        run_mask(png, wd)


_main()
