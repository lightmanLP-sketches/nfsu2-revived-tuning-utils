# ISSUE-0010 — Review the context given to Claude for analyzer reviews (game values and game systems)

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** analyzer / Claude reviews / game values / game systems context

## Complaint

> we should review context that we provide for claude reviews with analyzer. on the game values and general game systems information

## What to review

Review the context the project provides when Claude reviews or analyses with the analyzer, covering the game values and general game systems information it contains:

- Are game values tied to their verified sources (game docs/snapshots, lifted game code, the game's own language/tuning descriptions, feed contract) instead of being presented as game facts when they are analyzer heuristics?
- Does the context cover the general game systems that affect a review (tuning/Dyno sliders and parts, gearbox/final drive, handling balance, brakes, nitrous, hydraulics, race modes/rules where relevant)?
- Does it clearly separate what is measured from telemetry, what comes from game files/docs, and what is analyzer or race-practice policy?
- Are gaps, uncertain items and scope limits stated so Claude does not invent values or attribute unsupported behavior to the game?

The audit should cover both the context loaded for reviews/verification and the data/prompt context used by the analyzer's Ask Claude flow (`src/analyzer/claude.ts` and its brief), so the same standards apply everywhere.

Related: ISSUE-0003 (analyzer invented calculations not game-grounded), `context/history/0026-analyzer-v5-game-verification.md`, and the game-docs snapshots.

## Desired outcome

Audit the context against the game sources and update or replace inaccurate, missing or ambiguous game-value and game-system information. Keep analyzer heuristics explicitly labelled and sourced where they remain.

## Documentation notes (appended 2026-12-27)

- `context/game-docs/README.md`: docs snapshots are versioned (`llms.txt`, `feeds.txt`, `widgets.txt`), current snapshot 2026-12-21; only public site docs are stored, game JS/HTML is not copied. `feeds.txt` is the feed-contract reference for units/fields.
- `context/history/0013-analyzer-game-verification.md`: v4.2 checklist separates feed-layer claims verified against `feeds.txt` from original game-code facts and analyzer heuristics (`[~]`). Records coordinate/unit conventions (`F-*`), car-info facts (`C-*`), performance/balance estimators (`P-*`), route geometry/crossing/sprint heuristics (`R-*`), map/route naming and map storage (`M-*`), plus the caveat that `YAW_G=0.82` is not directly from game source.
- `context/history/0026-analyzer-v5-game-verification.md`: v5 audit records verified/corrected game values: feed surface enum; `wheels.hotBrakes` zeroes `brakeTemp`/`brakeGlow`; `wheels.brakeTorque` is tune brake balance not measured force; slider identity uses full precision; `power = torque * rpm / 9.5493043 kW` and 745.7 W/hp; game sectors are 1-based and `valid` means clean lap; suspension wording; heuristics must not be called game claims. Its third check adds Dyno slider values, road width, tune planner formulas, tire slip thresholds and lists what remains unknown (handling changes, automatic-gearbox rpm reachability, slider granularity, peaks, online balance cap, standstill Dyno test).
- `context/history/0015-dyno-slider-findings.md`: reported sliders `(byte - 100) / 100` convert to in-game Dyno values `default + slider * span` between least/most per car/part; generated `game-tuning-data.ts`; checked on 240SX photos; torque-column sum preserved; gear speeds at red line; swapped Brake Bias labels; downforce does not change drag; checks/tests listed.
- `context/history/0016-track-outline-findings.md`: feed `route` is a centre line (up to 256 points, >=25 m spacing, same frame as `pos`), no width; `Routes*.bin` chunk `0x34121` has left/right widths (`+0x14/+0x16`, 1/256 m); `Paths*.bin` chunk `0x3414D` barriers; surfaces do not mean off-road; sector lines placed by crossings; 26 maps in generated `game-tracks-data.ts`; added maps' widths partly unverified; used by map/corners/ideal line.
- `context/history/0025-subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md`: line-level audit of analyzer claims: qualitative game tuning tips (springs, shocks, sway bars, downforce, tyre grip, brake bias, final drive, steering ratio, ride height, nitrous, gear ratios) versus analyzer numeric thresholds/directions; cites the game language lines.
- `src/analyzer/claude.ts`: current Ask Claude prompt/data includes route summary, car/tune facts, best possible, corners, starts, consistency, setup advice, events, online races, setup notes and traces; rules require every claim to be based on DATA, distinguish measured/inferred/unknown, label arcade rules of thumb, and answer in the request language.
- `resources/user_manual/chapters/09-export.html`: manual text says Claude is told to base claims on data with distances/units, separate driving from tune, state what it cannot know, and answer in the user's language.
- `context/history/0040-blackbox-5.4.1-pr-review.md`: records Ask Claude receiving real Dyno slider values and race-start table; snapshot-aware optional car-data wording aligned; setup advice check question.
- Review-related history is spread across `context/history/INDEX.md` entries (`0001-analyzer-code-review-2026-12-14.md`, `0002-analyzer-refactor.md`, `0003-analyzer-start-alignment.md`, `0036-analyzer-deduplication.md`, `0026-analyzer-v5-game-verification.md`, PR review notes) and has no single Claude-review context contract.
- Gap: the docs hold verified game values and explicit heuristic labels across verification notes, but there is no single reviewed inventory/contract stating what context is provided to Claude for reviews, which claims are game-sourced vs heuristic, and which gaps remain; review and consolidate before changing Claude-facing context.

## Conclusion (2026-12-28)

The game's side of what Claude is told now lives in one file, `src/analyzer/features/game-sheet.ts`, in three parts
that Claude gets under those headings: **from the game** (each statement names the record in this repository that
shows it), **from the analyzer** (its own reading, not to be presented as the game's), and **not known**. A test
fails when a statement's record is missing.

Found and put right in the audit:

- "reported brake torque per wheel" went along as a measured force; it is the tune's brake balance
- the tips' directions were only implied; now it says what the game's tips cover, and that they have no figures
- missing: slider steps, the automatic gearbox, tire curve and grip limit, hydraulics, online limits, kerbs and
  tracks laid as grass; all are in with their records
- Claude was told to look the game up; it is now also told to use this sheet before its own memory and never to
  state a number for the game that is not in the data
- new per recording: automatic gearbox and its shift revs, online race; race starts with ratings and what was seen

The records in `context/` stay the longer source; the sheet is their short form for the reader who asks.
