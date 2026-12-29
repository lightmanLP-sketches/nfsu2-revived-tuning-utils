# ISSUE-0021 — Lap times in free roam

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** delta times / free roam / laps / live telemetry / analyzer

## Complaint

> лап таймы в фри роаме

## Context

Free roam currently has only stretch timing (`src/delta/roam/RoamTracker.ts`, `RoamStore.ts`): fixed gates cut the streets into stretches, each stretch keeps a best/newest drive, and the big delta is a running sum over stretches since the last reset. There is no lap concept.

`context/history/0046-free-roam-delta.md` explicitly records that whole loops were left out: "Whole loops as laps: the gates would allow it (the same gate again, the same way), nobody asked for it yet." Free roam also has no game lap counter or route key like races, and `RoamTracker` ends a run on a stop of more than 3 s, a reset/jump, a car change, a race or turning back through the same gate — a completed loop is currently just another stretch.

## Desired outcome

Add lap times in free roam: recognise a closed loop as a lap and store its time, best/newest and history, with live lap delta and lap-time display where appropriate.

Decisions to settle before implementing: how a free-roam lap is defined (the same fixed gate crossed again in the same direction, a user-picked start/finish line, or a specific circuit per city), how direction/car/city split lap records, what counts as a clean lap (stops, resets, turns, wrong-way or detour handling), how lap boundaries interact with the existing stretch timing and total delta, and where saved free-roam laps appear (delta store/list, live overlay, analyzer/recording metadata). Keep existing stretch timing and saved stretch records working.
