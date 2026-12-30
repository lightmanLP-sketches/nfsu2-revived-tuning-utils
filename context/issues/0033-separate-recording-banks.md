# ISSUE-0033 — Separate banks of recordings, switched before analysis; sort data properly

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / recordings / banks / sorting

## Complaint

> 2) добавь ишью, должна быть возможность делать отдельные банки записей, переключаться между ними перед анализом, и не анализировать все банки разом, а только один банк записей. нужно нормально сортировать данные в анализаторе. это таска.

## Context

The analyzer currently keeps one flat library of recordings: every saved recording is read at
startup, and `sel.ALL` is analyzed together. There is no way to separate recordings into
independent banks, switch the active bank before analysis, or keep other banks out of the
analysis, routes, leaderboards, charts and reports. Sorting of recordings/data in the
analyzer also needs a proper pass rather than relying on the current incidental ordering.

## Desired outcome

- Allow creating separate banks (libraries/sets) of recordings.
- Let the user switch between banks before analysis.
- Analyze only the active bank at a time; recordings in other banks must not feed routes,
  laps, comparisons, Claude data, exports or other analyzer results.
- Provide proper sorting of data in the analyzer.
- Include migration/selection behavior for existing recordings and regression tests for
  bank switching and sorting.
