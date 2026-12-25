# REG-90014 — Issue history was rewritten instead of appended

- **Status:** fixed
- **Area:** context / issues history
- **Source:** BLACKBOX 5.4.1 PR edit to `context/issues/0003-analyzer-invented-calculations-not-game-grounded.md` (`b10b79a`) replaced the original open-items list with new conclusions.
- **Guard:** `src/meta/tests/issue-history.test.ts` (generic for any `context/issues/NNNN-*.md`: checks changed issue files in the working tree or the last commit against the previous version; only appending and status-line edits are allowed).

## What regressed

Adding the answers to ISSUE-0003 replaced the original "Open items" wording with the new
conclusions. Earlier information about what was originally reported and what was still open
disappeared from the issue record.

## Fix

`context/issues/0003-analyzer-invented-calculations-not-game-grounded.md` keeps the original
complaint, audit source, open items, feed reconciliation, earlier resolutions and desired
outcome unchanged, and appends the new conclusions afterwards in chronological order, preserving
the author's wording. Issue files must remain append-only history: each new conclusion comes
after the previous one; losing information from an issue is a regression.

## Repeated during BLACKBOX 5.4.1 PR review (5.3.0 commit)

Cherry-picking `e4d5750` changed ISSUE-0003's earlier "Answers after public-source check" and
replaced "Needs the lifted game code" in place, duplicating conclusions already appended below.
The earlier text was restored; the 5.3.0 conclusions were already present as appended history.
The append-only guard above now checks the working changes or the last commit against the previous
version.
