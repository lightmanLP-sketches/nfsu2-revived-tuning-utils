# Issues index

Complaints from the developer and from users are tracked here, one file per issue:
`NNNN-slug.md`. The agent may record an issue on their behalf, but its source is always
`developer` or `user` — never `agent`. Problems found by the agent itself are not issues;
when verified they go to `context/regressions/`.

## Conventions

- IDs are stable (`ISSUE-0001`, `ISSUE-0002`, ...); do not renumber old entries.
- Record `Source: developer` or `Source: user`, the original complaint in their words,
  area, status (`open`/`fixed`/`wontfix`) and a short reproduction or note.
- Add every issue as a row in the table below.
- Issue files are append-only history: keep the original complaint and every earlier conclusion in place, and append each new conclusion after the previous one in chronological order (issue -> conclusion -> next conclusion ...). Never replace or delete earlier information; losing issue history is a regression (REG-90014). Preserve the author's wording of conclusions.

| ID | Issue | Source | Status | Area |
|---|---|---|---|---|
| [ISSUE-0001](0001-one-shared-settings-and-recordings-storage.md) | Settings and recordings must share one storage across all builds | developer | fixed | storage / settings / recordings |
| [ISSUE-0002](0002-widget-deltas-bundle-blackbox.md) | Experimental live widgets drag Blackbox delta code with them | developer | fixed | live telemetry / experimental widgets / delta architecture |
| [ISSUE-0003](0003-analyzer-invented-calculations-not-game-grounded.md) | Analyzer displays invented calculations and values not grounded in the game | developer | open | analyzer / game verification / heuristics |
| [ISSUE-0004](0004-async-telemetry-save-freezes-game.md) | Saving telemetry as ZIP hung the game; all telemetry writers need async paths | user | fixed | blackbox / recorder save, telemetry export |
| [ISSUE-0005](0005-widget-alignment-top-left-drift.md) | Arrange overlay anchors do not move the widget to the anchor (only relative to itself); top-left inset drift; hotkey toast appeared in the widget | user | open | blackbox / widget target placement, hotkey notice |
| [ISSUE-0006](0006-dyno-research-affects-analysis.md) | Dyno research findings that may affect the analyzer need a decision | agent-sourced by dev | open | analyzer / Dyno / research follow-ups |
| [ISSUE-0007](0007-in-game-dyno-vs-in-race-dyno.md) | Decide: in-game Dyno screen vs game-accurate in-race Dyno | developer | open | analyzer / Dyno modelling / tune analysis |
| [ISSUE-0008](0008-race-starts-vs-performance-tests-relationship.md) | Evaluate the relationship and usefulness of race starts, performance tests and common/full segments | developer | open | analyzer / race starts vs performance tests vs common/full segments |
| [ISSUE-0009](0009-junction-map-blob-and-real-road-geometry.md) | Junction map blob comes from reset telemetry instead of the game's road geometry | user | open | analyzer / track map / road geometry / resets |
