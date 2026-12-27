# REG-0004 — Corners and lateral G read only ang_vel_z

- **Status:** fixed
- **Area:** analyzer / telemetry channels
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

Corners and lateral G read only `ang_vel_z`, which the site's session export does not carry. An exported take therefore got zero corners and a null lateral G even though it held yaw data.

`yawRateOf()` rebuilds the rate from unwrapped `yaw` (0.93 correlation with the measured channel), and a corner found that way is labelled `derived`.
