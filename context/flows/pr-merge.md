---
name: pr-merge
description: PR review and integration into experimental/main, then merge into master.
---

# PR Merge flow

Used to review and integrate a PR into `experimental/main`, without losing behavior,
formats, tests or context.

## 1. Warmup

```warmup
laws: {
  "action": "add",
  "items": [
    {
      "kind": "law",
      "text": "During PR review, handle one PR commit at a time: first describe the current commit in .tmp/review-current-commit.md using the commit review template, count remaining commits, then cherry-pick and adapt it immediately; wait for the user's full review of this commit changelog and primary adaptation before moving to the next original PR commit."
    },
    {
      "kind": "law",
      "text": "When reviewing/adapting a PR commit, compare it against the full PR review including later commits touching the same files; do not revert or duplicate later PR changes."
    },
    {
      "kind": "law",
      "text": "In PR review, regressions that come from the PR keep their original IDs; newly invented regression records use the 90000 range."
    },
    {
      "kind": "law",
      "text": "During PR review, files covered by Git LFS must be committed or updated as LFS pointers from the start; never commit raw Git blobs or parallel non-LFS copies of the same binary in history."
    },
    {
      "kind": "law",
      "text": "Before PR review, inspect every commit of the whole PR and the whole diff; write an overall numbered summary from aggregated commit names/descriptions and the full diff, and orient later review by that overall summary and whole diff rather than isolated commits."
    },
    {
      "kind": "law",
      "text": "Number the review commits yourself sequentially (Review 1: ..., Review 2: ...)."
    },
    {
      "kind": "law",
      "text": "During PR review, also check against merge conflicts: commits/changes not included in the PR must be checked against the initial whole-PR overview and recorded, and rechecked at finalization and refactoring."
    },
    {
      "kind": "law",
      "text": "During PR review, check every analyzer calculation against the game sources under .local/game-sources/ (lifted SPEED2.EXE, revived-web runtime notes, nfsu2-re docs) and record the verification in history/tests."
    },
    {
      "kind": "law",
      "text": "During PR finalization, run each finalization analysis in its own separate agent: one agent per analysis, never combine several analyses in one agent."
    }
  ]
}
```

## 2. Branches and setup

1. `experimental/main` is the integrating branch; this flow works only on it and PR
  branches.
2. Load the PR under a separate `pr/<name>` branch when possible; review it commit by
  commit onto `experimental/main`.
3. Review and finalization end on `experimental/main`. Never touch `master`, another
  branch's worktree, or run merge/rebase/push/pull from this flow.
## 3. Whole PR overview first

Before reviewing any individual commit:

1. Look at **all commits of the whole PR**: read every commit name, message and
   description, and inspect the **whole diff** across the PR, not isolated commit slices.
2. Aggregate the commit names/descriptions and the whole diff into the PR’s overall
   feature and architecture picture: group changes by subsystem (formats, recorder,
   analyzer, settings, build, docs/manual) and note what is added, changed or removed.
3. Write this initial overall summary to `context/history/<pr>-review.md`, numbered at
   feature/architecture level, and register it as the next `HIST-NNNN` in
   `context/history/INDEX.md` (ascending date order, unique, no duplicate record). Later
   review orients by this summary and the whole diff, not just by individual commit diffs.
4. Keep the overall summary updated as commits are reviewed.
5. **Review against merge conflicts:** identify commits/changes that may not be in the
   PR (for example conflict resolutions or base commits that did not enter the PR):
   check them against the initial overall PR run/summary and record them in history.

## 4. Commit-by-commit review

For each PR commit:

1. **Describe the commit first, before adapting.** Update
   `.tmp/review-current-commit.md` for the current commit only, using the template below.
   Count the commits left in the PR. Do not paste diffs or long line-by-line code lists;
   describe features and architecture.
2. **Check the full PR context.** Compare the current commit with later PR commits that
   touch the same files, so a later change is not accidentally reverted or duplicated.
   Record what later commits add, replace or override in the notes' **Future commits**
   section (omit that section when there is none).
3. **Cherry-pick the PR commit as its own commit.** Keep the original PR commit; apply
   review changes on top as separate numbered review commit(s).
