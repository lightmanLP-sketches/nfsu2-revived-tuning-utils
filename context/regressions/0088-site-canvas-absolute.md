# REG-0088 - Site canvas rules collapsed the live overlay and hid the free cursor

- **Area:** live telemetry / stacked overlay, free layout, page CSS integration
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` (live canvas and free piece canvas CSS assertions)

## Symptom

On the real nfsu2.xyz page the stacked resize grip appeared at the top-right again and
free layout pieces showed no move/grab/resize cursor. The page's `.stage canvas` rule
made every live canvas absolutely positioned and full-size; because the page mounts the
extension inside `.stage > #ext-overlay`, the stacked live box collapsed to height 0 and
free piece canvases inherited `cursor: none`.

## Fix

`src/common/ui/panel.css` resets live canvases to `position: static; inset: auto;
display: block; width: 100%; height: auto` and resets free piece canvases with
`position: static; inset: auto; cursor: inherit`, keeping the existing layout sizing.
Verified with the original site CSS: before the stacked box height was 0 and the grip
sat at the top-right; after the box height was about 531px and the grip sat at the
bottom-right. Guard assertions were added to `src/meta/tests/live-overlay.test.ts`.

## Final verification (2026-12-28)

Confirmed on the real nfsu2.xyz page with both userscripts injected by Tampermonkey
using the original site CSS: the stacked live overlay has full height and the diagonal
resize grip is at the bottom-right. The issue is resolved.
