# ISSUE-0002 — Experimental live widgets drag Blackbox's delta code with them

- **Source:** developer
- **Status:** open
- **Area:** live telemetry / experimental widgets / delta architecture

## Complaint

The developer flagged a design flaw in the experimental live widgets: widgets that show
delta times pull Blackbox along with them.

## Current mismatch

The live widget bootstrap (`src/live/targets/widget/host.ts`) does not use a standalone
delta service. It:

- imports `installDelta()` directly from `src/blackbox/delta/DeltaRuntime`;
- bundles the Blackbox delta runtime/store/tracker into the widget JS;
- fabricates a minimal fake Blackbox panel (`#nfsu2-blackbox` with `data-slp-common-ready`
  and `data-slp-live`) so the live overlay can attach;
- wires widget settings through the host API but still boots Blackbox's delta service.

So a delta widget has no Blackbox installed, yet it carries and starts Blackbox code and
depends on Blackbox's internal panel contract. That is a boundary/design flaw, not a
separate standalone delta implementation.

## Desired direction

Live widgets must not drag Blackbox along. Delta for widgets needs an explicit standalone
owner/service (or a deliberate, typed shared delta module) with no fake Blackbox panel and
no `live -> blackbox` imports. This is part of the broader live parts/delta refactor tracked
in REG-90001.
