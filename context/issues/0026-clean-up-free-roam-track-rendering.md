# ISSUE-0026 — Clean up free-roam track rendering (holes and odd shapes)

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / replay / tracks / city streets / rendering

## Complaint

> подчистить вид треков. видно было на рендерах в трейлере у нас, что некоторые фри роам треки с дырками и странно себя чувствуют. у нас в проекте есть скрипты по достаточно точной зачистке с техникой попиксельного луча и совмещений других. её стоит указать тут, возможно она поможет

## Context

Trailer renders showed some free-roam track/city-street views with holes and odd geometry.

Current free-roam map geometry comes from the game's road network:

- `src/meta/scripts/game_tracks.py` extracts roads and joints (`RoutesFreeRoam.bin`) into `GAME_MAPS`/`game-tracks-data.ts`.
- `src/analyzer/replay/game-tracks.ts` exposes `RoadPoint`, `StreetNetwork`, `streetNetwork(track)`; `street-piece.ts` cuts side-street strips around the driven road (`cutStreets` with grid, BFS reach, crossing/median/gap filtering and straight lane ends); `track-centre.ts` and `road.ts` use them for replay/corners. Constants in `street-piece.ts` (38/14/110/4.5/22/12 m, etc.) are display heuristics, so gaps/holes or odd strips may come from the network data, the street cut, clipping or stale caches.

Existing cleanup scripts in the project that may help (`src/meta/scripts/README.md`):

- `src/meta/scripts/mask_qgis.py` (QGIS entry) and `src/meta/scripts/run_pipeline.py` (system entry) — road-outline pipeline with stages in `src/meta/scripts/pipeline/`.
- `pipeline/mask_stage.py` — QGIS mask chain: build, filter, edge refinement, autoclean.
- `pipeline/ray_walker.py` — pixel rays on the original image (not the outline): 1 px/0.5 px steps, brightness-edge search, adaptive threshold against drifting onto gray/dark shortcuts, stops when luminance drops ahead; constant-mask hints only for seeds/coverage.
- `pipeline/outline_mask.py` — adaptive outline mask v3.
- `pipeline/roads_vector.py` — road classes + centerline/width stroke vector (watershed/contours, component/hole thresholds, SVG/GPKG/GeoJSON export).
- `pipeline/sculpt_config.py` and `pipeline/templates/` — mask configuration/templates.
- `src/meta/scripts/extract-live-maps.py` — downloads/decodes game `TRACKMAP<key>.BIN` textures into PNG (bright route extraction, `--raw` for full map).

## Desired outcome

Find where the holes/odd geometry appear (in-game/free-roam `TRACKMAP` textures, generated city-street network, or replay street strips), then clean the rendering so free-roam tracks are continuous and geometrically sensible. Consider reusing or adapting the existing pixel-ray/outline cleanup pipeline where raster map cleanup is the right tool, and fix/cull the vector road/joint or strip logic where the problem is in `game_tracks.py`/`street-piece.ts`. Cover all free-roam cities (Bayview 4000, Olympic City 5002, Rockport 6001, Palmont 7001) and add regression checks/screenshots for representative tracks.

## Conclusion (2026-12-29)

The holes and odd shapes came from the cut and from drawing the pieces, not from the game's data (HIST-0059):

- dark slivers between lanes: every lane was a shape of its own in another colour than the road, cut at its own place. One colour and gaps under 1.5 m closed;
- blocks and steps at crossings: the ends of the cut streets. There are none now;
- discs in wide streets: short pieces of a wide band were taken for a closed ring.

The road network is vector data out of the game's files and is right, so the pixel-ray scripts had nothing to repair: they make outlines out of pictures. Looked at on made-up drives through the
busiest streets of all four cities and on the one real recording (`dataset/tests/telemetry.csv`).


## Reopened (2026-12-30)

> каты действительно теперь хорошо затухают. это правда. ровно обрезать это всё еще было бы улучшением.
> и да, карта всё еще дырявая, на абсолютно глобальных не привязанных к конкретным данным рендерах, по этому мы не будем закрывать ишью. укажи ему город, методику и пусть чинит.

The fade fix is accepted, and a clean exact cut remains a possible later improvement, but the
map itself is still holey on global renders that are not tied to a specific recording/drive.
Do not close this issue. Claude: fix the holes on the **global city render**; the reported
city is **Rockport**. Use the existing cleanup methodology/scripts (pixel-ray/outline
pipeline under `src/meta/scripts/pipeline/`, with global map renders rather than a single
driven street slice), and check the other cities' global renders too.
