# ISSUE-0005 — Widget placement in Arrange overlays was only right at top-right; hotkey toast appeared in the widget

- **Source:** user
- **Status:** open (reopened: alignment still not solved)
- **Area:** blackbox / widget target placement, hotkey notice

## Complaint

Widget alignment in the Arrange overlays behaves strangely: only the top-right anchor
looks correct. After the first fix the developer reported that switching modes does not
make the widget follow the alignment anchor. The widget stays where it was; moving the
anchor moves it relative to its own position instead of moving it to the anchor.

With screenshots: in the game's **Arrange overlays** editor the preview box sits at a
different position than the actual Blackbox panel at anchors other than top-right (the
"NFSU2 Blackbox" box showing offsets `+37%, +28% · 100%` does not cover the panel below
it). Separately, the Blackbox widget shows the recorder's hotkey notice
`PRESS Y TO RECORD · ⚙ FOR OPTIONS · LIVE FOR TELEMETRY` pinned at the top-center of
the overlay.

Follow-up note: the hotkey notice in the widget is suspected to be related to the
placement/alignment failure.

## Reproduction

1. Install the built `lightmanlp.nfsu2-blackbox` widget in the game.
2. Open **Arrange overlays** and try the anchors other than top-right.
3. Observe the preview box vs the drawn panel, and the `PRESS Y TO RECORD …` notice on
   the overlay.

## Probe findings (2026-12-25)

The live two-link assembly (`src/meta/scripts/widget-arrange-live-preview.py`) loads the
latest Playground fake stage plus the live site's real Arrange overlays editor, uploads
and enables `lightmanlp.nfsu2-blackbox`, and records each anchor's preview box against
the real sandbox panel. Results are documented in
`context/game-docs/widget-host-layout.md`:

- The widget panel initially sat at the iframe origin (`position: static`, `inset: auto`,
  rect `0, 0, 250.45, 144.5`), while the real Arrange top-left preview box starts at
  `16, 16` (`Ua=16`). That was the reported top-left drift.
- Host `anchor` only sets the CSS `transform-origin` for `scale`; with `scale: 1` and
  zero offsets every anchor produces `transform: none` and the iframe does not move.
  Offsets translate the iframe; Arrange previews are fixed `240x112` proxies placed at
  anchor corners. So non-top-left anchor translation is host behavior, not widget CSS.
- The `PRESS Y TO RECORD · ⚙ FOR OPTIONS · LIVE FOR TELEMETRY` toast appeared inside
  the sandbox before the fix (`position: fixed`, top 14px, left 414px in the 828px
  Playground viewport). It is not `data-widget-interactive` and did not enter the
  interactive rects. Cause: the widget target ran `installOptions()`, whose `announce()`
  fired because the sandbox does not persist `nfsu2-blackbox-hello`. Fixed by passing
  `optionsMenu: false` from the widget target; the Playground now reports no toast.

## Status

- **Reopened:** the developer reports the alignment is still not solved; the fix
  below does not close the issue.
- **Hotkey notice:** fixed in the widget target (`src/blackbox/ui/start.ts`,
  `src/blackbox/targets/widget/index.ts`), guards in `src/meta/tests/targets.test.ts` and
  `src/meta/tests/recorder-panel.test.ts`.
- **Top-left drift:** fixed with `margin: 16px !important` in
  `src/blackbox/targets/widget/page.css`, matching the Arrange stage inset; guard in
  `src/meta/tests/targets.test.ts` (REG-0078). Live assembly report now shows preview
  box `left 16, top 16` and panel `left 16, top 16`, with screenshots under
  `.tmp/visuals/arrange-live-*.png` during verification.
- **All anchors in the live preview assembly:** the nested live-site frame gets a
  runtime adapter that reads the real Arrange box anchor/scale/offsets and translates
  the full-stage widget iframe so the actual Blackbox panel sits under the preview at
  TL, TR, BL, BR and C. No site file is patched. The production host page itself still
  does not translate by anchor (site `applyOverlayLayout` only sets transform-origin),
  documented in `context/game-docs/widget-host-layout.md`; the adapter is part of the
  two-link preview harness.

### Verification against the live host (2026-12-25, adapter disabled)

