# Hydraulic launch / wheelie at a race start

Research note for the ANALYZER-MERGE follow-up **Hydraulic boost at start
(launch)**. Read-only investigation of game sources, revived-client runtime,
feed documentation and speedrun guides. No recorder or analyzer code changed
here.

## What the trick is

Two speedrun.com guides describe related hydraulic tricks:

- **Wheelies** (Ewil, guide `5wjqq`):
  https://www.speedrun.com/nfsu2/guides/5wjqq
  - With hydraulics installed (level 1-3, level 3 best), the player can use
    hydraulics at the start of a race for faster acceleration.
  - Basic launch: hold hydraulic pressurize + brake/reverse to raise the rear
    of the car to maximum height, release both; hold gas; when the countdown
    reaches `1`, add nitrous and hydraulic bounce.
  - Advanced 5-speed Corolla (easy mode): as the countdown starts, hold gas +
    hydraulic bounce; the car bounces three times; add nitrous near the race
    start; shift to 2nd around 60-70 km/h and hold nitrous through 3rd. If the
    third bounce is synced with the start, the guide reports a burnout wheelie
    bonus of roughly +300..+500 (up to about +500 to +1000), but says the game
    often does not count the wheelie, in which case no nitrous is awarded.
  - Hard-mode variant: pressurize + gas to raise the front slightly, then
    bounce from countdown `2`; second bounce synced with the start.
  - Result depends on FPS (lower is better according to the guide), grip and
    gearing; the guide calls it practice-heavy and not deterministic.
- **Buffering instant wheelies during loading screens** (Jigsaw, guide `ktyf0`):
  https://www.speedrun.com/nfsu2/guides/ktyf0
  - Hold Down Shift on a controller + Hydraulics Bounce on keyboard during a
    loading screen, time gas manually when loading ends, then shift into 1st
    after revving to roughly 5000 rpm for instant wheelies in free roam.
  - Requires keyboard + controller because keyboard cannot buffer up/down
    shifts while using hydraulics; used to speed up free-roaming.

The first guide is the race-start launch case this task is about. The second
is a related loading-screen input buffering trick, not the same start logic.

## What the game code does

Source basis: lifted/recompiled C under `.local/game-sources/gen-local`, runtime
comments in `.local/game-sources/revived-web`, and the IDC/struct dumps in
`.local/game-sources/nfsu2-re`. Function names such as `sub_00407400` are lifted
names, not original symbols.

### Availability and race restrictions

- `sub_00407370` (`.local/game-sources/gen-local/shard_0031.c:354-440`) checks:
  - hydraulic master enable `G_HYD_ON` (`0x007e94a0`);
  - race-type restrictions via `G_DRIFTRACE` (`0x0089e7d9`), debug drift switch
    (`0x00890104`), Street X short-track byte at `G_RACEPARAMS + 0x43`
    (`0x0089e7e3`), and Street X debug switch (`0x0089010c`);
  - vehicle speed via `Car + 0x430` scaled by the game's speed factor.
- The drift byte and Street X flag are documented in
  `.local/game-sources/revived-web/runtime/drift.c:7-8,173` and
  `.local/game-sources/revived-web/runtime/discord.c:812-813`.
- Drag has its own flag `G_DRAGRACE` at `0x0089e7d8`
  (`revived-web/runtime/drift.c:172`), **not** tested by `sub_00407370`.
  Therefore the code does not block hydraulics in drag races; drift and
  Street X are blocked. Free roam has no race flag blocking it.
- `hydraulics.state` in the feed is the coarse readiness summary:
  - `none`: no hydraulics fitted (`RideInfo + 0x581 == 0` and debug override
    `G_HYD_LEVEL 0x007e949c <= 0`);
  - `locked`: fitted but disabled by `G_HYD_ON`, a blocked race mode, or above
    the speed threshold;
  - `ready`: allowed and at or below the low-speed threshold.
  From `revived-web/runtime/web/status_web.c:176-189`, the readiness threshold
  is **10 mph** (~16 km/h).

### Press timing and active mode

- `status_web.c:161-168` documents the input rules:
  - a hydraulic key press is accepted only while the car is roughly **below
    30 mph** (~48 km/h);
  - the action actually starts **0.22 s after the press**, but only if the car
    is then at **10 mph or less** and hydraulics are allowed;
  - a key held from above 30 mph never starts hydraulics.
