# BLACKBOX 5 on the GitHub tree

BLACKBOX was developed in two places after 4.2.1: this repository (4.3.0, with the typed
rework, the v3 format, widgets, the converter and Firefox support) and a separate source
tree of SCANDALOUZ & Claude (4.3 to 5.1.5). On 23 December 2026 the second one was
dropped. Its features were rewritten as modules on top of 4.3.0, and work goes on here.

Where both had a solution, this repository's stayed.

## Recorded fields added

REG-0002 allows only approved fields in a recording. These are approved, as passed on by
SCANDALOUZ on 23 December 2026. Everything that reads them also works without them.

| Columns | From | Used by |
|---|---|---|
| `sector_crossings`, `sector_lap`, `sector_n`, `sector_count`, `sector_ms`, `sector_pb`, `sector_valid` | `sector` message; latched, so every row has them (REG-0003) | the game's sectors, sector consistency |
| `info.route.*` (track, closed, points, sectors) | `route` message; first row | the road, apexes, ideal line |
| `info.upgrades.*` | `car-info`; snapshot | telling tunes apart, Dyno card, setup advice |
| `info.driver` | your own row of `standings`; first row | finding your row on a race sheet |

The race fields named in [compat-format-design](0018-compat-format-design.md) (`race_reverse`,
`race_laps`, `race_position`, `race_lap_valid`, the gaps and so on) are recorded as decided
there.

## Ported

| Area | What |
|---|---|
| Delta times | the game's own lap facts: unclean and aborted laps, standing start, route key |
| Live telemetry | sector splits on the delta, Declutter for the menus |
| Race results | race sheets (CSV and signed JSON), pairing with a recording, race story |
| Laps | the game's sector times and lines, sector consistency |
| Tuning (experimental) | Dyno card with picture and text, what each change did, setup advice |
| Driving & car | tires and brakes for all four wheels, brakes glowing, brake force split, surfaces |
| Corners | player options, tightest point per bend, apex verdicts, generated ideal line |
| Maps | the game's road, zoom, line width, Surface and Brake heat |
| Pictures and video | exports in the analyzer's theme, share card, map key and pins, start and finish dialog, video options (REG-0052) |
| Rest | text to paste, Clear… with choices, Declutter, Ask Claude data and questions, help, one "what's new" note after an update |
| Site rules | settings in the extension's or userscript manager's storage (`src/common/storage/`), windows inside the site's extension overlay (`src/common/ui/page-mount.ts`): REG-0071 |

Recordings, settings and backups of 4.3 to 5.1.5 keep loading (`src/analyzer/feed-columns.ts`,
`src/analyzer/settings/former-names.ts`). Settings of 4.3.0 (on the page) and of 4.3 to
5.1.5 (in the extension) are taken over at the first start; delta times stay where they were.

## Not ported, on purpose

- **Recording stance, rating and the car's name.** This repository decided against it (they
  only change looks), so the recorder still leaves them out. The Dyno card shows rating and
  stance as labels for recordings of 4.3 to 5.1.5 that have them; they never count as a
  change of tune.
- **"Watch both" on the Tip of the session.** The card has "Open the corner" only, as decided
  for 4.5; the corner tables keep their Watch buttons.

## Open

1. **Head to head** compares the stretch both laps share, so a standing-start lap can show
   another difference than the two lap times (3.14 s against 2.64 s on one recording). It
   behaves the same in 4.3.0. The heading could say which stretch it means.
2. **Dyno values**: see [dyno-slider-findings](0015-dyno-slider-findings.md).

## Check against 4.3.0

The base is `experimental/main` at fd5919c; no file of it was removed or renamed. Its 169
tests, unedited, were run on this code: 160 pass. The other 9 state what was changed on purpose:
the approved fields (2), settings no longer in `localStorage` (2), the replay speed slider in a
module of its own, one more dependency in a table's list, five more setup values for the Dyno
card, exports that ask which theme is picked, the version number.

## Check before a release

Unit tests did not notice that five kinds of file could not be saved (REG-0054 to REG-0057).
Before 5.2.5 every button of every screen was pressed and every option of every control was
chosen, with old and new recordings, watching for errors, for "did not work" messages and for
`undefined` on the page; every saved file was opened. Do that again after a change to the exports.

## Where the old things are

- Branch `archive/blackbox-5.1.5`: the old source with its history, and under `archive/`
  the first PDF builders, screenshot, packaging and browser test scripts.
- [`src/meta/docs/`](../../src/meta/docs/README.md) and [`resources/manual/`](../../resources/manual/chapters/00-cover.html): the feature manual and its PDF build, cleaned up and
  in use.
