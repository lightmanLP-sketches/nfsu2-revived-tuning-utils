# Live telemetry without Blackbox

> **Superseded in part:** delta ownership below was replaced by the later decision [0031-delta-ownership-decision.md](0031-delta-ownership-decision.md); the old text is kept for history.

Date: 2026-12-24

## Goal

Let the separately installed live telemetry overlay run on the game page even when
Blackbox is not installed, with its own telemetry-settings UI, while keeping delta times
a Blackbox feature.

## Ownership

- **Live (`src/live`) owns** the overlay, its persisted state (`nfsu2-blackbox-live`), the
  telemetry menu sections (what to show, looks, layout) and the settings controls the user
  reaches from the overlay.
- **Blackbox (`src/blackbox`) owns** the recorder, the shared menus it triggers, and the
  delta runtime (`DeltaRuntime`, lap store, tracker). Delta is drawn by live only when a
  delta service is actually available, i.e. Blackbox is present.
- **Common** stays limited to cross-tool infrastructure: shared storage, page bridge,
  themes and UI helpers. Live settings do not move into common.

## Behaviour

| Blackbox | Live overlay | Delta | Settings |
|---|---|---|---|
| yes | yes | available | live overlay menu; Delta times section from Blackbox's shared service |
| yes | no | available | recorder menu keeps Delta times (fallback) |
| no | yes | hidden: no delta part, no Delta times section, no delta runtime installed | live's own fixed settings button opens the live telemetry menu |
| no | widget only | widget's own in-session delta runtime (separate site widget mode) | content-only mount (`.bxl-widget`), no Blackbox panel or overlay window |

## Standalone live host

- `installLive` waits briefly for the recorder panel and its `data-slp-common-ready`
  marker. If no Blackbox panel appears, it opens the shared live storage, connects the car
  feed relay and creates a small fixed host (`#nfsu2-live-host`) in the top-left corner
  with the `Live` toggle; the host stays nearly transparent (12% opacity) until hovered, when the 24px-high controls become visible: ⚙ and, with the overlay open, the lock.
- The ⚙ button opens the overlay and its menu even when the overlay is currently off.
- The standalone host has no delta section and removes `delta` from the catalog/presets;
  a missing delta service is detected through the page bridge (`deltaAvailable`), not by
  guessing from an idle delta state.
- `FeedBridge` recognises any `[data-slp-live]` host, so the standalone host receives the
  same relayed car feed as the recorder-panel host.
- Storage uses the existing shared `settingsStorage`: with no recorder backend,
  `openLiveStorage` falls back to the host backend, so settings stay in one common store.

## Implementation notes

- `src/live/targets/extension/index.ts` and `src/live/targets/script/index.ts` keep calling
  `installLive()`; the standalone branch lives inside the live module.
- `src/live/standalone.ts` creates the host markup; `src/common/ui/panel.css` styles it.
- `src/live/catalog.ts` accepts a no-delta mode; `src/live/index.ts` uses the bridge's
  delta availability.
- Blackbox's delta runtime remains untouched except for publishing a lightweight
  `available` bridge method for the live module.

## Deliberately out of scope

- Moving themes into common (agreed direction, separate change).
- Making widgets use the standalone settings host; widget mode has its own bootstrap and
  host settings API.
