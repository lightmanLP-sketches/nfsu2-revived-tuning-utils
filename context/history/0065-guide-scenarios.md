# HIST-0065 — Interactive guide scenarios

- **Date:** 2026-12-30
- **Status:** implemented; scenarios reflected in the analyzer local guides
- **Sources:** HIST-0063 (interactive guides), HIST-0064 (walkthrough usability notes)

Scenarios are split into **Global** (always-available basics, not tied to one page) and
**Local** (one screen). **G1–G4 are sections of one global guide**, not four separate
guides; they are listed separately only for review. Each scenario is skippable at every
step, remembered as done/skipped, and available manually from the `Guide` button;
auto-trigger only when its data condition is met.

## 0. Basis — the guided tour Claude proposed

- The existing guided tour proposed by Claude (`src/analyzer/ui/tour.ts`,
  `src/analyzer/help/tour-steps.ts`) is a good base: keep its card, highlight frame and
  `Next/Back/End tour` style.
- We will **expand** it with the scenarios below and **tweak** wording/steps where the
  walkthrough showed gaps (cutting, Route/Reference, `Laps/Runs counted`, view levels,
  `Also on this screen`, page details).
- Review order starts here and then goes through G1–G4 and L1–L5; the eventual guide can
  reuse or extend this tour engine rather than growing a separate manual.

## Global guide scenarios

### G1 — Route and Reference: why recordings/laps are visible or hidden

- **Scope:** global, available from any screen.
- **Goal:** make the user understand what filters the view, so "missing" recordings and
  laps make sense.
- **Needs data:** at least one recording loaded; ideally more than one route/car.
- **Steps:**
  1. Highlight `Route` in the top bar: this chooses the route; recordings of other routes
     are not shown on this screen. At most mention `Car` in passing as another filter; do
     not make it a separate emphasized step.
  2. Highlight `Reference` in the dock: it picks the lap that everything is compared
     against, or `None`; explain how it changes reference-based numbers. **Require a real
     interaction:** the user must open/change `Reference` (for example pick another lap or
     toggle away from `Auto`) and see the result; skipping remains available.
  3. Optional closing card: if a recording/lap seems missing, check `Route`, `Reference`
     and `Laps/Runs counted` first.
- **End state:** user knows where `Route` and `Reference` are and why a lap may be
  absent from the current screen.
- **Notes:** `Car` is only a passing mention, not a focus; mention `Auto` reference
  choice; do not go into per-page details.

### G2 — Cut the recording: `Start & finish`, `Auto-crop`, `Start`, common finish

- **Scope:** global short explanation; deep interactive tour is a separate local scenario
  (see L2).
- **Goal:** the user knows a recording can be cut and where the controls are.
- **Needs data:** at least one recording.
- **Interaction:** highlight only; no required action in this global guide.
- **Steps:**
  1. Highlight the top-bar controls: `✂ Start & finish…`, `Auto-crop start and finish`,
     `Start: Common / Full`, `Finish at … km` + `Auto`, and the `automatic` /
     `set by hand` summary.
  2. Say in one sentence: `✂ Start & finish…` cuts the measured stretch, not the saved
     file; `Auto-crop` finds start/finish automatically; `Start: Common / Full` decides
     how different recording starts align — these are different things.
  3. If the user has multiple runs: explain the common finish case — enter the shortest
     common distance in `Finish at … km`, and that `Auto` returns to automatic finish.
  4. Mention that runs stopping before the finish stay `incomplete`; link to `Laps &
     sections` for the table explanation.
- **End state:** user can find and use the cut controls; knows which control is not a
  cut (`Start: Common/Full` is alignment).
- **Notes:** do not repeat the whole detailed Full-vs-Common tour here.

### G3 — Exclude a lap or a recording from calculations (`Laps`/`Runs counted`)

- **Scope:** global; the button is in the dock on every screen.
- **Goal:** make the accented `Runs: … counted ▾` / `Laps: … counted ▾` button
  discoverable and explain global vs local choice.
