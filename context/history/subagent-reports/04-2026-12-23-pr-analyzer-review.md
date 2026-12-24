# 04 — pr-analyzer-review

- Subagent: `pr-analyzer-review`
- Completed: `2026-12-23T15:08:03.017Z`
- Source order: 4

---

Read-only review of `git diff c5606b4..pr/blackbox-5.2`; no files edited. `npm run typecheck` passes; `npm test` has 1 failure (below).

**Findings**

- **Major (perf)** `src/analyzer/car-info.ts:126-154,232` — `takeCarInfos` calls `infoAtRow` for every row; the new `slidersAtRow`/`upgradesAtRow` each scan all `Object.keys(c)` (three full column scans per row). On a 36k-row take with hundreds of columns this is tens of millions of checks per load. Precompute slider/upgrade columns once and only inspect snapshot rows. Tests: `analyzer-dyno-card` uses a 60-row fixture; no large/row-count guard.

- **Major (correctness)** `src/analyzer/features/dyno-cards.ts:47-61,74-84`, `src/analyzer/screens/tuning.ts:291` — Tuning buttons pass `x.base.id`; `run(id)` returns the base recording, so `DynoCards.text/canvas` build from `run.info` (first snapshot) and `before()` matches `entry.base === run` (recording-level). For a recording covering multiple tune snapshots, exporting/copying the second episode’s Dyno card gives the first tune and wrong comparison. `before()` also never matches episode view objects passed elsewhere. Tests cover `buildDynoCard` directly only.

- **Major (XSS/untrusted sheet)** `src/analyzer/screens/results.ts:106-113,176-190` — `titleOf(sheet, pair)` interpolates `sheet.mode`/`sheet.track` from dropped race sheet files; `addStory` passes that title raw into `h3` (shell concatenates HTML). `sheetCard` escapes the same title, so this path was missed. Tests check cleaned field values, not rendered HTML.

- **Minor (null edge)** `src/analyzer/analysis/setup-evidence.ts:164-167` — `nitrous.slice(...).findIndex(left => left <= 0.01)` treats `null` (blank numeric cells) as `0`, reporting nitrous “runs out early” at start; `nitrous[end] / bottle` also coerces null to 0. Guard with `typeof ... === 'number'`. No nitrous test in `analyzer-setup-advice`.

- **Minor** `src/analyzer/analysis/tune-sliders.ts:37-38` — sparse slider arrays (missing numeric notch yields holes) make `entry.toFixed(2)` throw in `sliderValues`/Dyno card. Test fixtures are dense.

- **Minor (perf)** `src/analyzer/app/library.ts:136-138`, `src/analyzer/draw.ts:293` — `sectionAt()` calls `sections()` twice per map point; `sections()` recomputes shared window/cuts/allocates arrays each call. Precompute cuts once in `drawMap`. Correctness tests only.

- **Minor (visual)** `src/analyzer/draw.ts:250` — `mapRoad` calls `roadBand([ref()], ...)` even when `o.lap` is another lap, so maps showing a wider lap can draw its line outside the road. Tests cover `roadBand` directly, not non-reference map laps.

- **Test failure** `src/meta/tests/blackbox-themes.test.ts` (“Declutter outweighs...”): 240/241 pass; regex expects `), *\n` after the first `:is`, but `src/common/ui/panel.css:521` has a second `:is(...)` before the comma.
