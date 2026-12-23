# REG-0025 — Collapsed menu sections kept full heading spacing

- **Status:** fixed
- **Area:** blackbox / menus layout
- **Source:** src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "collapsed menu sections are only their text row"

## What regressed

A folded section (`details.bxm-sec:not([open])`, e.g. the recorder menu's SHOW heading) still carried the open-section padding and the heading's top/bottom margins, so the closed row was several lines tall instead of fitting just its text.

Closed sections now drop their section padding and summary margins, and keep only a small vertical padding around the summary line. The same rule covers the Live menu sections.