- `sub_00407400` (`.local/game-sources/gen-local/shard_0000.c:315-679`) owns the
  per-car hydraulic controller: press/hold timers, wheel selection and the
  active mode byte. `sub_004078a0` (`.local/game-sources/gen-local/shard_0004.c:363-395`)
  dispatches the 10 hydraulic input events (`0xA5..0xAE`); the input handlers
  record press/release and per-wheel directions.
- `sub_00407a30` (`.local/game-sources/gen-local/shard_0011.c:429-1022`) applies
  the hydraulic state to the car and writes `Car + 0x438`; per-wheel hydraulic
  state comes from `sub_005ed470`
  (`.local/game-sources/gen-local/shard_0019.c:36647-36663`): `0` down, `1` up,
  `2` rising, `3` lowering when active.
- The runtime describes the physical effect as lifting the body off its
  wheels / changing wheel heights: `revived-web/runtime/roam_game.c:67-70`,
  `revived-web/runtime/roam_core.h:391-394`. Wheel height/suspension values
  `wz[4]` include both suspension and hydraulics; `Car+0x408` carries each
  wheel's hydraulic/landing state.
- No direct engine torque, power, mass or grip multiplier was found in the
  hydraulic controller. The effect is through chassis/suspension geometry,
  wheel contact and load transfer. The claimed faster start is therefore not
  a hidden constant power boost; it can come from a brief wheelie/contact
  change and, mainly, from the Racebreaker reward below. The guide's
  deterministic-sounding launch is not guaranteed by code.

### Why nitrous / “burnout bonus” appears

- Feed fields `hydraulics.state`, `hydraulics.mode` (`off`, `pressurize`,
  `bounce`) are documented at `context/game-docs/snapshots/2026-12-21/feeds.txt:233-234`; session CSV can carry
  them if the recorder keeps the `hydraulics` object
  (`src/blackbox/recorder/RecorderFields.ts:27-44` includes it, and
  `src/lib/csv.ts` flattens nested keys to `hydraulics.state` /
  `hydraulics.mode`).
- The game's Racebreaker system refills nitrous for style actions. The game
  strings include `STYLE_BURNOUT` (`D7832E9E`) and hydraulic styles
  `STYLE_HYDRAULIC_BOUNCE` (`A57BEB8F`) / `STYLE_HYDRAULIC_EXTEND` (`AD1D90BB`)
  (`.local/game-sources/nfsu2-re/docs/enums.html` and `language_english.txt`).
- `sub_006016a0` (`.local/game-sources/gen-local/shard_0008.c:40138-40340`)
  calculates a style/bonus amount and calls `sub_00592640`, which adds it to
  the car's nitrous store (`NOS + 0x41c`, clamped by `NOS + 0x414`)
  (`.local/game-sources/gen-local/shard_0011.c:31631-32020`). This confirms the
  nitrous-refill mechanism; the exact mapping of every style event to its
  award amount is not decoded here.
- Thus the guide's “burnout bonus” is consistent with Racebreaker awarding
  nitrous for a counted burnout/hydraulic style action. The game can fail to
  count the wheelie, matching the guide's warning that many attempts give no
  nitrous. Any analyzer claim of “faster launch” should distinguish:
  1. a direct motion effect from raised/unloaded wheels and wheelie geometry;
  2. a nitrous refill awarded at launch;
  3. normal run-to-run variance / FPS / gearing.

## What telemetry can and cannot show

### Fields already available in full Blackbox CSV

Recorder whitelist (`src/blackbox/recorder/RecorderFields.ts:27-44`) includes
`hydraulics` and all of the wheel/motion fields. Flattened column names
include:

- `hydraulics.state`, `hydraulics.mode`;
- `speed`, `speedFwd`, `distance`, `pos.0..2`, `vel.*`, `velLocal.*`,
  `accel.*`, `pitch`, `roll`, `yaw`, `airborne`;
- `rpm`, `gear`, `throttle`, `brake`, `handbrake`, `nitrous`, `nitrousOn`,
  `boost`, `events.nitrousStarts`;
- `wheels.spin.*`, `wheels.slipLong.*`, `wheels.slipLat.*`,
  `wheels.susp.*`, `wheels.surface.*`, `wheels.ground.*`;
- `events.landings`, `events.landingSpeed`, `events.landingAir`, impacts and
  resets.

`hydraulics.state`/`hydraulics.mode` are not currently mapped into the
analyzer's canonical columns (`compat-in.ts` knows the site export and older
Blackbox fields; `src/analyzer/feed-columns.ts` `EXTRA_SOURCE` does not map
hydraulics yet). Site-export CSV/JSONL compatibility must remain unchanged:
when those columns are absent, analyzer behavior must stay as today.

