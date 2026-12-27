# REG-0087 - Free theme frames, backing and borderless diverged from stacked

- **Area:** live telemetry / free layout, themes, frames, backing, borderless
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` (theme frame, backing and borderless CSS/source assertions)

## Symptom

Free layout had duplicated theme frame rules that did not match the stacked live
themes (wrong radii, borders, shadows and hardcoded alpha), so the same theme looked
different in stacked and free layouts. Backing used a hardcoded canvas radius and only
worked in some layouts, while borderless left the backing plate or border width behind,
so toggling borderless could still show a frame.

## Fix

- Free layout keeps its own theme rule sets but uses the stacked live theme frame
  values for border, radius, background and shadow/glow (ug has no border and 10px
  radius; map 24px ring; min 4px blur; retro 6px glow; digi 0px corner brackets; claude
  14px soft shadow).
- Theme backgrounds that used hardcoded alpha now use `var(--bxl-alpha)`.
- Backing works in both layouts: free pieces use `--bxl-plate` in their single CSS
  frame; stacked/widget canvas backing uses the active theme radius from
  `frameRadius(ctx.theme())`; free layout no longer draws a canvas backing plate.
- Borderless removes the frame completely: border 0, no background/background-image, no
  shadow, no backdrop-filter and no canvas backing, in both stacked and free layouts.
- Verified with a 52-state visual matrix (all widgets, stacked/free, backing min/max,
  see-through min/max) and theme/borderless screenshots; 0 issues.
