# ISSUE-0010 — Review the context given to Claude for analyzer reviews (game values and game systems)

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / Claude reviews / game values / game systems context

## Complaint

> we should review context that we provide for claude reviews with analyzer. on the game values and general game systems information

## What to review

Review the context the project provides when Claude reviews or analyses with the analyzer, covering the game values and general game systems information it contains:

- Are game values tied to their verified sources (game docs/snapshots, lifted game code, the game's own language/tuning descriptions, feed contract) instead of being presented as game facts when they are analyzer heuristics?
- Does the context cover the general game systems that affect a review (tuning/Dyno sliders and parts, gearbox/final drive, handling balance, brakes, nitrous, hydraulics, race modes/rules where relevant)?
- Does it clearly separate what is measured from telemetry, what comes from game files/docs, and what is analyzer or race-practice policy?
- Are gaps, uncertain items and scope limits stated so Claude does not invent values or attribute unsupported behavior to the game?

The audit should cover both the context loaded for reviews/verification and the data/prompt context used by the analyzer's Ask Claude flow (`src/analyzer/claude.ts` and its brief), so the same standards apply everywhere.

Related: ISSUE-0003 (analyzer invented calculations not game-grounded), `context/history/analyzer-v5-game-verification.md`, and the game-docs snapshots.

## Desired outcome

Audit the context against the game sources and update or replace inaccurate, missing or ambiguous game-value and game-system information. Keep analyzer heuristics explicitly labelled and sourced where they remain.
