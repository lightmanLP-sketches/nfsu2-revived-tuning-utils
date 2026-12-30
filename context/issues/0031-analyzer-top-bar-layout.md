# ISSUE-0031 — Analyzer top bar wraps badly because of long route names and buttons

- **Kind:** issue
- **Source:** developer
- **Status:** open
- **Area:** analyzer / top bar / layout / visual

## Complaint

Developer:

> вот эта панелька расползается. растащи на две строки нормально

> слишком кучно и все слева алайнуто

> там была буква v где разделить....

## Context

The analyzer top bar (`Route` + `Rename`, `Car`, `Circuit mode`, `Auto-crop start and finish`,
`Start`, `Finish at` + `Auto`, `✂ Start & finish…`, status) is visibly unstable.

- Long route names (for example `Palmont free roam (9 files)`) and the number of buttons push
  the bar into unwanted wrapping.
- Previous layout attempts either crowded everything at the left or spread controls across
  the full width with large dead gaps.
- The developer marked a vertical split (`V`) between `Rename` and `Car`, crossed out the
  dead gaps, and pointed the remaining compact groups to the right edge.
- The panel should be made visually sound by Claude; this issue is left open for that work.
