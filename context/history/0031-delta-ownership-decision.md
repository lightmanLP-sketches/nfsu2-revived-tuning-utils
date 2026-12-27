# Delta ownership decision — shared `src/delta`

Date: 2026-12-24
Status: accepted; supersedes the old ownership rule in `0030-live-without-blackbox.md` (old note kept for history) and the open relocation constraint in `ISSUE-0002`.

## Decision

Delta is a deliberate shared domain service under `src/delta` (runtime/API, tracker,
lap store, geometry, ideal builder). It no longer lives under `src/blackbox/delta` or
`src/live`.

- Blackbox startup installs the shared page service (`DeltaService.install()`).
- Live consumes delta only through explicit host interfaces/injected readers; it has no
  `live -> blackbox` import.
- The widget composition root injects its own `DeltaService` instance through
  `LiveSetupOptions.delta`, installs it with publishing disabled, and receives a
  `CommonApi` and `BrakingOptions` explicitly instead of faking window globals.
- The old ownership description in `0030-live-without-blackbox.md` remains as historical
  context but is overridden by this decision.
