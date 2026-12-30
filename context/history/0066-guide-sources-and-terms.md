# HIST-0066 — Guide terminology sources for translation

- **Date:** 2026-12-30
- **Status:** applied; guide and tour translations landed in 5.12.0; new UI/widget keys added at finalization
- **Related:** HIST-0063, HIST-0064, HIST-0065

This note records where the guide wording and terminology come from, so that when the
translation layer and locale files arrive the existing translated terms can be reused
instead of inventing new ones.

## Rule

- UI labels and names in backticks (`Route`, `Reference`, `Start & finish…`,
  `Laps & runs counted`, `Head to head`, `Driving & car`, `Tuning`, `Setup advice`,
  `Tune planner`, etc.) are exact UI terms. Translate them with the same term already used
  for that control/screen in the manual and Help & guide.
- For text already present in the existing tour or in the manual, reuse the existing
  wording/translation where possible; only changed or newly added guide sentences need new
  translation.
- Do not create synonyms for established analyzer terms (for example do not rename
  `Reference`, `Display`, `Also on this screen`, `start & finish`, `Auto-crop`,
  `Common`/`Full`, `incomplete`).

## Sources used

### 1. Current user manual (main reference for prose and terms)

- `resources/user_manual/chapters/07-analyzer.html`
  - “The analyzer: getting around”, “Loading recordings”, “The top bar”, “The pinned
    toolbar”, “Tables”, “Long lists stay short”.
  - Source for global guide G1–G4: `Route`/`Car`/`Circuit mode`, `Reference`,
    `Start & finish…`, `Auto-crop start and finish`, `Start: Common / Full`,
    `Finish at … km`/`Auto`, `Display`, `Also on this screen`.
- `resources/user_manual/chapters/08-screens.html`
  - Sections: `Laps & sections`, `Head to head`, `Driving & car`, `Tuning (experimental)`,
    plus `Overview`, `Corners`, `Replay`, `Export`, etc. for the base tour steps.
  - Source for local scenarios L1, L3, L4, L5 and existing tour step descriptions.
- `resources/user_manual/chapters/11-how-numbers-are-made.html`
  - Reference/delta logic, finishes, incomplete runs, analysis explanations used when
    clarifying why a number changes or why a run is `incomplete`.
- `resources/user_manual/chapters/12-glossary.html`
  - Terms and names for measures/sections/charts.
- `resources/user_manual/chapters/13-troubleshooting.html`
  - Troubleshooting wording for missing laps, finish mismatch, `incomplete`, etc.
- `resources/user_manual/chapters/10-settings.html`
  - View levels (`Simple`/`Detailed`/`Full`/`Custom`), settings terminology.

### 2. Existing in-app Help & guide and tour

- `src/analyzer/help/tour-steps.ts`
  - Claude's existing guided tour (PR commit `6fc19391`, adapted as `ac7475f5`,
    “Analyzer: a guided tour”).
  - Base steps and wording reused/expanded by the global guide (recordings, screens,
    view levels, top bar, Overview, laps count, Reference, Corners, Replay,
    Driving & car, Tuning, Export, Help).
- `src/analyzer/help/guide.ts`
  - Help & guide screen: getting started, screen descriptions, calm screens,
    troubleshooting. Source for wording/terms shown in the in-app help.
- `src/analyzer/help/content.ts`
  - `TABHELP`, `COLHELP`, `(?)` help entries (including `Laps/Runs counted`).
- `src/analyzer/help/tips.ts`
  - Existing per-control help/tips terminology.

### 3. Exact UI/control strings in source

- `src/analyzer/index.html`
  - Top-bar labels/buttons: `Route`, `Rename`, `Car`, `Circuit mode`,
    `Auto-crop start and finish`, `Start`, `Finish at`, `Auto`, `✂ Start & finish…`.
- `src/analyzer/ui/cropper.ts`
  - `Start & finish` dialog strings (`Set finish to match`, `Apply`, etc.).
- `src/analyzer/display/laps.ts`
  - `Laps: … counted ▾` / `Runs: … counted ▾`, `Show here`, `Count`, `⊘`, recording
    checkbox, quick filters.
- `src/analyzer/screens/laps.ts`, `versus.ts`, `driving.ts`, `tuning.ts`, `settings.ts`
  - Section/column names and descriptions: `Section by section`, `Where the time goes`,
    `Columns`, `Rows`, `Value`, `Head to head`, `Technique`, `Gears & shifting`,
    `Car & grip`, `Nitrous use`, `Race starts`, `Setup advice`, `What each change did`,
    `Tune planner`, `Time trend`, `Tunes tried`, `Performance tests`.
- `src/analyzer/settings/levels.ts`
  - View level names and descriptions: `Simple`, `Detailed`, `Full`, `Custom`.
- `src/analyzer/ui/toolbar.ts`
  - `Reference`, `Display`, `Laps/Runs counted`, local dock controls.

### 4. Developer walkthrough / new guide scenarios

- `context/history/0064-guide-usability-notes.md`
  - Raw findings from the developer walkthrough.
- `context/history/0065-guide-scenarios.md`
  - Final guide scenarios and step wording (global G1–G4 and local L1–L5).
- These are the only **new** guide texts not yet present in the manual/Help & guide;
  translate them after the existing terms are fixed, matching the established labels
  above.

## Scenario → source map

| Scenario | Primary source for terms/wording |
|---|---|
| Base tour (Claude) | `help/tour-steps.ts`, `help/guide.ts`, `08-screens.html` |
| G1 Route & Reference | `07-analyzer.html`, `index.html`, `ui/toolbar.ts`, `help/content.ts` |
| G2 Cut / Auto-crop / Common-Full / Finish | `07-analyzer.html`, `index.html`, `ui/cropper.ts`, `11`/`13` manual chapters |
| G3 Laps/Runs counted | `07-analyzer.html`, `display/laps.ts`, `help/content.ts`, manual `Laps & sections` section |
| G4 View levels / Display / Also on this screen | `07-analyzer.html`, `10-settings.html`, `settings/levels.ts`, `ui/toolbar.ts`, `help/guide.ts` |
| L1 Laps & sections | `08-screens.html` → `Laps & sections`, `screens/laps.ts`, `help/content.ts` |
| L2 Start & finish detailed | `07-analyzer.html`, `ui/cropper.ts`, `index.html`, `11`/`13` manual chapters |
| L3 Head to head | `08-screens.html` → `Head to head`, `screens/versus.ts` |
| L4 Driving & car | `08-screens.html` → `Driving & car`, `screens/driving.ts` |
| L5 Tuning | `08-screens.html` → `Tuning (experimental)`, `screens/tuning.ts` |
