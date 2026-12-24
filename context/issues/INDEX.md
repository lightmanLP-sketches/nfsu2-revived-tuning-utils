# Issues index

Complaints from the developer and from users are tracked here, one file per issue:
`NNNN-slug.md`. The agent may record an issue on their behalf, but its source is always
`developer` or `user` — never `agent`. Problems found by the agent itself are not issues;
when verified they go to `context/regressions/`.

## Conventions

- IDs are stable (`ISSUE-0001`, `ISSUE-0002`, ...); do not renumber old entries.
- Record `Source: developer` or `Source: user`, the original complaint in their words,
  area, status (`open`/`fixed`/`wontfix`) and a short reproduction or note.
- Add every issue as a row in the table below.

| ID | Issue | Source | Status | Area |
|---|---|---|---|---|
| [ISSUE-0001](0001-one-shared-settings-and-recordings-storage.md) | Settings and recordings must share one storage across all builds | developer | fixed | storage / settings / recordings |
| [ISSUE-0002](0002-widget-deltas-bundle-blackbox.md) | Experimental live widgets drag Blackbox delta code with them | developer | fixed | live telemetry / experimental widgets / delta architecture |