### Measurable signatures for a launch analysis

1. **Start window** — find the standstill/launch transition from `speed` (or
   `race.lapTime` / `race.raceTime` when present): low speed at countdown,
   then rising speed. Compare runs at fixed elapsed time after launch and
   standard 0-60/0-100 or distance-to-speed metrics.
2. **Hydraulic use** — `hydraulics.state == ready` and `hydraulics.mode`
   changing `off -> pressurize/bounce` while stationary, plus mode duration
   and whether it is still active through launch. This is a direct usage flag;
   the feed cannot show the 30 mph press acceptance or the 0.22 s pending timer.
3. **Chassis/wheelie signature** — watch `pitch` (feed convention: radians,
   positive nose down; nose-up wheelie is therefore negative), `roll`,
   `airborne`, `wheels.ground.*`, `wheels.susp.*` changes and
   `events.landings`/`landingAir`/`landingSpeed`. Verify signs/thresholds on
   real takes before labeling it a wheelie; the guide's raise-rear-before-launch
   and bounce produce distinct wheel travel even without airborne wheels.
4. **Traction/burnout** — driven-wheel `wheels.spin` vs vehicle speed,
   `wheels.slipLong.*`/`slipLat.*` bursts, rear suspension travel and rpm
   flare; this separates a wheelspin/burnout from a clean launch.
5. **Nitrous refill** — a positive jump in `nitrous` when `nitrousOn` is false
   and `events.nitrousStarts` does not increment is the best available flag
   for a Racebreaker refill. A refill during/just after the launch window is
   evidence that the game counted a style action (likely burnout/hydraulics),
   but not proof of which style event unless more signals agree. Nitrous use
   can coincide and mask a small refill.

### Not measurable from the feed

- Internal controller values (active mode index, wheel selection, `Car+0x438`),
  exact per-wheel hydraulic state `0..3`, hydraulic force/height target.
- The 0.22 s pending-start timer and accepted-press window.
- Whether the game internally counted `STYLE_BURNOUT` or another style event,
  and its exact point award.
- FPS, grip setup (not sent by car-info; suspension sliders are player-typed
  only) and other run variance that the guide says affect success.

## Proposed analyzer behavior (future work, not implemented)

- Add analyzer-only optional columns for `hydraulics_state` and
  `hydraulics_mode` in `feed-columns.ts` (`EXTRA_SOURCE`) with the same
  approach as other recorder extras; keep `compat-in.ts` untouched so site
  exports still load. Missing columns mean “not recorded”, never a zero flag.
- Add a **Launch** view/section (or extend Performance/start data) keyed to the
  existing start window:
  - direct badge/flags: hydraulic mode used at launch, raised/rear state,
    wheelie/airborne evidence, rear wheelspin/burnout, nitrous refill;
  - numerics: time/distance to launch speed, wheelspin time or speed loss,
    peak pitch/wheel travel, nitrous delta; compare with/without hydraulic
    mode among the same route/car where possible;
  - wording: report observations (“hydraulics `bounce` before launch; nitrous
    +… without nitrous start; launch 0-60 …”) rather than asserting a
    guaranteed boost. If a refill is visible, label it “Racebreaker refill”
    unless the burnout/hydraulics signature is also present.
- Regression tests: synthetic CSV with/without `hydraulics.state`/
  `hydraulics.mode`; existing site-export fixtures unchanged; verify optional
  nimble fields ignore missing columns and don't mis-detect a zero/none state.
- Before implementing, capture real takes of: normal start, hydraulic start
  with counted nitrous bonus, hydraulic start where bonus fails, and a
  non-drag race (e.g. drift/Street X) to verify `state == locked` and that
  drag/free roam show `ready` at low speed.

## Related files

- Feed contract: `context/game-docs/snapshots/2026-12-21/feeds.txt:228-234`, `context/game-docs/snapshots/2026-12-21/feeds.txt:686-733`.
- Current recorder whitelist: `src/blackbox/recorder/RecorderFields.ts`.
- Current analyzer extra columns: `src/analyzer/feed-columns.ts`.
- Site-export compatibility: `src/common/telemetry/compat-in.ts`,
  `src/common/telemetry/compat-out.ts` (do not change conversion semantics).
- Merge ledger item: `context/history/0007-0007-blackbox-4.2-analyzer-merge.md`,
  “Hydraulic boost at start (launch)”.
