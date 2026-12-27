# Analyzer vs game verification — v5

Working verification table for **new v5 analyzer metrics** (BLACKBOX 5 / PR 5.2).
Separate from [0013-analyzer-game-verification.md](0013-analyzer-game-verification.md), which covers the v4.2 analyzer and game/feed contracts.

Rule: a metric is not shown to the user as analysis until checked against the game.
If it is cosmetic or has no reliable game meaning, hide it from the analyzer.

| ID | Metric / claim | Where | Source data | What to check in the game | Decision |
|---|---|---|---|---|---|
| V5-01 | `Brakes glowing (s)` — seconds with a brake disc glowing (`wheel_brake_glow_* > 0.5`) | `analysis/setup-evidence.ts`, `tables/data.ts` | `wheels.brakeGlow.*` (site feed, 0..1) | Whether the glow actually corresponds to brake fade / useful performance state, and whether counting seconds above 0.5 means anything beyond the visual `Hot Glowing Brakes` effect. Compare with `brakeTemp` and `brakeFade`. | Hidden pending game verification |

## 2026-12-24 game-source/feed audit (PR 5.2 review)

Checked analyzer calculations against the latest site docs (`context/game-docs/snapshots/2026-12-21`, still current from `npm run game-docs -- snapshot`), local lifted/recompiled game sources and the test corpus. Findings and decisions:

| Area | Source / feed evidence | Decision |
|---|---|---|
| Feed surface enum | `feeds.txt` `wheels.surface`: `ROAD`, `ROAD_WET`, `ROAD_DRIFT`, `ROAD_SMOKE_1..3`, `ROAD_BRIDGE`, plus non-road materials; `NONE` is `!car`, `AIR` is airborne/not driving. | Added `analysis/surfaces.ts`; road variants are on-road, `NONE`/`AIR` are not off-road. Display strip, road outline and off-road time use the shared enum; no exact-`ROAD`-only checks. |
| Brake temperature / glowing brakes | `feeds.txt`: `wheels.hotBrakes` is the Hot Glowing Brakes flag; when false it zeroes `wheels.brakeGlow` and `wheels.brakeTemp`. `language_english.txt` gives only qualitative tuning tips, not fade thresholds. | No glowing-brake metric (already hidden in V5-01). Brake temperature remains a recorded game value; fade remains an explicitly experimental race heuristic in Setup advice, and the UI says temperature is zeroed when the game option is off. |
| Brake torque split | `feeds.txt`: `wheels.brakeTorque` is service + handbrake torque, no front/rear force formula. | Renamed the card/table/help claim to "reported brake torque" share while braking without handbrake; not called brake force. |
| Tune slider identity | `feeds.txt`: raw dyno sliders are normalized `-1..1`; in-game ranges are not documented. | Slider identity and moved-slider comparison use full JS numeric precision; `slider set` hash prints all 8 FNV hex digits. In-game 0..10 placement remains screenshot-derived and is labelled typed-from-game; not a game formula. |
| Dyno power/gearing | `mprace.c:359-440`: power = torque × rpm / 9.5493043 kW; power W → hp uses 745.7 W/hp. | Unified hp constant (`1000 / 745.7`); final-drive move detection compares raw ratios rather than 2-decimal display strings. |
| Suspension travel | `feeds.txt`: `wheels.susp` is compression in metres (+ compressed); full travel limit is not in the feed; `wheels.ground` is contact, not road material. | Wording says "maximum recorded compression", not "fully compressed/end of travel"; threshold stays experimental. |
| Game sectors | `feeds.txt`: sector fields 1-based; `valid` means clean lap; missing field is not a clean flag. | Missing `sector_valid` is not clean; all crossings of a lap must be clean before its sector times enter consistency. |
| Braking/setup advice and geometry heuristics | Game language gives qualitative directions (springs, shocks, sway bars, downforce, tire grip, brake bias, final drive, nitrous, ride height) but not the analyzer's numeric thresholds, ideal-line, road-width or corner constants. | Removed unsupported "game says raising the car adds stability off road" attribution (now race heuristic). Remaining thresholds/geometry are documented as analyzer/race heuristics, not game formulas. |
| Race sheet pairing / race story | Site race-sheet schemas verify fields; pairing tolerances and flicker/story sampling are analyzer heuristics. | Left unchanged and noted as heuristics; no game-source claim. |

## 2026-12-24 follow-up decision: remove brake-temperature analyzer output

`wheels.hotBrakes` is the game's visual Hot Glowing Brakes option; when it is off, the game zeroes `wheels.brakeTemp` and `wheels.brakeGlow`. Brake temperature therefore is not reliable physics telemetry: it is gated by a graphics/effect setting and has no confirmed practical effect on grip or braking. Keeping a note explaining that the analyzer's brake-temperature chart, hottest-brake columns, heat map mode and fade advice may be empty is not enough: those outputs would show misleading numbers or nothing for many recordings.

