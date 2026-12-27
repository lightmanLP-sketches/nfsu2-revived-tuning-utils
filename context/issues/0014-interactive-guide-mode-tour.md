# ISSUE-0014 — Interactive guide mode / tour for the analyzer

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / onboarding / help & guide / accessibility

## Complaint

> interactive guide mode/tour for analyzer. low-mid priority accessability

## Context

The analyzer currently has a static Help & guide screen (`src/analyzer/help/guide.ts`, copy in `content.ts`) plus `?` tips. There is no interactive guide mode/tour that walks a user through the analyzer's workflow and screens on the loaded data. (The 5.4.3 whats-new copy only mentions the existing Help & guide; confirm at implementation time whether any partial tour exists.)

## Desired outcome

Low-to-mid priority accessibility: add an interactive guide/tour mode that introduces the analyzer and its main workflow (load/record -> Overview -> Corners/Replay -> Tuning/Where to find time) step by step, highlights the relevant controls/screens, supports next/back/skip, works with the existing Simple/Detailed/Full/Custom views, and does not block normal use. Keep it easy to dismiss/remember and keep the static Help & guide in sync where copy overlaps.
