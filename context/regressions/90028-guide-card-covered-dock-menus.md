# REG-90028 — Guide card covered dock menus

- **Status:** fixed
- **Area:** analyzer / guides, dock menus
- **Source:** `src/analyzer/ui/tour.ts`, `src/analyzer/help/tour-steps.ts`, `src/analyzer/help/local-guides.ts`
- **Guard:** `src/meta/tests/analyzer-tour.test.ts` ("guide cards keep clear of open dock menus and the frame goes behind them"); originally browser smoke of the global Display/Count steps and the local Incomplete runs step

## What regressed

The guide card for dock controls was placed below the control, over the open Display and Laps/Runs counted menus. In the local Laps guide the Incomplete runs card also covered the count menu choices.

## Fix

Dock menu steps ask for side placement; the card goes left of the control when there is room, otherwise to the far side. While a dock popup is open, any step targeting the dock also prefers side placement instead of below.