4. **Adapt immediately in numbered review commit(s)** (`Review 1: ...`,
   `Review 2: ...`), including the first adaptation pass. Number the review commits
   yourself. Moving to the next original PR commit waits for the user's full review of
   this commit changelog and primary adaptation.
   Resolve conflicts against the current architecture and check during adaptation:
   1. Classify changes: recording fields/format, format version/standard/manifest,
      analyzer-only reading, documentation/tooling.
   2. Check locked format versions and manifests against actual code behavior.
   3. Reject dotted field names in recording/format; canonical names stay site/CSV-style.
   4. Require explicit approval for fields that are not game physics and have no
      practical use.
   5. Keep regression IDs that come from the PR; new regressions invented during PR
      review use the `90000` range.
   6. Add/update files covered by Git LFS only as LFS pointers; never raw Git blobs or
      parallel non-LFS copies in history.
   7. Add or update a regression guard/test for every behavior change.
   8. Check every analyzer calculation against the game sources under
      `.local/game-sources/` (lifted `SPEED2.EXE`, revived-web runtime notes, nfsu2-re
      docs) and record the verification in history/tests.
   9. Run `npm run typecheck`, `npm test` and affected builds before the review commit.
5. **Update records:** `.tmp/review-current-commit.md` adaptation notes, the numbered PR
   summary in `context/history/<pr>-review.md`, and any new `context/regressions/`.
6. **Compact context** before moving to the next commit when the user's compact threshold
   is reached; the most convenient compaction point is right before moving to the next
   commit. Only smart compaction is allowed (tool exclude or free-hand like) — if smart
   compaction is unavailable, do not compact. Keep important details and laws.

### Commit review template

Template categories (the live file is `.tmp/review-current-commit.md`). Write the notes in the
language the user speaks.

    # PR review notes — current commit

    **Change categories**
    - **Blackbox recording** — fields/facts the recorder actually writes to the saved file.
    - **Standard / versions** — formats, manifests, compat tables, ZIP and format versions.
    - **Analyzer understands** — reading/parsing existing/old data only; recording unchanged.

    ## N. `<commit>` — <short title>

    **Commits left in PR after current:** K

    **Blackbox recording**
    - ...

    **Standard / versions**
    - ...

    **Analyzer understands**
    - ...

    **Other**
    - ...

    **Future commits**
    - ...

    **Review adaptation on experimental/main**
    - ...

## 5. History and summary

1. Keep a running, numbered PR history file under `context/history/` (registered as the next
  `HIST-NNNN` in `context/history/INDEX.md`) with the full diff
  description at feature/architecture level: what each reviewed commit adds, changes or
  removes, and what was rejected/adapted.
2. Update the PR summary after every reviewed commit; at the end, reconcile it with the
  final branch state.
3. Record every new or updated regression under `context/regressions/NNNN-slug.md`, update
  `context/regressions/INDEX.md`, and link it from the PR history/summary and the affected
  review note; keep IDs stable (PR regression IDs unchanged, newly invented PR-review
  records use the `90000` range).
## 6. Finalization on experimental/main

1. Before the refactoring pass, clean up the laws: remove redundant/outdated entries and
   keep only what the refactoring needs.
2. After all PR commits are reviewed, run the whole-result refactoring pass from
   `context/flows/refactoring.md`.
3. Re-check commits/changes not included in the PR (including merge-conflict resolutions
   and base commits that did not enter the PR) against the initial overall PR
   run/summary; record or refactor anything missing.
4. Re-run the complete checks: `npm run typecheck`, `npm test`, all affected builds and
   target checks.
5. Update the final summary, history entries, regressions and laws/warmup notes.
6. **Finalization analyses run in separate agents:** each finalization analysis gets its
   own separate agent — one analysis per agent, never several analyses combined in one
   agent (for example: whole-result refactoring pass, non-PR changes and merge-conflict
   audit, game-source calculation verification, format/manifest/LFS/regression audit,
   final checks and documentation audit). Collect each agent's findings and apply them
   yourself.

## 7. Documentation update

The manual is the user-facing feature manual: its source lives in `resources/user_manual/` and
it is built into `BLACKBOX-<version>-feature-documentation.pdf`. It describes the current
version, not the changelog.

1. If behavior, UI, settings, formats or workflows changed, update the manual source in
   `resources/user_manual/`.
2. Retake affected screenshots with `src/user_manual/screenshots.py` when the analyzer UI
   changed.
3. Record released feature documentation PDFs in `context/history/0021-specs/` only as
   history; do not commit build output (`build/`).
Finalization ends on `experimental/main`; report the finished state and stop.
