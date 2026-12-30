---
name: refactoring
description: Real refactor of a subsystem, PR result, or parts layout.
---

# Refactoring flow

Use when a subsystem, PR result or `parts` layout needs a real refactor rather than a
cosmetic cleanup.

## 1. Design first

- Understand the current behavior and the reference implementation before changing code.
- Rewrite with OOP/clean architecture in mind: explicit classes, modules, interfaces and
  dependency boundaries, not hidden shared-scope state.
- Restructure responsibilities, not just formatting or renaming.
- Use meaningful domain names for variables, fields, classes and files; remove cryptic
  abbreviations and historical letter soup.
- Use TypeScript with explicit types at public boundaries; avoid `any`, unchecked casts
  and `@ts-ignore`.
- Treat `parts`/shared concatenation modules as a priority: split them into real typed
  modules with clear ownership.
- Use subagents actively for research tasks and work through their review: parallel
  exploration, source/diff analysis, behavior comparison and focused review are valid
  delegation; verify their findings and integrate them critically.

## 2. Preserve and verify behavior

- Identify existing tests and regression guards before editing; add missing guards for
  the contract being refactored.
- Compare the new implementation with the reference implementation where one exists.
- Run the full verification set:
  - `node`/`npm test` and `npm run typecheck`;
  - Playwright checks where UI/behavior is involved;
  - all affected regressions;
  - builds for every affected target (extension, userscript, standalone analyzer,
    converter, widgets).
- Test across all targets, not only the default one.

## 3. Analyze diffs

- Review code diffs for accidental behavior changes, leftover debris, dead code and
  naming drift.
- Review build diffs: generated artifacts, manifests, target layout and size changes;
  compare before/after where practical.
- Do not hide changes behind minification or build output; keep sources readable.

## 4. Finish

- Remove debug logs, temporary scripts, commented-out code and generated artifacts.
- Update docs/context/history and record new regressions or guards discovered during the
  work.
- Update the summary and record any durable laws learned during the refactor.
