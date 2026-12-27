# ISSUE-0013 — Profile race starts: measure how good a launch is

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / race starts / launch profiling / hydraulics / wheelies / multiplayer rules

## Complaint

> start profiling. something in analyzer that would give us idea of how good we start. need to analyze with game files, also we have some context in repo, also https://www.speedrun.com/nfsu2/guides/5wjqq for wheelies (hydraulics starts). Claude said that wheelies clean starts records required for task, which is understandable. also race rules for multiplayer might change things, etc.

## Context

- The analyzer already finds race starts and performance tests; their relationship is tracked in ISSUE-0008. This task asks for start/launch profiling that tells the driver how good a start actually was, not only raw 0–100/0–60-style measurements.
- Research context already in the repository: `context/history/hydraulics-launch.md` (hydraulic launch/wheelie research) and the analyzer game verification notes; verify behavior against game files where possible.
- Wheelie/hydraulics starts are part of the launch analysis: the speedrun guide https://www.speedrun.com/nfsu2/guides/5wjqq describes hydraulic launch timing and the nitrous/burnout bonus. As Claude noted, clean-start recordings with wheelies are required for this task so the signatures can be verified against real telemetry.
- Multiplayer race rules may change start behavior/rules or what counts as a valid/good start; account for them or state the scope/limitations explicitly.

## Desired outcome

Define the start-quality profile (what is measured/observed, how it is labelled, what cannot be measured from the feed), verify it against game files and clean hydraulics/wheelie start recordings where available, and implement/prototype the analyzer view once inputs, rules and multiplayer considerations are clear.
