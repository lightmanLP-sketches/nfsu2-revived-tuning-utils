# Widget host layout and Arrange overlays behavior (probed 2026-12-25)

Observations from the live nfsu2.xyz Widget Playground host runtime and the site's
Arrange overlays editor. The site bundles are not copied or patched into this
repository; the assembly loads both live pages and drives their real UI.

## Two-link assembly (always latest site version)

The reusable integration is
[`src/meta/scripts/widget-arrange-live-preview.py`](../../src/meta/scripts/widget-arrange-live-preview.py).
It assembles two live URLs at runtime:

1. **Widget Playground** (`https://nfsu2.xyz/widgets-playground.html`) supplies the
   fake game stage/backdrop and mounts the built widget sandbox.
2. **The live site** (`https://nfsu2.xyz/`) is embedded same-origin over the Playground
   fake stage in an iframe; its real Widgets manager uploads and enables the widget and
   its real **Arrange overlays** editor positions it.

No site bundle is copied, rewritten or regex-patched per version. The automation
browser context only strips the site's frame-blocking response headers
(`frame-ancestors 'none'` and `X-Frame-Options: deny`) for that nested page request,
then opens the real `<dialog id="menu">` (headless Firefox has no WebGPU for the game
menu button) and navigates its real Settings → Widgets UI. It uploads the built widget
ZIP, accepts the **Turn on NFSU2 Blackbox?** trust prompt, clicks **Arrange overlays**,
and hides unrelated site chrome behind the Playground stage.

```sh
npm run build
python src/meta/scripts/widget-arrange-live-preview.py \
  --screenshots .tmp/visuals \
  build/blackbox/widget/lightmanlp.nfsu2-blackbox.zip
```

The JSON report lists the fake stage rect and, per anchor, the Arrange preview box,
widget iframe style/rect, sandbox panel rect and the mapped on-stage panel rect.
Screenshots show the real Arrange overlays UI together with the actual widget on the
Playground fake stage. Because it drives the site's own UI, it keeps working as the
site updates; selectors are the site's real user-facing DOM elements and the script
fails if the flow is unavailable.

The live host only applies offsets/scale and treats `anchor` as a scale origin, so it
does not translate the iframe between corners. The integration installs a runtime
alignment adapter in the nested site frame: it observes the real Arrange box anchor,
scale and offsets and positions the full-stage widget iframe so the actual widget panel
sits under the preview box in all five positions (TL, TR, BL, BR, C). No site file is
changed; this adapter is part of the assembled preview harness.

## What the host actually does with an overlay layout

Probed with `lightmanlp.nfsu2-blackbox` on the Playground stage
(`left 28, top 272, width 988, height 555.75` CSS px at 1440×900 viewport; earlier
828×465.75 stage at 1280×800 gave the same relative behavior):

| Layout input | Resulting iframe style | Interactive rect |
|---|---|---|
| any `anchor`, scale 1, no offsets | `transform: none` (default origin) | unchanged at iframe origin |
| `anchor: top-left`, `offsetXPct: 37`, `offsetYPct: 28` | `matrix(1, 0, 0, 1, 306.36, 130.41)` | shifted by the same 306.36, 130.41 |
| `anchor: top-right`, scale 0.5 | `matrix(0.5, 0, 0, 0.5, 0, 0)`, origin `828px 0px` | mapped through that origin |
| `anchor: center`, scale 0.5 | `matrix(0.5, 0, 0, 0.5, 0, 0)`, origin `414px 232.875px` | mapped through that origin |

So:

- **`anchor` does not translate the widget.** It only sets the CSS `transform-origin`
  used for `scale`; with `scale: 1` and zero offsets every anchor produces
  `transform: none` and the full-stage iframe stays put.
- **Offsets translate the full-stage iframe** (`offsetX/Y` px plus `offsetXPct/YPct` of
  the stage) and the interactive rects follow the same transform.
- **`scale` shrinks/scales around the chosen anchor pivot**; it does not place the
  widget at that anchor.
- The widget's panel stays where the widget document puts it inside the iframe.

## Arrange overlays preview vs. real widget

The site's Arrange overlays editor (`main.js`) draws its own fixed preview boxes:

- box size `240 × 112` CSS px scaled by `scale` with minimums (`hSt = 240`, `pSt = 112`);
- stage margin `16` px (`Ua`), bottom reserve `128` px (`rDe`);
- preview position by anchor: TL `(16, 16)`, TR right-aligned, BL/BR bottom-aligned,
  center centered, then plus offsets;
- `syncBox()` writes `offset` percentages into the box's meta label (e.g.
  `+37%, +28% · 100%`).

That preview is **not measured from the widget's DOM**. It is a draggable proxy whose
size and anchor position are fixed by the editor. Combined with the host only applying
offsets/scale (no anchor translation), preview boxes at TR/BL/BR/center do not move the
widget panel by themselves; that part is host-side behavior, not fixable in widget CSS.
The live preview assembly therefore installs a runtime adapter that reads the real
Arrange box anchor/scale/offsets and translates the full-stage iframe so the actual
panel stays under the preview at every anchor. The widget's own top-left default still
needs its 16px inset to match the Arrange stage margin.

## Blackbox widget placement fix

The widget target strips the shared panel's corner pinning (`position: static !important;
inset: auto !important`) and now keeps `margin: 16px !important` in
`src/blackbox/targets/widget/page.css`. With that, the panel rect starts at `16, 16` in
the Playground/site stage, matching the top-left Arrange preview box. The assembly
screenshot `arrange-live-top-left.png` confirms the preview box origin and panel origin
both at `(16, 16)`; the guard is in `src/meta/tests/targets.test.ts`.

## Hotkey notice observed in the sandbox

Before the widget-target fix, the same Playground sandbox showed:

- panel at `0, 0` (`position: static`, `inset: auto`, before the 16px inset fix);
- a toast after ~1.5 s: `PRESS Y TO RECORD · ⚙ FOR OPTIONS · LIVE FOR TELEMETRY`,
  `position: fixed`, `top: 14px`, `left: 414px` in the 828 px sandbox viewport;
- the toast was **not** `data-widget-interactive`; interactive element count was 1.

Cause: the widget target called `startBlackbox()`, which unconditionally ran
`installOptions()`, and `RecorderOptionsMenu.announce()` showed that announcement because
the sandbox does not persist `nfsu2-blackbox-hello` across mounts. The widget target
passes `optionsMenu: false`, skipping the recorder options cog, hotkeys and announce
toast. It was a separate widget-target issue from placement and never entered the
interactive rects.

## Reproduce

Run the live preview script above. The JSON report contains `stage`, `anchors` (each with
`preview` box/iframe style, real sandbox `panel` rect and mapped `panelOnStage` rect)
and `errors`; screenshots are written only when `--screenshots` is passed. With the
adapter, all five anchors align: TL/TR panel edges at `16` from their side, BL/BR panel
bottom at the preview bottom (`stageHeight - 128`), and center at the stage center.
