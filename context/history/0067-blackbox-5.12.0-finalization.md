# HIST-0067 — BLACKBOX 5.12.0 finalization

- **Date:** 2026-12-30
- **Area:** finalization / docs / records / versioning
- **Related:** HIST-0062 (PR review), HIST-0061 (languages), ISSUE-0027, ISSUE-0031

## Finalization analyses

Five separate read-only agents ran on `experimental/main`: refactoring review, non-PR and
conflict audit, game-source calculation verification, format/LFS/regression audit, and
documentation audit. Findings were applied in the working tree before the finalization
commit:

- `analysis/road-power.ts` now returns the engine curve it was measured against and the chart
  uses it directly; `interp` moved to `analysis/interp.ts` so analysis no longer imports from
  a feature module.
- The three delta trackers share `RunPoints` for point spacing/caps and rounding.
- Widget lap/delta rows are typed models instead of pipe-delimited strings; the settings
  service no longer uses untyped casts and the options page uses a typed mount service.
- Shared guide placement helpers (`tourPlacement`, `beside`) have source guards covering
  REG-90028/90029; CONTEXT records were updated for post-Review-30 work.
- Duplicate `REG-90027` was resolved by renumbering the sprint record to `REG-90030`;
  `languages.test.ts` now references ISSUE-0012 instead of claiming REG-90026. Post-Review-30
  fixes got REG-90031 (widget feed relay), REG-90032 (dropped-batch default route) and
  REG-90033 (Clear during loading).
- Verification records updated: HIST-0013 R-07 for the current sprint-finish policy,
  HIST-0058 for the reset tolerance, and HIST-0062 for the 0.034% gravity difference.

## Documentation and translations

- Manual chapters 03/05/07/10/13, landing page and source READMEs now describe the
  telemetry-only live widget, widget lap/delta view, Force English, shared Language page and
  local page guides. `context/flows/pr-merge.md` manual paths corrected.
- Tool locales received the 12 new guide/widget UI strings in every language (one subagent
  per language, translated contents not reviewed). ANALYZER guide translations had already
  landed in `609c2bdc`.

## Non-PR commits after Review 30

- `137b7669` implements ISSUE-0027; `f8412242` fixes the widget feed relay (REG-90031);
  `298691da` fixes default-route selection (REG-90032); `df926e6a` keeps Clear available
  while records load (REG-90033); `c7d4b5ba` adds manual pictures as LFS pointers;
  `609c2bdc` translates analyzer guides/tour; language-page follow-ups `78e43b17` and
  `ff2ed2b9`.
- `ISSUE-0027` and `ISSUE-0031` moved to fixed; `ISSUE-0026` stays open (global map render
  still has holes beyond the unclipped-map fix).

## Checks

`npm run typecheck` clean; `npm test` 529/529; `npm run build` clean at 5.13.0 (all outputs built).

## Versioning

Minor bump for every package at finalization: analyzer/blackbox/live `5.13.0`, common `5.8.0`, converter `5.3.0`, delta `5.7.0`, lib `5.2.0`; project major stays `5`. Analyzer What's new updated for the guides and widget changes.
