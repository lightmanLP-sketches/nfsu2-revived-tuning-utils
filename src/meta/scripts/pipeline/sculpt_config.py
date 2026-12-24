# -*- coding: utf-8 -*-
import os

PIPE_DIR = os.path.dirname(os.path.abspath(__file__))
TEMPLATES_DIR = os.path.join(PIPE_DIR, "templates")
DEFAULT_RULES_PATH = os.path.join(TEMPLATES_DIR, "rules.json")
MASK_EXPR_TEMPLATE_PATH = os.path.join(TEMPLATES_DIR, "mask_expression.txt")

RASTER_NAME = "map"
TARGET_CRS = "EPSG:3857"
GOOD_DISPLAY = "1 GOOD points"
BAD_DISPLAY = "2 BAD points"
SCULPT_BASE_DISPLAY = "3 SCULPT base"
SCULPT_CLEAN_KEY = "sculpt_clean"
SCULPT_CLEAN_DISPLAY = "3.5 SCULPT clean"
SCULPT_REFINED_DISPLAY = "3.6 SCULPT refined"

WORK_DIR = os.path.join(PIPE_DIR, "work")
PROJECT_FILE = ""
RULES_PATH = ""
LUM_RASTER_PATH = ""
MASK_RASTER_PATH = ""
MASK_POLY_PATH = ""
SCULPT_BASE_PATH = ""
SCULPT_CLEAN_PATH = ""
SCULPT_REFINED_PATH = ""


def set_work_dir(work_dir):
    global WORK_DIR, PROJECT_FILE, RULES_PATH
    global LUM_RASTER_PATH, MASK_RASTER_PATH, MASK_POLY_PATH
    global SCULPT_BASE_PATH, SCULPT_CLEAN_PATH, SCULPT_REFINED_PATH
    WORK_DIR = os.path.abspath(work_dir)
    os.makedirs(WORK_DIR, exist_ok=True)
    PROJECT_FILE = os.path.join(WORK_DIR, "pipeline.qgz")
    RULES_PATH = os.path.join(WORK_DIR, "rules.json")
    LUM_RASTER_PATH = os.path.join(WORK_DIR, "luminance.tif")
    MASK_RASTER_PATH = os.path.join(WORK_DIR, "mask_all.tif")
    MASK_POLY_PATH = os.path.join(WORK_DIR, "mask_poly.gpkg")
    SCULPT_BASE_PATH = os.path.join(WORK_DIR, "sculpt_base.gpkg")
    SCULPT_CLEAN_PATH = os.path.join(WORK_DIR, "sculpt_clean.gpkg")
    SCULPT_REFINED_PATH = os.path.join(WORK_DIR, "sculpt_refined.gpkg")
    return WORK_DIR


def seed_templates():
    import shutil
    if not os.path.exists(RULES_PATH) and os.path.exists(DEFAULT_RULES_PATH):
        shutil.copy2(DEFAULT_RULES_PATH, RULES_PATH)
    return RULES_PATH


def adopt_current_project():
    from qgis.core import QgsProject
    fname = QgsProject.instance().fileName()
    if not fname:
        raise RuntimeError("Project is not saved.")
    return set_work_dir(os.path.dirname(fname))
