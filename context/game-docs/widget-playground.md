# Widget Playground and original sandbox testing

Hands-on notes for running a built widget in the site's real sandbox from a browser
automation script.

## What the page is

`https://nfsu2.xyz/widgets-playground.html` is the site's offline harness for widget
development. It mounts the real `https://nfsu2.xyz/widget-sandbox.html` in an iframe
(overlay, `sandbox="allow-scripts"`, opaque origin, site CSP) and feeds it synthetic,
deterministic 60 Hz telemetry clips. Because the harness is a page on the site, its own
styles, fonts, layout and host UI are already loaded around the widget frame — no bare
local page or copied sandbox HTML is needed.

The widget itself still only sees its own bundle assets inside the sandbox; the
Playground shell supplies the synthetic feeds, widget settings panel, viewport presets
and event triggers through the real host protocol.

## Driving it with Playwright (Python + Firefox)

1. Build the widget bundle first (`npm run build`). Live widgets are produced under
   `build/live/widget/` (full `lightmanlp.nfsu2-live-telemetry.zip`, individual
   `lightmanlp.nfsu2-live-<part>.zip`, and the combined pack).
2. Open the Playground page:

   ```python
   page.goto('https://nfsu2.xyz/widgets-playground.html', wait_until='domcontentloaded')
   page.wait_for_timeout(1000)
   ```

3. Upload the built widget through the file input (it accepts `.html` and `.zip`):

   ```python
   page.set_input_files('#pg-file-input', 'build/live/widget/lightmanlp.nfsu2-live-telemetry.zip')
   page.wait_for_timeout(2500)
   ```

4. Verify it actually mounted in the real sandbox:
   - `page.frames` contains a frame at `https://nfsu2.xyz/widget-sandbox.html`;
   - the Loaded Widget panel shows the widget id/version, `active`, layer and feeds;
   - no `pageerror` events and promising messages in the Inspector log;
   - take a screenshot of the page or the viewport area.

## Playground controls

Visible controls useful for state coverage:

- `#pg-file-input` — upload a widget `.html`/`.zip`; `#pg-load-file` opens the picker;
  `#pg-example-select` + `#pg-load-example` load starter examples; `#pg-reload` and
  `#pg-unload` reload/unload the current widget.
- Telemetry playback: `#pg-clip` (clip), `#pg-play` (Pause/Play), `#pg-step` (one frame),
  `#pg-scrub` (timeline), `#pg-speed` (`0.25×`, `0.5×`, `1×`), live frame/time readout.
- Display: `#pg-viewport` (`1280×720`, `1920×1080`, etc.), `#pg-units` (KM/H / MPH),
  `#pg-mp-race` (MP race clamp).
- Event Triggers buttons: `Lap`, `Sector`, `Race Start`, `Race Finish`, `Drift Bank`,
  `Impact`, `Landing`, `Gear Shift`, `NOS Start`, `Car Change`, `Toggle HUD`.
- Live Overrides sliders (Speed, RPM, Gear, Boost, NOS, Slip°, Rain, Hour) and
  `#pg-reset-overrides` — force specific feed values for deterministic visual states.
- Widget Settings panel on the right — the widget's declared settings (theme, look,
  show toggles, sliders, etc.), driven through the real host settings protocol.
- Inspector & postMessage Log with `#pg-clear-log` — use it to catch sandbox/SDK
  diagnostics.

## Verifying settings reach the visual output

Changing a widget setting through the Widget Settings panel is not enough on its own: confirm
the rendered result actually follows the value in the expected state. The sandbox frame lets
Playwright query `window.nfsu2Widget.on('car', ...)` for the synthetic car limits and read
canvas pixels/DOM styles directly from the iframe frame, so zone boundaries, colors and
layout changes can be asserted numerically. For example, with `rpmMax` 8000, `rpm_yellow`
4000 and `rpm_red` 5000, the dial arc changes from track to amber at fraction 0.5 and from
amber to red at 0.625; resetting both settings to 0 restores the automatic power-band and
shift-point boundaries.

## Host layout and Arrange overlays live preview

The reusable two-link integration
[`src/meta/scripts/widget-arrange-live-preview.py`](../../src/meta/scripts/widget-arrange-live-preview.py)
assembles the live Widget Playground fake stage with the live site's own Arrange
overlays editor in an iframe. It does not copy or patch either site bundle; it drives
the real Widgets manager and Arrange overlays UI, then reports each anchor's preview
box, iframe style and real sandbox panel rect. Findings (anchor only sets scale origin,
offsets translate the iframe, Arrange previews are fixed `240x112` proxies, and the
Blackbox top-left 16px inset fix) are recorded in
[`widget-host-layout.md`](widget-host-layout.md).

```sh
npm run build
python src/meta/scripts/widget-arrange-live-preview.py --screenshots .tmp/visuals \
  build/blackbox/widget/lightmanlp.nfsu2-blackbox.zip
```

## What this catches

Running in the real sandbox instead of a stub exercises the things a mock page cannot:
hash-pinned CSP, `blob:` script/style rewriting, ES-module dependency rewriting
(including the circular-import error), opaque origin (no storage/DOM/network), locked
globals, sanitization, manifest/settings/layout/feed message handling and the real host
settings protocol.

## Caveats

- The Playground is a live external page owned by the site: its DOM ids and layout can
  change. If a selector stops matching, inspect the page again rather than assuming the
  widget broke.
- It needs network access to `nfsu2.xyz`; it is not an offline/CI-only harness.
- Sandbox failures often surface in the Inspector log rather than as `pageerror`; check
  both.
- The widget settings panel only exposes settings declared by the widget host; overlay
  shell settings (for example the live overlay's own menu) are still tested through the
  built userscript/overlay target separately.
