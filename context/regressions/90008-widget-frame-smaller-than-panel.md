# REG-90008 — Arrange overlays drew a frame smaller than the Blackbox panel

- **Status:** fix in place, to be confirmed on the site
- **Area:** blackbox / widget target
- **Source:** `src/blackbox/targets/widget/index.ts`, `src/common/widget-api.ts`
- **Guard:** `src/meta/tests/targets.test.ts` — "Blackbox widget is a small interactive overlay that opens the session analyzer in a host modal"
- **Related:** [REG-0077](0077-blackbox-widget-still-self-pinned.md)

## What was seen

On a player's screenshot (24 December, before REG-0077's fix) the green frame met the panel at its
top and right edges and was too short at the left (about 3%) and the bottom (about 20%).

## Cause

The panel was marked with `data-widget-interactive`. The widget guide says the site measures such an
element again when its `hidden`, `style` or `class` changes. The panel also grows by itself: the
fonts arrive, the stats line and the ticks fill in. So the site can hold a box from before that.
The same box is the clickable area, so the lowest row could miss clicks.

## Fix

`observeInteractive(panel)`, which the guide describes as following size changes, and one more
measurement when the fonts are ready. The attribute stays as the fallback for a host without it.

## Not known

The guide does not say how the anchors (TL, TR, BL, BR, C) and the measured box work together. The
overlay's iframe covers the whole stage, so the panel stays where its CSS puts it and the site has to
move the frame. If an anchor is still off, the page's own code for Arrange overlays is needed.
