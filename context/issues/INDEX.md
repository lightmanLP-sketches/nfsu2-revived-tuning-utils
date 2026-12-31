# Issues index

Complaints from the developer and from users are tracked here, one file per issue:
`NNNN-slug.md`. The agent may record an issue on their behalf, but its source is always
`developer` or `user` — never `agent`. Problems found by the agent itself are not issues;
when verified they go to `context/regressions/`.

## Conventions

- IDs are stable (`ISSUE-0001`, `ISSUE-0002`, ...); do not renumber old entries.
- Record `Source: developer` or `Source: user`, the original complaint in their words,
  area, status (`open`/`fixed`/`wontfix`) and a short reproduction or note.
- Add every issue and task as a row in the table below. Tasks are planned action
  items and carry `- **Kind:** task` in their file; ordinary issues default to `issue`.
- Issue files are append-only history: keep the original complaint and every earlier conclusion in place, and append each new conclusion after the previous one in chronological order (issue -> conclusion -> next conclusion ...). Never replace or delete earlier information; losing issue history is a regression (REG-90014). Preserve the author's wording of conclusions.

| ID | Issue | Kind | Source | Status | Area |
|---|---|---|---|---|---|
| [ISSUE-0001](0001-one-shared-settings-and-recordings-storage.md) | Settings and recordings must share one storage across all builds | issue | developer | fixed | storage / settings / recordings |
| [ISSUE-0002](0002-widget-deltas-bundle-blackbox.md) | Experimental live widgets drag Blackbox delta code with them | issue | developer | fixed | live telemetry / experimental widgets / delta architecture |
| [ISSUE-0003](0003-analyzer-invented-calculations-not-game-grounded.md) | Analyzer displays invented calculations and values not grounded in the game | issue | developer | fixed | analyzer / game verification / heuristics |
| [ISSUE-0004](0004-async-telemetry-save-freezes-game.md) | Saving telemetry as ZIP hung the game; all telemetry writers need async paths | issue | user | fixed | blackbox / recorder save, telemetry export |
| [ISSUE-0005](0005-widget-alignment-top-left-drift.md) | Arrange overlay anchors do not move the widget to the anchor (only relative to itself); top-left inset drift; hotkey toast appeared in the widget | issue | user | open | blackbox / widget target placement, hotkey notice |
| [ISSUE-0006](0006-dyno-research-affects-analysis.md) | Dyno research findings that may affect the analyzer need a decision | issue | agent-sourced by dev | fixed | analyzer / Dyno / research follow-ups |
| [ISSUE-0007](0007-in-game-dyno-vs-in-race-dyno.md) | Decide: in-game Dyno screen vs game-accurate in-race Dyno | issue | developer | fixed | analyzer / Dyno modelling / tune analysis |
| [ISSUE-0008](0008-race-starts-vs-performance-tests-relationship.md) | Evaluate the relationship and usefulness of race starts, performance tests and common/full segments | issue | developer | fixed | analyzer / race starts vs performance tests vs common/full segments |
| [ISSUE-0009](0009-junction-map-blob-and-real-road-geometry.md) | Exclude resets and jumps from the track by a heuristic | issue | user | fixed | analyzer / track map / outline / road band / jumps and resets |
| [ISSUE-0010](0010-review-claude-review-context-game-values.md) | Review the context given to Claude for analyzer reviews (game values and game systems) | task | developer | fixed | analyzer / Claude reviews / game values / game systems context |
| [ISSUE-0011](0011-free-roam-delta-map-anchors.md) | Free-roam delta times need deterministic map anchors/splits | task | developer | fixed | delta times / free roam / maps / vector geometry / anchors |
| [ISSUE-0012](0012-locales-from-original-site-languages.md) | Localize the tools into the original site's languages | task | developer | fixed | localization / accessibility / UI copy |
| [ISSUE-0013](0013-start-profiling.md) | Profile race starts: measure how good a launch is | task | developer | open | analyzer / race starts / launch profiling / hydraulics / wheelies / multiplayer rules |
| [ISSUE-0014](0014-interactive-guide-mode-tour.md) | Interactive guide mode / tour for the analyzer | task | developer | fixed | analyzer / onboarding / help & guide / accessibility |
| [ISSUE-0015](0015-format-usage-csv-vs-compressed.md) | Decide the saved format: CSV vs compressed usage | task | developer | fixed | recordings / export formats / best-lap CSV / compression |
| [ISSUE-0016](0016-verify-hidden-off-widgets-not-drawn.md) | Check that hidden and turned-off widgets are actually not drawn | task | developer | fixed | live telemetry / overlay drawing / performance |
| [ISSUE-0017](0017-live-overlay-free-frames-themes-borderless.md) | Live overlay free frames, themes and borderless behavior | issue | developer | fixed | live telemetry / free layout / themes / frames / borderless |
| [ISSUE-0018](0018-analyzer-loading-and-replay-lag.md) | Analyzer still blocks the UI while loading, and replay now lags | issue | user | fixed | analyzer / UI responsiveness / loading / replay |
| [ISSUE-0019](0019-replay-free-roam-map-slice.md) | Replay: draw a real cut-out piece of the Bayview street map for free roam | task | user | fixed | analyzer / replay / Bayview free roam / road map graph |
| [ISSUE-0020](0020-unified-settings-modal.md) | One shared settings modal for the Blackbox and live views; individual builds keep the same modal with only their options | task | developer | fixed | settings / blackbox / live telemetry / UI |
| [ISSUE-0021](0021-free-roam-lap-times.md) | Lap times in free roam | task | developer | fixed | delta times / free roam / laps / live telemetry / analyzer |
| [ISSUE-0022](0022-drift-session-and-lap-tracking.md) | Drift session and lap tracking (official events and free roam) | task | developer | open | drift / recordings / laps / free roam / telemetry |
| [ISSUE-0023](0023-drift-statistics-analyzer.md) | Drift statistics in the analyzer (including free roam) | task | developer | open | drift / analyzer / statistics / free roam |
| [ISSUE-0024](0024-drift-delta-times.md) | Drift delta times / delta behaviour for drift | task | developer | open | drift / delta times / live telemetry / free roam |
| [ISSUE-0025](0025-drift-tools-integration-research.md) | Study integration with BigQ Time Attack, Drift Recorder and Event Validator | task | developer | open | drift / external tools / verification / recordings / analysis |
| [ISSUE-0026](0026-clean-up-free-roam-track-rendering.md) | Clean up free-roam track rendering (holes and odd shapes) using the existing ray/outline cleanup scripts | task | developer | open | analyzer / replay / tracks / city streets / rendering |
| [ISSUE-0027](0027-bundle-delta-with-blackbox-in-widgets.md) | Consider bundling delta times with Blackbox in widget builds | task | developer | fixed | widgets / delta times / blackbox / live telemetry / build |
| [ISSUE-0028](0028-free-roam-sprint-times-and-deltas.md) | Delta and complete-run ("lap, not lap") times for free-roam sprints, canyons first; uphill/downhill separate | task | developer | fixed | delta times / free roam / sprints / canyon / laps |
| [ISSUE-0029](0029-clean-free-roam-map-cuts-at-intersections.md) | Free-roam map cuts are not clean and not closed at the crossing; close them on the boundary (circle on roundabouts/fountain, flat on flat crossings, ramp only on highway on-ramps) | issue | developer | fixed | analyzer / replay / free roam / city streets / street-piece cuts |
| [ISSUE-0030](0030-controls-hang-while-driving.md) | The controls hang while driving: at delta saves, at finishes and in the middle of a race | issue | developer | fixed | delta times / storage / live telemetry / free layout / game input |
| [ISSUE-0031](0031-analyzer-top-bar-layout.md) | Analyzer top bar wraps badly because of long route names and buttons | issue | developer | fixed | analyzer / top bar / layout / visual |
| [ISSUE-0032](0032-cut-map-reposition.md) | A manual cut leaves maps at the old position | issue | developer | fixed | analyzer / Start & finish, track maps, replay camera |
| [ISSUE-0033](0033-separate-recording-banks.md) | Separate banks of recordings, switched before analysis; analyze only one bank and sort data properly | task | developer | open | analyzer / recordings / banks / sorting |
| [ISSUE-0034](0034-layouts-and-button-sizes-across-languages.md) | Review Blackbox and live telemetry layouts, scaling and button sizes across languages (English looks good, Russian is too thick) | issue | developer | open | UI / Blackbox / live telemetry / layouts / button sizes / localization |
| [ISSUE-0035](0035-interpolate-pinned-player-frame-replay.md) | Interpolate player-pinned frame movement in analyzer replays instead of jumping instantly | task | developer | open | analyzer / replay / player-pinned frame / interpolation |
