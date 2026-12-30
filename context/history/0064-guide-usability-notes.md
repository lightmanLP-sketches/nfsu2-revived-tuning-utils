# HIST-0064 — Guide usability notes from the developer walkthrough

- **Date:** 2026-12-30
- **Status:** implemented; usability notes folded into the local guides and Start & finish guide
- **Related:** HIST-0063 (interactive contextual guides), ISSUE-0031 (top bar layout)

Running record of things the developer did not know or found unclear in the analyzer,
collected while walking through the interface together. These notes are the basis for the
interactive guide content; keep them here, not in scratch files.

## Guide split

- **Global guide:** the basics needed on every recording — adding/choosing recordings,
  Route/Reference, where and how to cut (`Start & finish`, `Auto-crop`, `Start`),
  where the global `Laps`/`Runs counted` button is and how to exclude a lap or a whole
  recording. These are not tied to one screen.
- **Local per-page guides:** screen-specific explanations and actions, e.g. `Laps &
sections` (`Columns`, `Corners`, deltas, `Where the time goes`, why a run is
  `incomplete`), the detailed `Start & finish` / `Full vs Common` tour, `Head to head`,
  `Tune vs tune`. A page guide starts from the `Guide` button inside that page and/or its
  data trigger.

Do not turn the global guide into a page-by-page manual; do not repeat the global basics in
 every page guide.

## 1. Where are the recording cuts?

- The developer remembered that recordings can be cut somewhere, but did not know where.
- They are in the Analyzer top bar:
  - `✂ Start & finish…` — manual cut of the timed stretch: start/finish in metres, ±
    steps, time steps, `Set finish to match`, `Apply`. It changes the measured stretch,
    not the saved files.
  - `Auto-crop start and finish` — automatic start/finish cropping.
  - `Start: Common / Full` — how the beginning is handled when recordings open at
    different moments.
  - Summary `cropsum`: `automatic` or `set by hand: ...`.
- **Guide implication:** early on, point to the top bar and explain that Start & finish
  cuts the timed stretch, not the saved recording.

## 2. Main guide must include cutting and Route/Reference

- **Mandatory in the main guide:** tell the user the recording can be cut; at least show
  the `✂ Start & finish…` button and what it is for.
- **Emphasize Route and Reference** so the user understands why recordings/laps are or
  are not visible (route/cat filters, reference lap).
- The guide may require the user to actually click these controls.

## 3. Auto-crop vs Start Common/Full

- The guide should briefly explain in one sentence that these are different things:
  `Auto-crop start and finish` finds/crops start and finish automatically, while
  `Start: Common / Full` decides how different recording starts are aligned:
  `Common` trims the head to the common point, `Full` cuts nothing and waits for the
  later recording.
- The detailed difference belongs in a separate interactive tour on that page:
  cutting (`Start & finish` / `Auto-crop`) interactively, `Full` vs `Common`, and
  explicitly highlighting that they are different things.

## 4. Where is the table comparing every run, section and corner?

