# REG-0076 — Telemetry saves blocked the game main thread

- **Status:** fixed
- **Area:** blackbox / recorder save, telemetry compat export, browser download
- **Source:** `src/blackbox/ui/control.ts`, `src/common/io/BrowserDownload.ts`, `src/common/telemetry/compat/`
- **Guard:** `src/meta/tests/async-telemetry-write.test.ts` — sync/async CSV, JSONL and compressed ZIP output equality, v3/v4 round-trip, animation-frame yield, and event-loop heartbeat during a large ZIP export.

## What regressed

Saving a take in the default compressed ZIP format ran CSV parsing, Parquet
encoding and `zipSync(..., { level: 6 })` synchronously on the page's main
thread. A long take froze the game until encoding finished, with no chance to
interact or cancel. JSONL export built its full text synchronously too.

## Fix

All telemetry write paths gained cooperative async variants that yield between
CSV slices/rows, JSONL rows, metadata chunks, Parquet columns/pages and ZIP
chunks/stream copies. The recorder Save path (and `BrowserDownload.saveTake`)
now awaits them; sync APIs remain for tests, converter and offline callers.

The cooperative yield must be a timer task: `scheduler.yield()` and MessageChannel continuations starved timer callbacks in the Playwright Firefox check (0 ticks over 600 ms), so `CooperativeWork` previously used `setTimeout(0)`. For visible tabs it now yields through `requestAnimationFrame` so the page and live overlay keep drawing during userscript saves; hidden tabs keep the timer fallback.
