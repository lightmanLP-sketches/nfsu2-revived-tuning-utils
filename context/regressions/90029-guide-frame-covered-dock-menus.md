# REG-90029 — Guide highlight frame covered dock menus

- **Status:** fixed
- **Area:** analyzer / guides, highlight frame
- **Source:** `src/analyzer/ui/tour.ts`
- **Guard:** `src/meta/tests/analyzer-tour.test.ts` ("guide cards keep clear of open dock menus and the frame goes behind them"); originally browser smoke of an open Count menu during the global guide

## What regressed

The guide highlight frame and its dimming shadow sat above the dock's stacking context, so an open Count or Display menu appeared under the frame, including between steps when the menu stayed open.

## Fix

The frame drops below the dock stacking context while any `.pop` popup is open, and click placement re-checks popup state; the guide card remains above the dock.
