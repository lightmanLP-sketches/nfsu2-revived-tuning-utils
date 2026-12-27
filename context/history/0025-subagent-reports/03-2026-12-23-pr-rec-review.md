# 03 — pr-rec-review

- Subagent: `pr-rec-review`
- Completed: `2026-12-23T15:05:00.000Z`
- Source order: 3

---

Reviewed `git diff c5606b4..pr/blackbox-5.2` on the recorder/telemetry/live delta paths (read-only; no files changed).

**Findings**

- **minor** — `src/blackbox/delta/DeltaTracker.ts:228-232` (pick branch): an unclean (`inv`) picked lap is still passed to `loadLater()`/`warm()` before the `picked?.inv` check. It is not raced afterwards, but its points are needlessly hydrated from storage; the `inv` guard should come before loading. Partly guarded by `delta-game-facts.test.ts` (asserts not raced, not that it is not loaded).
- **minor** — `src/blackbox/delta/DeltaTracker.ts:293-296` (`finishUnclean`): `flash.best` is inherited from the previous lap's flash (`this.flash?.best ?? null`) rather than cleared. The delta part hides it behind the note, but any other `flash.best` consumer gets a stale delta for an unclean lap. No test guards this.
- **minor** — `src/blackbox/recorder/LapRecordGuard.ts:11-30`: `lapOk` validates neither new persisted `rkey` (unbounded/non-string allowed) nor `inv` (any truthy allowed). Older records still load, but restored/shared data is not shape-checked. No test guards this.
- **minor** — `src/blackbox/recorder/TrackData.ts:70-74`: `outlineFacts` writes `route.sectors` including the trailing `1.0000` finish share (test input `[0.3333, 0.6667, 1]`), while `analyzer/track-outline.ts` filters shares `< 1`. Redundant and schema-inconsistent across the boundary; currently masked by the consumer filter. `recorder-track-data.test.ts` covers the analyzer side only.
- **nit** — `src/blackbox/delta/DeltaTracker.ts:415`: unclean detection only inspects `before.message.race.lapValid`, so a lap whose only `lapValid:false` appears on the lap-increment/finish sample stays clean. Likely fine given game semantics; test only covers a continuous false span.
- **nit** — `src/common/bridge/FeedBridge.ts:32-36`: `standings` (all racers' names) is filtered only from the document bus, but still dispatched on the relay window event, so the “recorder only” comment is slightly inaccurate. Nothing extra is stored; `recorder-track-data.test.ts` guards the real privacy contract.
- **nit** — `src/live/sector-splits.ts:38-42`: `splitTime(59999)` yields `"60.00"` instead of `"1:00.00"` at the boundary. Untested.

**Verified OK**

- `src/common/telemetry/compat-in.ts` and `compat-out.ts` unchanged; new canonical `sector_*` columns and `v3-blackbox.ts` mappings match recorder output.
- Recorded fields match `context/history/0024-0024-blackbox-5-port.md`: `sector_*` latched per REG-0003, `info.route.*`, `info.upgrades.*`, own `info.driver` only (sanitized, other racers never written).
- Sector latch and sparse-column padding guarded by `recorder-track-data.test.ts`; route discarded on track mismatch.
- Delta: `inv` excluded from best/newest/ideal/target/pruning; aborted lap abandoned; standing-start override; `rkey` isolation with old-key compatibility — all guarded in `delta-game-facts.test.ts`.
- Live sector splitting logic and settings handoff covered by `sector-splits.test.ts` and `settings-exchange.test.ts`.