Decision: remove all `brake_temp_*`-dependent output from the analyzer (wheels chart, table columns, heat map mode, brake fade evidence/advice, related help and notes). Keep the raw recorded fields in the recorder format/compat unchanged; this is an analyzer feature removal, not a recording format change.

Implemented: the Tires and brakes chart/table now uses raw `wheels.brakeTorque` (`wheel_brake_torque_0..3`) per wheel / peak front-rear (no unit assumed; feed says service + handbrake torque `>= 0`). Brake-temperature chart, hottest-brake columns, `Brake heat` map mode, brake-fade advice and Hot Glowing Brakes help/text were removed.

## 2026-12-24 second check: public game sources, feed docs and about 35 recordings

Sources read: `th0mk/nfsu2-web` (the site's own source, archived 9 November 2026),
`codepdbh/nfsu2-recompiled`, `yugecin/nfsu2-re`, the feed docs snapshot of 21 December and the
game's `language_english.txt`. The recompile itself was not run: it needs the original
`SPEED2.EXE`, which no repository contains. Nothing below rests on lifted code.

| Claim | Evidence | Decision |
|---|---|---|
| `wheels.brakeTorque` is a brake force | Recordings: at a full pedal the four wheels add up to exactly 4.000 in every recording and the split never changes (0.62 / 1.38 on one car, 0.94 / 1.06 on another). The field joined the feed on 16 December, after the public source was archived. | It is the tune's balance. Shown once, as a percentage. No chart, no peak. |
| The road is 16 m wide | Recordings: 12.4% of wheel samples on ROAD are more than 8 m from the centre line, up to 21 m; SIDEWALK begins at 4.7 to 5 m. `runtime/walls.c`: its walls are career barrier lines, not road edges. No width in any public file. | Solid where driven, faint where assumed. |
| Suspension at the end of its travel | Recordings: `wheels.susp` stops at one fixed value per car and axle (0.100 / 0.110, 0.125 / 0.050, 0.125 / 0.0755 m), reached 30 to 90% of a race. | No advice from it. |
| ECU and turbo steps are `revLimit / 9` | `runtime/tunegraph.c`: a column per 1,000 rpm. `mprace.c`: the torque curve has 9 points from idle to the limit, turbo included. | Lines per 1,000 rpm; the curve keeps its 9 points. |
| Sliders of -1 to 1 are places on the Dyno | `runtime/dyno.c`: five setups of 41 bytes, 100 = untouched. The feed sends (byte - 100) / 100, a distance from the car's own default. | Never shown as a Dyno value. |
| The game says what under- and oversteer need | `language_english.txt`: only the shocks tip mentions them. Springs: stiff for smooth courses, soft for bumps. Downforce adds grip. Brake bias changes how much the car turns while braking. | Only these are credited to the game. |

## 2026-12-24 third check: the original exe and track files

The developer supplied `SPEED2.EXE` (v1.2 NA, the build of `mprace.c`), `GLOBALB.LZC` and the `TRACKS`
folder from his own copy, and the maps the site serves. They were read, and the exe's functions run in
an emulator; only derived numbers are in the repository. This replaces the rows above on the
road's width and on the sliders.

| Claim | Evidence | Decision |
|---|---|---|
| A slider's number can be shown as on the Dyno | [0015-dyno-slider-findings.md](0015-dyno-slider-findings.md) | Shown on the Dyno card, in Setup advice, in "Changed" and in the Ask Claude data. |
| The road's width | [0016-track-outline-findings.md](0016-track-outline-findings.md) | Drawn at the game's width; the assumed 8 m only where a track is not in the files. |
| What a tune change does to torque, gear speeds, top speed and brakes | Same formulas as the game, checked on random tunes | Tune planner, experimental. |
| Which sliders change the handling, and by how much | The suspension and tire code was read, not reproduced | No figure shown. |
| Front tires past 5 degrees are past their working range | The tire curve at `0x59D510`: sideways force by load and slip angle. At 2 to 6 kN a tire gives 88 to 92% of its most at 5 degrees and 92 to 95% at 6, and does not fall off after. All forces are capped by the grip circle (`0x59D600`). | The thresholds of the balance (5 and 6 degrees) stay. |
| A balance rule made from that curve would be better | Tried on three recordings: the same word every time, the same call on 81 to 96% of the samples. Where they differ (both axles sliding, the body turned in) there is nothing to say which is right. | Not changed. |
| Wheelspin and lock-up need more than a slip speed | `0x5A8280`: a tire slides from 0.5 m/s of lengthways slip | The analyzer's 1.5 m/s stays: it leaves out moments nobody could act on. |
