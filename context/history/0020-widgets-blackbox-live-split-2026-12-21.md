# Widget architecture idea: overlay Blackbox + modal analyzer + separate live widgets (2026-12-21)

Status: **implemented** as widget targets/build output (2026-12-21), checked against
`context/game-docs/snapshots/2026-12-21/widgets.txt` (API as of 19-21 December 2026).
No intercom, no dock dependency.

## Shape

### 1. Blackbox — small interactive overlay panel

- `layer: "overlay"`, capabilities `interactive`, `modal`, `download` (+ storage as needed).
- Compact panel like the original Blackbox panel; the rest of the overlay iframe is
  click-through.
- Panel is a non-`<body>` `[data-widget-interactive]` element with `pointer-events: auto`;
  calls `releaseFocus()` after text commits.
- Positioning: host **Arrange overlays** transforms (scale/opacity/anchors) apply to the whole
  widget; in-panel drag is possible but interactive-rect updates are rate-limited (~30/s).
- Overlay hides on F10/Photo/Drone/Skate unless `showWhenHudHidden: true`; avoid
  `menuSafeRect`.
- API limits: **16 interactive rects**, **35% of stage area**.

### 2. Blackbox settings live in host widget settings

- `manifest.settings` in `Mods > Widgets` / `F9 > Settings > Widgets`:
  `bool`, `number`/`range`, `select`, `text`, `color`, `button`; `group`, `showIf`, `games`.
- Host persistence (debounced), reset-to-default, My Colors swatches, live HUD preview in F9.
- API limits: **48 settings**, **12 hotkeys** per widget. Extra advanced options either
  merge/prune or stay in the widget's own UI; settings belong to the widget id.

### 3. Analyzer — only current-session takes, opened in host modal

- Recorder and analyzer are the **same widget / same JS context**; takes are in memory and
  are only for runs recorded in the current session (no persistence required).
- Panel button / hotkey / `action` calls `openModal({ title: 'Analyzer' })` (trusted gesture,
  500 ms cooldown, `'modal'` capability).
- Host modal/workspace sheet: ~92% centered, expandable to 100%, non-spoofable host header
  with `Sandboxed Widget` badge; `Esc`/`F9` always close. Same document resized without
  reload; `'modal'` event gives `{ open, expanded, width, height }`, sets
  `data-widget-modal` / `--nfsu2-modal-open`.
- Widget switches panel <-> analyzer on `'modal'`; on close returns to small overlay panel.
  Recorder keeps running in the same context; no intercom, no file handoff.
- No iframe inside modal: analyzer must be bundled with the widget.
- No Workers (`worker-src 'none'`); modal watchdog is 15 s (up to 30 s with `setBusy(true)`):
  parse large takes in slices/yield to the event loop. No `localStorage`/IndexedDB; host
  `getKV`/`setKV` (4 MB) or `store.*` (64 MB) if persistence is ever needed.

### 4. Live telemetry — separate widgets, full build + individual build

- Live button leaves Blackbox; all live settings live in the telemetry widget's own
  `manifest.settings`.
- Live becomes independent widget(s) reading host feeds directly (`car`, `view`, `audio`,
  `standings`, `route`, `sector`, derived events); no Blackbox/page globals;
  `SLPTuningUtils_NFSU2Live/Delta/Theme` links become own widget settings/KV.
- Build splits the common live modules into:
  - **one full live widget** (all HUD parts together; own free-layout/drag via interactive + KV
    if needed; one active slot, one settings set);
  - **many individual live widgets** (speed, rpm, delta, pedals, graph, radar, ...), each with
    its own manifest, narrow feeds/rateHz, settings/capabilities. Host Arrange overlays and
    transforms apply per widget.
- No shared runtime settings/state between full and individual widgets: separate widget ids,
  KV and settings; shared code/defaults only at build time.
- API limits: **6 active widgets total**, **24 installed**; full live + Blackbox = 2 slots,
  so at most 4 individual live widgets can be active alongside. Minimise per-widget feeds and
  `rateHz` to avoid duplicating the 60 Hz stream.

## Data flow

```text
Blackbox overlay widget
  panel (clickable rect) ──► openModal() ──► analyzer (same bundle/document, current-session takes)
  recorder/delta/export stay in-process; no intercom

Telemetry widgets (separate)
  host feeds (car/view/audio/standings/route/sector) ──► each widget draws/owns its state
  full build and individual builds are independent; no widget-to-widget messaging
```

## API verdict

Feasible entirely on the current widget API. Constraints are limits, not blockers:
6 active / 24 installed widgets, 48 settings / 12 hotkeys per widget, overlay interaction
16 rects / 35% area, no workers, modal watchdog 15/30 s, no iframe/worker/network/localStorage/
IndexedDB inside widgets, no shared settings/state/intercom between widgets.
