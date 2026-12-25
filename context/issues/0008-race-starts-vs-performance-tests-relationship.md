# ISSUE-0008 — Evaluate the relationship and usefulness of race starts, performance tests and common/full segments

- **Source:** developer
- **Status:** open
- **Area:** analyzer / race starts vs performance tests vs common/full segments

## Complaint

Evaluate the relationship and usefulness of race starts, performance tests and
common/full segments relative to each other, and consider revisiting how they relate.

Commit #10 adds **race starts side by side** (`analysis/race-start.ts`,
`features/race-starts.ts`, `screens/race-starts.ts`, the Start section on
`Driving & car`), while the analyzer already has **Performance tests**
(`features/performance.ts`, shown on Tuning) and the existing **Common / Full**
start-selection semantics (`syncStarts`/`clamp`/`shared` in `routes.ts`). Decide what
their intended relationship is, whether each is still needed in its current form, and
whether their roles/UI/model should change.

## Current overlap and differences

### Race starts vs Performance tests

- **Performance tests** (existing) find any standing-start acceleration in every
  recording: `0–100`/`0–60`, `100–200`/`60–120`, `0–200`/`0–120`, `400 m`/`¼ mile`, and
  braking tests. They are shown on **Tuning**, flag NOS/slope, and use speed thresholds
  (start when speed crosses 0.5 m/s or the lower speed), not the race clock. They work
  on raw runs and do not include driver inputs/gears/wheelspin/hits or a start chart.
- **Race starts** (new in #10) find starts from `race_time_s` switching from `<= 0` to
  `> 0` while the car is standing (`speed_mps < 0.5`). They measure 50 m, 100 m and a
  target speed (`100 km/h`/`60 mph`), throttle delay, revs at go, wheelspin, shifts up,
  nitrous use, hits, and an 8 s speed curve; they produce a best + newest table, a chart,
  help entries, and an Ask Claude table. Shown on **Driving & car** as an experimental
  Start section.
- Both integrate speed over time to get distance/time of a standing start, with
  different thresholds/stop rules (`raceStarts` stops on gap > 0.5 s, reset, start > 30 s,
  only returns starts reaching 50 m; `perfRun` has its own `bad()` checks, braking and
  traps). This similarity can drift unless the relationship is defined.

### Race starts vs Common / Full

- **Common / Full** controls the drawn/selected start of the shared comparison stretch
  (`syncStarts`/`clamp`; `shared(segs)` is the common measurement range; Common cuts the
  head and tail to where all selected recordings have data; Full keeps the earlier head
  but still ends at the common/shortest tail or finish).
- **Race starts** reads raw `run.c` via `curRouteRuns` (through `race_time_s`/`time_s`)
  and does not use `Segment`, `shared()` or `clamp()`, so changing Common/Full does not
  change race-start numbers. **Performance tests** likewise operate on raw runs
  (`run.perfFrom`/`perfTo`).
- Decide whether that independence is intentional (per-recording race-event measurement)
  or whether these views should respect the shared comparison window/filter selection.

## Questions to settle

1. Are **Performance tests** and **Race starts** both needed as separate features, or
   should one cover the other (for example, one start section with views/filters, or
   race starts feeding the standing-start portion of Performance tests)?
2. If both stay, should they share one standing-start measurement helper and thresholds
   (distance/time integration, standing threshold, event/impact handling, gap/reset
   stop rules), while each keeps only its own presentation and extra fields?
3. What is the role of race starts on a route with multiple recordings/tunes: per-run
   race starts, selected recordings only, or the shared Common/Full comparison stretch?
4. Should Common/Full remain only a lap/segment comparison setting and explicitly not
   affect race starts/performance tests, or should it filter them too?
5. Which feature is the primary user entry point (Driving & car Start vs Tuning
   Performance tests), and should help/Ask Claude/UI wording explain the difference?

## Desired outcome

Record a decision on the roles, necessity and overlap of the three concepts; either
merge/share the duplicated start measurement and UX, or keep them separate with explicit
boundaries, labels and regression tests covering their relationship.
