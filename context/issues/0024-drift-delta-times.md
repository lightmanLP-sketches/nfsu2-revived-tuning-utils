# ISSUE-0024 — Drift delta times / delta behaviour for drift

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** drift / delta times / live telemetry / free roam

## Complaint

> лап статистика для дрифта (в том числе в фри роаме) (возможно так же подстроить дельты под дрифт, надо подумать) (на три задачи разбей)

This is task 3 of 3 for drift support: think through and adapt delta times for drift. The other two tasks are [ISSUE-0022](0022-drift-session-and-lap-tracking.md) and [ISSUE-0023](0023-drift-statistics-analyzer.md).

## Context

Codepaths for deltas currently assume a time-based race lap (`RaceTracker`) or a timed free-roam stretch (`RoamTracker`). Neither has drift-specific behaviour, and `DeltaTracker` treats anything whose `race.kind` is not `none`/`roam` and is not `state.roam` as a race. Official Drift Events may have scoring by points (`context/game-docs/snapshots/2026-12-21/feeds.txt`: tourney scoring `time` or `points`) and free-roam Drift mode is not a timed race at all. Comparing a drift run by elapsed time to the finish line can say little about drift performance.

## Desired outcome

Decide and implement how delta times should behave for drift: whether to use time-based deltas on drift tracks, compare banked score/progress instead, compare only matching drift segments/checkpoints, or suppress delta where a time delta is misleading. Cover official drift tracks, drift events with heats/laps, and free-roam Drift mode, and keep normal race and free-roam stretch deltas unchanged. Coordinate with ISSUE-0022's run/lap boundaries and ISSUE-0023's score model.
