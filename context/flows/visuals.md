---
name: visuals
description: Changes to any UI or UI-related.
---

# Visual changes flow

Used when a change touches anything visual: live overlay widgets, menus, analyzer
screens, reports, converter, landing page, widget targets or extension UI.

```warmup
laws: {
  "action": "add",
  "items": [
    {
      "kind": "law",
      "text": "The agent may run browser visual checks (Playwright, live feed harnesses, screenshots, showing a screenshot to the user) on its own at any time, without waiting for all details or user permission."
    },
    {
      "kind": "law",
      "text": "Do not require or prompt a full final screenshot pass early during development. Once the user has explained all details and is ready to commit, capture the final batch covering every affected target and every state the feature implies, show it to the user, and commit after acceptance; screenshots and live testing are expensive."
    }
  ]
}
```

## 1. Developing and testing

1. `npm run typecheck` and `npm test`.
2. `npm run build` for every affected target (overlay script/extension, analyzer, converter,
   landing, widgets).
3. Test the built result in a real browser with Python Playwright + Firefox; do not
   download browsers or use Node Playwright unless there is a concrete reason. Run these
   checks as you see fit; taking a screenshot or showing one to the user is allowed when
   it helps, but a full final pass is not required yet.
   - Always load the site's own styles (and fonts/page wrapper) when rendering the UI:
     for widgets use the site's Widget Playground
     (`https://nfsu2.xyz/widgets-playground.html`), which runs the real
     `/widget-sandbox.html` iframe with the site's styles, instead of a bare HTML page.
     See [`context/game-docs/widget-playground.md`](../game-docs/widget-playground.md)
     for the tested Playwright flow, controls and caveats.
     For overlay/menu/analyzer checks, apply the site stylesheet or load the real site
     page rather than an unstyled local page, so screenshots match the site.
4. When you do test states, consider:
   - defaults/automatic and overridden settings;
   - each look/theme and unit system;
   - open/closed/hidden panels, menus collapsed and expanded;
   - small and large layouts, narrow and wide viewports, clipping/overflow limits;
   - before and after the change when behavior changed.
5. When a change touches settings or controls, verify that changing a setting actually
   changes the visual output to the expected state — not just that the input keeps the
   value. Prefer a programmatic check where possible (canvas pixels/zone boundaries,
   computed styles, DOM state) in addition to screenshots.

## 2. Final visual pass, show the user, then commit

1. Once the user has explained all details and is ready to commit, capture the final
   screenshots in one batch: every affected target (userscript, extension, widget,
   analyzer, landing, converter — whichever the feature touches) and every state the
   feature implies (defaults, overrides, looks/themes, units, open/closed, layouts,
   sizes, before/after). If any shared/common code changed (shared modules, styles, bridge,
   settings, feed), include all targets, not just the ones that look affected. Save them
   under `.tmp/visuals/` (git-ignored; never commit them) with descriptive names that
   state target and state.
2. Inspect each screenshot yourself for clipping, overlap, missing text, wrong colors,
   broken states and visual regressions against the expected design.
3. Show the screenshots to the user (`show_to_user`) with a short note per state: what it
   is and what changed. Include the live preview/menu/overlay and any affected surfaces.
4. Wait for the user's acceptance. Fix anything they reject and re-run only the affected
   screenshots — but if any shared/common code changed (shared modules, styles, bridge,
   settings, feed), re-run every target and every state to catch surprise regressions.
5. After acceptance, update the manual source when user-facing UI/settings changed, run
   the final `npm run typecheck`, `npm test` and affected build, then commit.
6. Do not leave screenshot scripts or images in tracked files; scratch drivers live in
   `.tmp/` (git-ignored).

## 3. Live overlay backing checks (developer request)

Whenever a change touches live overlay layout, background, backing or sizing, run these
checks against the built userscript/extension/widgets:

- Every small widget and every full layout (all widgets) must be checked.
- Check both stacked and free layouts.
- Check with Backing at maximum and at minimum (and with See-through extremes).
- Check for double frames, double backgrounds, or backing that is not applied at all.
- Check the sizes of the windows/parts (no inherited stacked width blowing up free
  pieces, no clipping or overflow, correct resize behavior).
- Compare affected states before/after and check each affected target; show the final
  batch to the user and wait for acceptance before committing.