- `Laps & sections` tab → `Section by section`.
- Columns switch between `Sections` (length or the game's sectors) and `Corners`;
  `Value` switches between Time, Behind the fastest, Against reference, Average/Top/Lowest
  speed; `Rows` switches between Every lap/run, Best per recording, Best per tune,
  Best per car.
- Blue = best in the column, redder = worse; headings sort; cells have a hover tip with
  where/time.
- Below it, `Where the time goes` highlights the biggest loss per run with `▶ Watch`;
  `Time lost per section` is the bar-chart view.

## 5. How to use Laps & sections at all

- Purpose: see lap/run times and break them down by track pieces to find where time is
  lost.
- On a circuit the rows are laps; on a sprint they are runs.
- Start at the top table: each lap/run with time, gap or average speed; `Recordings`
  below lets you rename/delete files.
- For the main question use `Section by section`: rows = laps/runs, columns = sections or
  corners, cells = time (or behind fastest / speeds). Blue is best, redder is worse; click
  headings to sort.
- Practical flow: set `Value: Behind the fastest`, `Columns: Corners`, `Rows: Every lap`,
  find the reddest cell, then press `▶ Watch` in `Where the time goes` below.
- The interactive guide can demonstrate the deltas by requiring the user to change
  `Columns` themselves, for example to `Corners`, so they see how the differences between
  laps/corners appear in the table.
- `Time lost per section` is the bar-chart version; `Sector consistency` uses the game's
  own sectors (best, typical, spread, to gain).

## 6. Why did all leaderboard runs say `incomplete (X km)`?

- `incomplete` means the recording did not reach the route finish / did not cover the
  full route, so it has no full time or gap and is left out of best/typical calculations.
- On a sprint/point-to-point route the finish is one length for the route (saved/found
  finish, or finish set in `Start & finish`); shorter runs show `incomplete (distance)`.
- In the observed screenshot one run was complete (`2:43.01`, setting the route length)
  while others stopped at `7.26–7.38 km` (one at `1.25 km`), short of that finish.
- If unintended: check `Circuit mode` (should be sprint if it is a run), set
  `Finish at … km` / `✂ Start & finish…` to the real finish, or record the full route.
  The `1.25 km` test run cannot be full on that route.
- **Fast common finish for all runs:** type the shortest common distance into
  `Finish at … km` in the top bar (for the screenshot about `7.25 km`); it writes the same
  finish to every run of the route and recalculates immediately. `Auto` returns to the
  automatic finish; `✂ Start & finish…` can do the same on the map/speed line and shows
  which runs do not reach the point.
- **`Auto` behaviour:** after the walkthrough it was fixed (`Use common finish for auto
  sprint routes`). It still prefers a saved manual finish and uses the road end as a
  bound, but chooses the common finish from complete runs instead of treating a late
  impact as the finish. The old logic used a late impact with priority and 95% of the
  longest run, which could leave shorter normal runs incomplete.
- **If finishes still do not line up:** open `✂ Start & finish…` and compare the finish
  points, or enter the shortest common distance manually in `Finish at … km` and press
  Enter; `Auto` clears that manual finish and may bring the mismatch back, so set it
  manually again if needed. Runs that physically stop before the chosen finish remain
  `incomplete` — exclude those from calculations with `Runs`/`Laps` or record the full
  route.

## 7. How to quickly exclude a recording from calculations

- Click the **`Laps: … counted ▾`** (or **`Runs: … counted ▾`**) button at the top of any
  screen.
- In the popup, untick the checkbox next to the recording's name to leave the whole
  recording out of bests, averages and every screen; nothing is deleted and it can be
  counted again later.
- For a single lap/run, use the **`⊘`** next to it.
- Guide implication: show the `Laps`/`Runs` button as the one place to remove a bad lap or
  an entire recording from the analysis.
- **Mandatory in the main guide:** point to the accented **`Runs: … counted ▾`** /
  **`Laps: … counted ▾`** button in the dock — it is not obvious that this is where
  individual laps or whole recordings are excluded; show it and what opening it gives.

## 8. Head to head — interactive demonstration

A short action-led demonstration on the user's own laps, not a feature tour.

- **Trigger:** the page has at least two laps/runs; show once unless skipped; also
  available from the page's `Guide` button.
- **Step 1:** highlight the two lap selectors in the dock and `⇄`:
  “Here you pick any two laps/runs of one route; `⇄` swaps them and the colours/lines
  swap too.” Optionally require a real `⇄` click or a different lap pick; skipping is
  always allowed.
- **Step 2:** highlight the verdict card:
  “This is the answer: who is faster and by how much; below are the corners where they
  gained/lost and why (braking, throttle, line).”
- **Step 3:** highlight the speed/time-gap chart:
  “This line shows where the advantage changed between the two laps; hover the point to
  see when it happened.”
- **Step 4:** highlight `▶ Watch` on the biggest gain/loss:
  “Press `▶ Watch` to open Replay at that corner and see the reason.”
  Wait for the real click (or `Skip`), then finish the guide.
- The guide must be skippable at every step, remembered as done/skipped, and never
  auto-start again for this page; manual `Guide` stays available.

## 9. Global guide: “Also on this screen” and view levels

- `Tune vs tune` is already understandable; no separate local guide is needed for it yet.
- The main/global guide should show that pages have an **“Also on this screen”** bar at
  the bottom with extra sections/actions for that page, and that some sections can be
  hidden/shown via `Display`.
- It should also explain the **view levels** (`Simple`, `Detailed`, `Full`, `Custom`):
  they only choose which tabs/sections are shown, not which recordings/laps exist; the
  user can switch views without losing data.

## 10. Driving & car — how to use it

- It collects what the recordings say about the driver, nitrous, race starts, gearing and
  the car. Pin `Reference`/`Car` and select laps in the dock; hidden sections can be
  re-enabled with `Display`.
- **Guide focus:** this is a section guide, so show all sections. Put the main emphasis on
  **Technique**, **Gears & shifting**, and **Car & grip**, but also demonstrate
  `Nitrous use` and `Race starts` rather than hiding them behind a one-line mention.
- **Technique (focus):** table for every lap/run (throttle, braking, wheelspin, lock-ups,
  coasting, etc.). Red cells mark where the newest is clearly worse than the fastest; sort
  columns and hover for details. Use it to spot habits that cost time. Input detection and
  thresholds (`pedalOn`, `fullAt`, etc.) are explained below the table and live in
  Settings.
- **Gears & shifting (focus):** pick a car (uses every recording of that car); see engine
  torque/power curve, pull in each gear, shift recommendations (`Shift at`, `Lands at`,
  how it was worked out, what you actually shift at, advice) and gearing/limit speeds.
  Good for choosing shift points and checking gearing.
- **Car & grip (focus):** handling balance, grip circle per lap and suspension behaviour.
- **Nitrous use:** bursts, time on nitrous and speed gained per lap/run; expand `Every
  burst` to show each one.
- **Race starts:** launch analysis when recordings carry start data; show what it says
  and what it can be used for.

## 11. Tuning — not just “who tuned what”

- Tuning is more than a tune list: it is an experimental tune diary and lab for the
  recordings of the current route.
- Every recording/tune episode is shown newest first with the car data the game reported
  (power, torque, gearing, parts, Dyno sliders, Dyno slot), what changed since the one
  before, whether it got faster, and a note field.
- `What each change did` compares each tune against the previous one best-vs-best by
  sections/corners; `Time trend` shows best and typical time per recording; `Tunes tried`
  lists tunes by fastest typical time; `Setup advice` gives experimental suggestions;
  `Tune planner` simulates Dyno sliders for engine/gears/brakes before applying in game.
- It also has `Performance tests` (0–100/braking found automatically) and, with a loaded
  save, editing the tune in the save file.
- **Guide emphasis:** give `Setup advice` the main spotlight — explain what it recommends,
  what each suggestion is based on, that it is experimental and must be checked with a new
  recording. Give the tune **diff** almost equal weight: `Changed` (what changed since the
  previous recording), `What each change did` and the better/worse comparison, so the user
  sees what a setup change actually did. Also prominently show the tune **simulation**
  (`Tune planner`): moving Dyno sliders previews what the engine, gears and brakes become
  before changing anything in the game. The rest of Tuning can be introduced around them.
