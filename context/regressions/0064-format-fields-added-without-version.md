# REG-0064 — Telemetry format fields were added without a new version

- **Status:** fixed
- **Area:** telemetry format / recorder
- **Source:** src/blackbox/recorder/RecorderFields.ts
- **Guard:** `src/meta/tests/format-versions.test.ts` — "every format version has a locked manifest file", "stable adapter field sets match their locked manifests", "v3 recorder extras are locked and v4 is a temporary version with justified additions"

## What regressed

A PR started adding game race fields (`race.reverse`, `race.laps`, `race.length`,
`race.position`, `race.routeKey`, `race.standingStart`, `race.lapValid`,
`race.aborted`, `race.gapAheadMs`, `race.gapBehindMs`) straight into the
recorder's stable v3 field list. A format version is locked: changing its
field set silently breaks the format contract and needs a new version release.
Any field addition is also a separate review item and must be accumulated for
approval, not slipped in.

## Rule and fix

- Stable format versions are locked (`v1-blackbox`, `v2-blackbox`,
  `v3-blackbox`, `site-csv`, `site-jsonl`, `nfsu2-telemetry`).
- Every version has its own file under `context/formats/` with its locked field
  set and, for every added field, the meaning, why it was added, what it is
  for, and why we cannot do without it.
- New fields go into a new version. During development a temporary version
  (`v4-blackbox`, `Status: temporary`, `RECORDER_FORMAT.status = 'temporary'`)
  may accumulate the additions for one approval; it must identify itself as
  temporary and must not become the norm.
- The running list of pending format changes is `context/formats/CHANGES.md`.
