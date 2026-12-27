# ISSUE-0002 — Experimental live widgets drag Blackbox's delta code with them

- **Source:** developer
- **Status:** fixed
- **Area:** live telemetry / experimental widgets / delta architecture

## Resolution (approved by developer)

Delta moved to the shared `src/delta` domain by decision [0031-delta-ownership-decision.md](../history/0031-delta-ownership-decision.md). Blackbox installs the shared page service; live has explicit host interfaces with no `live -> blackbox` import; the widget host injects its own `DeltaService` and typed host options, with no fake window globals. The original complaint below is kept.

## Complaint

The developer flagged a design flaw in the experimental live widgets: widgets that show
delta times pull Blackbox along with them.

## Current mismatch

The live widget bootstrap (`src/live/targets/widget/host.ts`) does not use a standalone
delta service. It:

- imports `installDelta()` directly from `src/blackbox/delta/DeltaRuntime`;
- bundles the Blackbox delta runtime/store/tracker into the widget JS;
- wires widget settings through the host API but still boots Blackbox's delta service.

The fake Blackbox panel (`#nfsu2-blackbox`) and outer live window were removed from the
widget host; it now mounts only the content surface (`.bxl-widget`). The Blackbox delta
import remains and is the open part of this issue.

So a delta widget has no Blackbox installed, yet it carries and starts Blackbox code and
depends on Blackbox's internal panel contract. That is a boundary/design flaw, not a
separate standalone delta implementation.

## No normal solution yet

There is no proper solution in place right now. Both current directions are bad:

- **Dragging Blackbox code with the widget is bad.** A widget must not bundle and boot
  Blackbox's delta runtime/store/tracker or depend on its internal contracts just to show
  delta times.
- **Making the widget build its own fake/mini Blackbox is also bad.** Fabricating a fake
  Blackbox panel and pretending to be the recorder just to satisfy the live overlay is the
  same boundary violation hidden behind a stub, not a widget solution.

A real solution needs an explicit standalone delta owner/service (or a deliberate, typed
shared delta module) with no fake Blackbox panel and no `live -> blackbox` imports. This is
part of the broader live parts/delta refactor tracked in REG-90001.
