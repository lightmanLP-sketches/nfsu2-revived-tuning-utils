# ISSUE-0019 — Replay: draw a real cut-out piece of the Bayview street map for free roam

- **Kind:** task
- **Source:** user
- **Status:** fixed
- **Area:** analyzer / replay / Bayview free roam / road map graph

## Request

User (2026-12-29):

> докинь её в репу в миск, допиши ишью, что мы будем отображать кусок с реальной
> карты. для этого мы её ровно порежем. мы будем использовать там граф, который я так
> понимаю уже построен? по этому графу мы будем понимать, что мы на перекрестке. на
> перекрестке будем аккуратно выбирать пути уже наружу и подрезать их, оставляя
> внутренние контуры каждого поворота.

Current replay draws only the driven road band (from START to FINISH) and no city
streets around it. For Bayview free roam we want a properly cut piece of the real
Bayview street map, not the whole city and not just the driven ribbon.

## Fixture

Real Bayview free roam take added under `dataset/misc/`:

- `dataset/misc/Free roam - COROLLA 2026-12-28_08-28-30.zip`

## Design direction

1. Use the already-built road network graph for Bayview from the game's
   `RoutesFreeRoam.bin` (`Streets` in `src/meta/scripts/roam_gates.py` currently parses
   roads, joints and links for gates; it must be reused/exported for the analyzer or an
   equivalent runtime graph built from the shipped road data).
2. Find intersections from the graph (nodes where roads join / branches split) instead
   of guessing from pixels.
3. Cut the map cleanly around the driven/selected area:
   - at each intersection, select the outgoing paths with care;
   - trim those paths outwards at a chosen distance;
   - keep the inner contours of every turn (do not cut through the turn interior or
     leave dangling/misaligned stubs).
4. Render that cut-out as the replay map background for Bayview free roam, together
   with the driven road band and cars; free roam track `4000` is already on the Bayview
   map (`GAME_MAPS` first entry), so the graph/map geometry must line up with it.
5. Performance: this is replay rendering under ISSUE-0018 — precompute/cache the sliced
   graph per recording/reference and do not add heavy per-frame work.
6. Keep existing outline/road-band behavior for other maps and race tracks; only
   Bayview free roam (where the map is known and real) gets the real map piece.

## Open questions

- Whether to export the `Streets` graph from `roam_gates.py` into generated data, or
  derive the runtime cut directly from the existing `GAME_MAPS`/game road geometry;
  the cut must use the game's real road widths/geometry and joint connectivity.
- Exact trim distance around the route and how turns/roundabouts/dual carriageways are
  counted as one intersection.

## Done (2026-12-29)

The replay of a free roam drive shows the streets that lead off the one driven, paler than the road itself, in all four
cities and not only in Bayview (HIST-0050). Tick "City streets" next to the cameras, on by default.

**The open questions.** The graph is exported: `game_tracks.py` writes the joints of each city's free roam next to the
road geometry that was already there (36 KB for four cities); points, widths and curves are the same the road band
uses, so both line up. The cut is worked out at run time in `src/analyzer/replay/street-piece.ts`:

- from every place where the drive touches a road, the joints are followed outwards, so all turns of a crossing come
  along whole and keep their inner contours; a roundabout or two carriageways count as one crossing by themselves;
- a street goes on 38 m from the road driven, and at least 14 m after the crossing; it never runs into the next one;
- its lanes end on one straight line;
- the other carriageway (up to 12 m of median) belongs to the road; a bridge 4.5 m above or below does not;
- outside Bayview the graph often joins roads across open ground of a crossing which it does not describe. A street
  behind such a gap is left out: it would float.

**Performance.** Worked out once per reference lap (11 to 40 ms for 1 to 2 km of driving) and part of the ground layer
of ISSUE-0018. Processor slowed down 4 times: 60 frames/s on the whole track, 55 with Follow, 56 with Chase. Race tracks
are unchanged, compared pixel by pixel.

**Checked with** the real Bayview drive `dataset/tests/telemetry.csv` and made-up drives along the road data of all
four cities. The fixture above is an LFS object that was not available where this was made, and no real recordings
exist from the other three cities yet.

Guards: `src/meta/tests/analyzer-street-piece.test.ts`.