Re-ran the two-link live assembly without the preview alignment adapter. Switching
anchors moves only the Arrange preview box; the widget iframe keeps `transform: none`
at every anchor (TL/TR/BL/BR/C) and the panel stays at `(16, 16)` on the stage.
Moving the anchor or offsets only shifts the panel relative to its own position, never
to the chosen anchor. Confirmed in the live site's `applyOverlayLayout`: `anchor` is
mapped only to `transform-origin` for `scale`, and the host never translates by anchor.
The preview adapter in `widget-arrange-live-preview.py` simulates that missing host
behavior and must not be taken as proof that the real host aligns the widget.

## What is still broken

- **Expected:** switching the Arrange anchor moves the Blackbox panel to that anchor's
  preview position; moving the anchor/offsets moves the panel to the new anchor plus
  offset. The panel should sit under the preview box at TL, TR, BL, BR and C.
- **Actual:** the panel stays at the iframe origin `(16, 16)` on every anchor switch.
  Only offsets and scale change the iframe; anchor selection alone does nothing to the
  panel. TR/BL/BR/C preview boxes sit far from the panel; only TL matches by accident
  (both happen to be at the stage inset).
- **Host math:** live `applyOverlayLayout` sets
  `transform: translate(offsetX, offsetY) scale(scale)` with `anchor` only selecting
  `transform-origin` (`0 0` TL, `100% 0` TR, `0 100%` BL, `100% 100%` BR, `50% 50%` C).
  With `scale: 1` and zero offsets the transform is `none`, so anchor is a no-op.
  `getOverlayTransform` (interactive rects) uses the same anchor-as-pivot math, so
  clicks would track the mispositioned panel rather than the preview.
- **Sandbox facts:** the host mounts the widget in a sandboxed `allow-scripts` iframe,
  sends the viewport `layout` feed (width/height/rect) but not the overlay
  `anchor`/offsets/scale, and the sandbox cannot read parent styles.
- **Scope of the earlier fix:** `margin: 16px !important` (REG-0078) and the
  `targets.test.ts` guard only pin the default TL inset. They do not cover anchor
  switching, and the `widget-arrange-live-preview.py` alignment adapter manufactures
  the missing translation, so an "all anchors align" preview report does not mean the
  production host aligns them.

## Next step

A new PR from Claude is expected (not provided in this workspace yet). Review and test
it against this issue: it either fixes the anchor placement or it does not. If it does
not, fix the issue ourselves right after reviewing that PR.

## Conclusion (2026-12-28)

The site's documentation (`widgets.txt`, read again on 2026-12-28) has no field that tells a widget its anchor:
the `layout` feed carries the viewport, the picture's rectangle, HUD mode and the menu's safe rectangle only, and
`widget.json` has no position. So a widget cannot follow the anchor by itself, and nothing in its CSS can.

What it can do is sit at a corner that the player names. Both widget targets have a **Corner** setting now (top left,
top right, bottom left, bottom right, center; the live widgets keep "left side, middle" as their default). The
widget has the whole stage, so it puts itself where the editor draws its box: 16 px from the edges, 128 px kept free
at the bottom (`src/common/ui/widget-corner.ts`). With the same corner picked in Arrange overlays the box covers the
widget, scaling pivots around that corner, and offsets move both alike.

Measured in the built widgets on a 988 x 556 stage, all five corners of the recorder, the full live widget and the dial.
**Not checked on nfsu2.xyz**, as this workspace cannot reach it; that check decides whether this issue closes.

A question for the site's author: with `anchor` in the `layout` feed the widgets could follow it without a setting.

## Review decision (2026-12-28)

PR commit `11ecc8e` added a manual **Corner** setting to both widget targets so the player
could mirror Arrange overlays' anchor by hand. That workaround was rejected and reverted:
the site does not tell the widget to move, so the widget must not guess or duplicate the
editor's placement. A second manual setting is a second source of truth, can silently drift
from Arrange overlays, and does not fix the issue.

There will be no fix from our side. This looks like the site's side and exclusively the
site's side: Arrange overlays should place the widget or tell it the anchor (for example in
the `layout` feed), so the site authors should sort it out. Our widgets keep their existing
default placement; when the site provides a real anchor signal, they can follow it
automatically without a setting.
