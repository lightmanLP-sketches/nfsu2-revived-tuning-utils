# ISSUE-0023 — Drift statistics in the analyzer (including free roam)

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** drift / analyzer / statistics / free roam

## Complaint

> лап статистика для дрифта (в том числе в фри роаме) (возможно так же подстроить дельты под дрифт, надо подумать) (на три задачи разбей)

This is task 2 of 3 for drift support: show drift lap/run statistics in the analyzer. The other two tasks are [ISSUE-0022](0022-drift-session-and-lap-tracking.md) and [ISSUE-0024](0024-drift-delta-times.md).

## Context

The analyzer currently analyzes timed laps/runs: lap times, corners, balance, slip, replay, tunes and groups (`src/analyzer/model.ts`, `screens/`, `stats.ts`, `groups.ts`). It has no drift-specific screens or aggregations, and free-roam drift recordings have no drift zones/laps to compare. Slip channels (`slip_deg`, `wheel_slip_lat_*`, `wheel_slip_long_*`) already feed balance/grip metrics, and `race.driftScore` is recorded, but drift state, multiplier, pending/lost points and best combo are not.

## Desired outcome

Add drift statistics for recorded sessions, both official Drift Events and free-roam Drift mode: per-run/per-lap score (banked and total), best combo, multiplier use, lost vs banked points, drift time/distance/share, speed and slip-angle ranges, transitions/links and comparisons across runs, tunes and cars. Surface them in the analyzer without breaking normal race analysis, and make clear which numbers come from the game's drift score and which are derived from measured motion. Depends on the run/lap boundaries and recorded fields from ISSUE-0022.