- **Needs data:** at least one complete lap/run.
- **Steps:**
  1. Highlight the accented `Laps/Runs counted` button in the dock: this is where laps or
     whole recordings are excluded from bests, averages and every screen.
  2. Require the user to open it. Show the popup: checkbox next to a recording excludes
     the whole recording; `⊘` excludes one lap/run; nothing is deleted and it can be
     restored.
  3. On screens with `Show here` (Corners, Replay, Charts, Driving): explain clicking a
     chip only shows/hides it on this screen, while `⊘` is the global exclusion.
  4. Close the popup; optionally return a previously excluded lap.
- **End state:** user knows where to remove a bad lap or a whole recording and that it is
  global, not per-screen.
- **Notes:** mandatory in the main guide.

### G4 — View levels, `Display`, and “Also on this screen”

- **Scope:** global.
- **Order in the global guide:** `Display` and `Also on this screen` come with the normal
  screen orientation; the **view levels** (`Simple`/`Detailed`/`Full`/`Custom`) are shown
  later, closer to the end of the global guide, when the user already knows the screens.
- **Goal:** explain how screens and sections are hidden/shown without changing data.
- **Steps:**
  1. Highlight the preset/view selector (`Simple`, `Detailed`, `Full`, `Custom`): they
     only choose which tabs/screens are visible; recordings and laps never change.
  2. Highlight `Display` in the dock: it toggles sections on the current screen; hidden
     sections wait in the bottom bar and can be restored.
  3. Scroll to the bottom and highlight `Also on this screen`: extra sections/actions
     belonging to this page.
  4. Mention `Settings` has view presets and custom screen selection.
- **End state:** user knows the UI can be simplified or expanded without losing data.

## Local page scenarios

### L1 — Laps & sections: find where time goes

- **Scope:** page `Laps & sections`.
- **Trigger:** enough complete laps/runs for a table; manually available via `Guide`.
- **Goal:** user learns to read the section/corner breakdown and spot losses.
- **Steps:**
  1. Highlight the top table (`Lap`/`Run`, time, gap/speed): this lists every lap/run on
     the route; `Recordings` below renames/deletes files (not the analysis exclusion —
     that is the `Laps/Runs` button).
  2. Highlight `Section by section`. Require the user to change `Columns` to `Corners`
     and `Value` to `Behind the fastest` (or `Time`), `Rows: Every lap`: now the deltas
     between corners are visible; blue is best, redder is worse.
  3. Explain `Where the time goes` below: the biggest loss per run with `▶ Watch`.
  4. Require a `▶ Watch` click (or show the button); finish.
  5. Mention `Time lost per section` is the chart version and `Sector consistency` uses
     the game's own sectors.
- **Extra note inside the page guide:** if a run says `incomplete (X km)`, explain it did
  not reach the route finish; check `Finish at … km` / `Start & finish…` or exclude it via
  `Runs`; a shorter recording cannot be made complete.
- **End state:** user can set up the section table and open the slow spot in Replay.

### L2 — Start & finish: detailed interactive tour

- **Scope:** top-bar / `Start & finish…` page tour.
- **Trigger:** available from `Guide` near the top bar or from the `Start & finish…`
  dialog; data trigger when multiple runs disagree on finish / there is a manual crop.
- **Goal:** distinguish and demonstrate how cutting works.
- **Steps:**
  1. Open `✂ Start & finish…`. Explain start/finish in metres, `±` steps, time steps,
     `Set finish to match`, `Apply`; the file itself is not changed.
  2. Require the user to move a cut or set a finish, show how the measured time updates.
  3. Return to top bar: `Auto-crop start and finish` finds/crops automatically; highlight
     its checkbox.
  4. Show `Start: Common / Full` separately: `Common` trims the head to where all
     recordings are present, `Full` cuts nothing and waits for the later recording.
     Explicitly state: this is **not** the same thing as `Auto-crop`.
  5. Finish with the manual common-finish fallback: type the shortest common distance in
     `Finish at … km`; `Auto` clears a manual finish.
- **End state:** user can cut a lap manually or automatically and understands what
  `Common/Full` changes.

### L3 — Head to head: compare two laps corner by corner

