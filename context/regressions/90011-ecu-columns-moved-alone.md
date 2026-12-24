# REG-90011 — A moved ECU or turbo column left the other columns where they were

- **Status:** fixed
- **Area:** analyzer / Tuning, tune planner
- **Source:** `src/analyzer/screens/tune-planner.ts`, `src/analyzer/analysis/torque-columns.ts`
- **Guard:** `src/meta/tests/analyzer-torque-columns.test.ts`

## What was wrong

In the game the nine columns of a screen have a fixed total: lower one and others rise. The planner
moved only the one that was dragged. The engine curve already took the difference off all nine alike, but
the graph and the list "Set in the game" showed a setting the game's Dyno cannot be put in.

## Fix

`moveColumn` follows the game's own routine step by step, checked against it on random moves. A drag
counts as one move from where it began, so dragging back undoes it.
