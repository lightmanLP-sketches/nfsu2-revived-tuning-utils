# HIST-0045 — Dyno research: what was measured and decided

- **Date:** 2026-12-28
- **Area:** analyzer / tune planner, Dyno card, Ask Claude
- **Issue:** [ISSUE-0006](../issues/0006-dyno-research-affects-analysis.md)

## 1. Automatic gearbox and unreachable revs: said, from the recording

Eight recordings were driven with the automatic (`manual` false), all with the red line at 8,500 and the limiter at
9,000. On full throttle, out of second gear and up, the median change up was at 8,250 to 8,480 rpm in every gear of
every one of them; out of first, where the wheels spin, single changes came at up to 8,790. So the revs above
the red line are used in top gear only.

The planner says at which revs the automatic changed up in the recording that a plan starts from, and that power
above that counts in top gear only (`features/gearbox.ts`). No gearbox is modelled, and nothing is said for a
tune out of a save, which does not know how its owner drives.

## 2. Slider granularity: the planner now moves by the game's steps

- **ECU and turbo columns, nitrous**: a tenth of the way from end to end (`runtime/tunegraph.c` for the columns).
  All 34 nitrous sliders in a real save sit on such a tenth.
- **Every other slider**: 3 hundredths of its span, that is 3 of the save's 200 steps, stopping at the ends. In that
  save (26 cars, 130 tunes) 154 different values lie between the default and an end; 111 are a whole number of
  such steps from the default, where chance gives 54, and 152 are when steps back from an end count too. Thirty equal
  steps from end to end, as the community has it, fit 61 (chance: 48); with the usual range that is 33 steps, so
  "30 steps" is right as a round figure.

The planner used single hundredths and could ask for a value that no press reaches. It counts presses from where
the slider was now (`stepOf` in `analysis/tune-plan.ts`).

## 3. Peaks between the nine points: left as it is

Over the 130 tunes of that save the highest power every 50 rpm is above the highest of the nine points by 0.00 hp in
the middle, 1.7 hp (0.3%) at most, and more than half a horsepower on 23. The game's own screens draw the nine.

## 4. Online caps: said, not modelled

nfsu2.xyz limits the ECU and turbo and evens out cars in races with other players only. A recording does not say
whether that was on. The planner says so for a recording with other players in it, and Ask Claude is told.

## 5. The Dyno's test run: out of scope

0 to 60 and 0 to 100 on the stand leave out grip and are not what the car does on a road. Performance tests and
race starts measure that from real driving. Nothing in the analyzer is called a test run.

## 6. Bugs the site has fixed: no change

Setups lost with autosave off and extra torque from the ECU and turbo glitch are not reproduced and not expected
anywhere: the columns keep their total, as on the fixed site.
