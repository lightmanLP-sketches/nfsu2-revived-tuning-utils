# ISSUE-0022 — Drift session and lap tracking (official events and free roam)

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** drift / recordings / laps / free roam / telemetry

## Complaint

> лап статистика для дрифта (в том числе в фри роаме) (возможно так же подстроить дельты под дрифт, надо подумать) (на три задачи разбей)

This is task 1 of 3 for drift support: define and capture drift runs/laps and the game's drift events. The other two tasks are [ISSUE-0023](0023-drift-statistics-analyzer.md) and [ISSUE-0024](0024-drift-delta-times.md).

## Context

The game feed distinguishes official Drift Events (`race.kind === 'drift'`) from free-roam Drift mode (`car.drift.on === true`, handling `'original' | 'assisted' | 'drift'`), and exposes drift state in both (`context/game-docs/snapshots/2026-12-21/feeds.txt`, `widgets.txt`):

- `car.drift.on`, `car.drift.handling`;
- `race.driftScore` (banked points), `driftPending`, `driftMultiplier`, `driftState` (`counting`/`idle`/`banked`/`lost`), `driftBest`, `driftGain`;
- `car.slipAngle`, `wheels.slipLat`, `wheels.slipLong` for physical drift analysis.

Our Blackbox v1 format records `race.driftScore`, `slipAngle` and wheel slip channels, but not the rest of the drift feed fields (`context/formats/v1-blackbox.md`). The analyzer currently has no drift-specific session/lap model: `race.kind` is not used to switch analysis mode, and free-roam recordings have no drift-run boundaries.

## Desired outcome

Define what a drift run/lap is, capture the data needed to measure it, and detect its boundaries in both official Drift Events and free-roam Drift mode. Decide whether to extend the recording format with the missing drift fields (`driftPending`, `driftMultiplier`, `driftState`, `driftBest`, `driftGain`, `drift.on`, `drift.handling`) and how older recordings degrade gracefully. For free roam, decide how drift runs/laps are anchored (drift state transitions, fixed zones/laps, or user-selected stretches) and remember that drift runs can be scored by points rather than elapsed time. Keep race lap and free-roam stretch tracking intact.
