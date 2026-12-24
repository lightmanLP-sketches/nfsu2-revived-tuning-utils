# -*- coding: utf-8 -*-
"""
System-Python pipeline entry point.

QGIS mask stage first:
  python-qgis-ltr.bat mask_qgis.py C:/maps/4000.png

Then:
  python run_pipeline.py --image C:/maps/4000.png --stage ray
  python run_pipeline.py --image C:/maps/4000.png --stage outline
  python run_pipeline.py --image C:/maps/4000.png --stage all
  python run_pipeline.py --image C:/maps/4000.png --work-dir DIR --stage final
"""
import argparse
import os
import subprocess
import sys
import time

import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_QGIS_BIN = r"C:\Program Files\QGIS 3.44.16\bin"

STAGE_SCRIPTS = {
    "ray": ["pipeline/ray_walker.py"],
    "outline": ["pipeline/outline_mask.py", "pipeline/roads_vector.py"],
    "final": ["pipeline/roads_vector.py"],
}

KEY_OUTPUTS = (
    "sculpt_autoclean.gpkg",
    "gray_ray_centerlines.geojson",
    "centerline_mask.tif",
    "outline_union_v3_mask.png",
    "road_outline_final_classes.png",
    "road_outline_final.gpkg",
    "road_outline_final.geojson",
    "road_outline_final.svg",
    "road_outline_final_preview.png",
)


def parse_args():
    p = argparse.ArgumentParser(description="Road outline pipeline")
    p.add_argument("--image", required=True)
    p.add_argument("--work-dir", default=None)
    p.add_argument("--stage", default="all", choices=["all", "ray", "outline", "final"])
    p.add_argument("--qgis-bin", default=DEFAULT_QGIS_BIN)
    p.add_argument("--continue-on-error", action="store_true")
    return p.parse_args()


def check_prereqs(stage, work_dir):
    if stage == "ray" and not os.path.isfile(os.path.join(work_dir, "sculpt_autoclean.gpkg")):
        raise SystemExit("Missing sculpt_autoclean.gpkg. Run mask_qgis.py first.")
    if stage in ("outline", "final") and not os.path.isfile(
            os.path.join(work_dir, "gray_ray_centerlines.geojson")):
        raise SystemExit("Missing gray_ray_centerlines.geojson. Run --stage ray first.")
    if stage == "final" and not os.path.isfile(
            os.path.join(work_dir, "outline_union_v3_mask.png")):
        raise SystemExit("Missing outline_union_v3_mask.png. Run --stage outline once.")


def main():
    args = parse_args()
    image = os.path.abspath(args.image)
    if not os.path.isfile(image):
        raise SystemExit("Source image not found: " + image)
    img = cv2.imread(image, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit("cv2 cannot read image: " + image)
    H, W = img.shape[:2]
    work_dir = args.work_dir or os.path.join(
        os.path.dirname(image),
        os.path.splitext(os.path.basename(image))[0] + "_probe",
    )
    work_dir = os.path.abspath(work_dir)
    os.makedirs(work_dir, exist_ok=True)

    env = os.environ.copy()
    env.update({
        "QGIS_SCULPT_PROBE_DIR": work_dir,
        "QGIS_SCULPT_ORIGINAL_PNG": image,
        "QGIS_SCULPT_QGIS_BIN": os.path.abspath(args.qgis_bin),
        "QGIS_SCULPT_W": str(W),
        "QGIS_SCULPT_H": str(H),
    })

    stages = ["ray", "outline"] if args.stage == "all" else [args.stage]
    print(f"image={image} ({W}x{H})\nwork_dir={work_dir}\nstages={stages}")
    t_all = time.time()
    for stage in stages:
        check_prereqs(stage, work_dir)
        for rel in STAGE_SCRIPTS[stage]:
            script = os.path.join(HERE, *rel.split("/"))
            if not os.path.isfile(script):
                raise SystemExit("Script not found: " + script)
            print(f"\n=== [{stage}] {rel} ===", flush=True)
            t0 = time.time()
            rc = subprocess.call([sys.executable, "-u", script], env=env)
            print(f"--- {rel}: exit={rc}, {time.time()-t0:.1f}s ---", flush=True)
            if rc != 0 and not args.continue_on_error:
                raise SystemExit(f"Stage failed: {rel} (exit {rc})")

    print(f"\nDone in {time.time()-t_all:.1f}s\nKey outputs:")
    for name in KEY_OUTPUTS:
        p = os.path.join(work_dir, name)
        print(("  OK  " if os.path.isfile(p) else "  --  ") + p)


if __name__ == "__main__":
    main()
