# REG-0005 — A channel absent from the file was reported as measured zero

- **Status:** fixed
- **Area:** analyzer / telemetry channels
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

A channel absent from a recording was reported as a measured zero, producing claims such as "no wheelspin, no lockup, no impacts". Absent is not the same as measured as zero.

An absent channel is `null` now, which `format.num` already draws as `–`.
