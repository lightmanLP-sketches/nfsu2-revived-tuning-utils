# Road outline pipeline

Single working pipeline, two entry points:

- `mask_qgis.py` — QGIS/QGIS-Python entry: builds the trusted road mask from one PNG.
- `run_pipeline.py` — system-Python entry: rays, outline, road classes and final SVG/vector.

Implementation lives in `pipeline/`:

- `mask_stage.py` — QGIS mask chain (build, filter, edge refinement, autoclean).
- `ray_walker.py` — pixel rays along the original image.
- `outline_mask.py` — adaptive outline mask v3.
- `roads_vector.py` — road classes + centerline/width stroke vector.
- `sculpt_config.py`, `templates/` — mask settings.

The mask, classes and paths are built only from the current PNG. Never reuse a mask from another image or tile.

## Usage

```bash
# 1. Mask (QGIS Python)
python-qgis-ltr.bat mask_qgis.py C:/maps/4000.png

# 2. System stages; default work dir is <PNG folder>/<stem>_probe
python run_pipeline.py --image C:/maps/4000.png --stage ray
python run_pipeline.py --image C:/maps/4000.png --stage outline
# or both: --stage all
# rebuild final vector from existing v3 mask and rays: --stage final
```

Final files in the work directory:

- `road_outline_final.svg` — colored road strokes (`white`, `gray`, `dark`)
- `road_outline_final.gpkg`, `road_outline_final.geojson` — LineString features with `road_class`, `width`, `length_px`
- `road_outline_final_preview.png` — preview

Intermediate outputs: `sculpt_autoclean.gpkg`, `gray_ray_centerlines.geojson`, `outline_union_v3_mask.png`, `road_outline_final_classes.png`.
