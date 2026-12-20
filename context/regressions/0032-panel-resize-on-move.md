# REG-0032 — Dragged panel resized; bare stats widened the three-button row

- **Status:** fixed
- **Area:** blackbox / panel layout and movement
- **Source:** src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "a dragged panel keeps its width and the bare row stays tight with three buttons"

## What regressed

A fixed panel with `width: auto` / `width: fit-content` is shrink-to-fit when it has
`left` set and `right: auto`. Dragging it near the right viewport edge made the browser
squeeze it to the available width; moving left let it grow again. Both the normal and
shrink-while-recording layouts now use `width: max-content` so movement only changes
`left`/`top`.

The bare layout was a wrapping flex row. With three visible buttons (no Live telemetry)
the adjacent stats item contributed to the flex container's intrinsic width, leaving a
wide blank tail; on a narrow clamp the row could also shrink unevenly. It is now a
two-column grid (`auto minmax(0, 1fr)`), with stats/auto/car spanning both columns, so
the first line fits the head plus its buttons tightly and the stats line wraps below
without changing the panel width.