- **Scope:** page `Head to head`.
- **Trigger:** at least two laps/runs (auto once; manual `Guide` always).
- **Goal:** user learns to compare two laps and jump to the reason.
- **Steps:**
  1. Highlight the two selects in the dock and `⇄`: pick any two laps/runs of this route;
     swapping changes colours/lines, not the meaning. Optionally require a real `⇄` click
     or a different lap pick.
  2. Highlight the verdict card: who is faster, by how much, and the corners where they
     gained/lost and why (braking, throttle, line).
  3. Highlight the speed/time-gap chart: the line shows where the advantage changed;
     hover to see when.
  4. Highlight `▶ Watch` on the biggest gain/loss: require the click to open Replay at
     that corner; finish.
- **End state:** user can pick two laps, read the verdict and open a slow/fast corner in
  Replay.
- **Notes:** `Tune vs tune` already understandable; no local guide needed yet.

### L4 — Driving & car: technique, gears, grip (and the rest)

- **Scope:** page `Driving & car`; full-section guide, not just one block.
- **Trigger:** when there is at least one complete lap/run; manual `Guide`.
- **Goal:** show how the user actually drives and what the car does, focusing on
  Technique, Gears & shifting, Car & grip, while also showing Nitrous use and Race starts.
- **Steps:** start with the focus blocks, then the secondary ones:
  1. `Technique`: table for every lap/run; red cells = newest clearly worse than fastest;
     sort/hover; input detection and thresholds (`pedalOn`, `fullAt`, Settings). Use it
     to find habits that cost time.
  2. `Gears & shifting`: pick the car (uses all its recordings); show engine torque/power
     curve, pull in each gear, shift advice (`Shift at`, `Lands at`, how worked out, your
     shift point, times seen, advice), gearing/limit speeds.
  3. `Car & grip`: handling balance, grip circle per lap, suspension behavior.
  4. `Nitrous use`: bursts, time on nitrous, speed gained; expand `Every burst`.
  5. `Race starts`: launch analysis when the recording has start data; what it says and
     what it is for.
- **End state:** user knows where to diagnose driving habits, shift points/gearing and
  grip, plus the two secondary blocks.

### L5 — Tuning: advice, diff, and simulation

- **Scope:** page `Tuning`; experimental tune diary/lab.
- **Trigger:** recordings with car data or a loaded save; manual `Guide`.
- **Goal:** emphasize `Setup advice`, the tune diff, and `Tune planner`; introduce the
  rest around them.
- **Steps:**
  1. Highlight `Setup advice`: what it recommends, what each suggestion is based on; it
     is experimental and must be checked with a new recording.
  2. Highlight the tune **diff**: `Changed` since previous recording, `What each change
     did` (best-vs-best by sections/corners), and better/worse metrics; require opening a
     recording/diff or the effects table.
  3. Highlight `Tune planner`: moving Dyno sliders previews engine, gears and brakes
     before changing the game; require a slider move / show the result.
  4. Briefly introduce the remaining blocks: `Time trend`, `Tunes tried`, `Performance
     tests` (0–100/braking), and save editing when a save is loaded.
- **End state:** user sees where to get setup advice, what a tune change did, and can
  simulate a tune before applying it.

## Review order

0. Basis — existing guided tour from Claude: expand and adjust
1. G1 Route and Reference
2. G2 Cut the recording
3. G3 Laps/Runs counted exclusion
4. G4 Views / Display / Also on this screen
5. L1 Laps & sections
6. L2 Start & finish detailed tour
7. L3 Head to head
8. L4 Driving & car
9. L5 Tuning

## Implementation (prototype)

- The global guide is the expanded `TOUR_STEPS` (18 steps, G1–G4 blocks inside it;
  view levels near the end). Steps with `action` wait for a real interaction and can
  still be skipped.
- Local guides live in `src/analyzer/help/local-guides.ts` (`laps`, `start-finish`,
  `versus`, `driving`, `tuning`) and reuse the same step card. They offer once when
  their data is ready, stay available from the page `Guide` button (and the
  `Start & finish` dialog), and remember `done`/`skipped` in `S.guides`.
- `S.guidesOff` is the global automatic-offer switch in Help & guide; manual buttons
  and the global tour still work. A guide opened from `Start & finish` lives in the
  dialog's top layer so its card is visible, and advancing closes the dialog when the
  next step is outside it.
- Covered by `src/meta/tests/analyzer-tour.test.ts` plus browser smoke checks of the
  global action gates and the L1/L2/L3/L4 flows.
