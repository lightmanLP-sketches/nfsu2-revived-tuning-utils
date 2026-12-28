# ISSUE-0006 — Dyno research findings that may affect the analyzer need a decision

- **Source:** agent-sourced by dev
- **Status:** fixed
- **Area:** analyzer / Dyno / research follow-ups

## Complaint

The Dyno research uncovered findings that may affect the analyzer, so they need to be
thought through and decided on.

Review the Dyno research (web/changelog findings compared with the current analyzer model) and decide what affects the analyzer and should be handled or explicitly scoped out.

## Context

The comparison is recorded in
[0040-blackbox-5.4.1-pr-review.md](../history/0040-blackbox-5.4.1-pr-review.md), section
**Dyno web research vs PR implementation**. The analyzer currently reconstructs the
in-game Dyno screen values (`DynoCard`, `CarTuning`, `TunePlan`, `TunePlanner`) from
recorded car data and the game's own tables; it does not simulate the standstill Dyno
test run.

## Items to think through

1. **Automatic gearbox and unreachable rpm** — the community reports that an automatic
   does not reach ~9k rpm. `TunePlan`/`TunePlanner` compute gear speeds at `redLine` and
   can show benefit from high ECU/turbo columns without any automatic-gearbox model or
   warning. Decide whether to model this, warn, or state it as a limitation.
2. **Slider granularity** — our planner controls use `NOTCHES = 100` (hundredths); the
   research describes 30 steps for sliders and 10 for curve bars. Verify against the game
   whether our finer steps can show values the player cannot set in the game; if so,
   values labelled “Set in the game” are wrong.
3. **Peak moment/power precision** — `DynoCard` and `TunePlan.peakPower` pick the maximum
   over the nine curve points; the reference project searches peaks in 50 rpm steps.
   Measure whether peaks between the nine points differ enough to matter.
4. **Online web-only caps and balancing** — the live site changelog says the ECU/turbo
   cap applies only in races with other players (offline is as the original), and online
   balancing has separate Dyno-related fixes. Check whether recordings from online races
   can contain a capped/modified curve while our slider rules assume the offline game,
   and decide how such recordings should be labelled or analysed.
5. **Standstill Dyno test run scope** — the game's Dyno test run (0–60/0–100, 1/60 s
   step, no traction limit) is not modelled; the analyzer shows the static Dyno screen
   values. Decide whether any test-run figures are in scope or remain explicitly out of
   scope.
6. **Bugs fixed on the live site** — do not treat fixed game bugs as expected analyzer
   behaviour. The live `nfsu2.xyz/changelog.json` lists:
   - 2026-11-08 `314555b`: Dyno setups are kept with autosave off (original PC `runtime/dyno.c`
     save bug fixed in the web version; untouched PC v1.2 still has it);
   - 2026-11-10 `943ee537`: the old ECU/turbo glitch no longer gives extra torque.
   The analyzer does not reproduce those bugs and follows the fixed save/tuning model;
   keep this distinction explicit.

## Desired outcome

For each item: verify against the game/site where possible, then either implement the
shared rule/warning, or record the decision that it is out of scope with the reason.

## Conclusion (2026-12-28)

All six items are decided, with the measurements, in
[HIST-0045](../history/0045-dyno-research-decisions.md): the automatic gearbox is said from the recording, the planner
moves by the game's own steps, peaks between the points differ by at most 0.3% and stay as they are, online caps are
said and not modelled, the test run is out of scope, and the bugs the site fixed are not reproduced.
