# Delta save blocking audit — issue/regression history, write points, synchronous work and profile instrumentation

- **Date:** 2026-12-29
- **Area:** delta times / persistence, storage backends, game input responsiveness, profiling
- **Related:** ISSUE-0004, REG-0076, REG-0089, REG-0091, REG-0092, HIST-0042, HIST-0048
- **Status:** investigation; the reported userscript input loss on delta saves is **not fixed**

## 1. Scope

The user reported that delta saving still steals driving controls (WASD), with the last
pressed key sticking in the game. The game is a WebGPU racing port on the page, so a
long main-thread task or a synchronous storage call freezes input handling. Reports cover
both race lap finishes and, especially, free-roam stretch finishes.

This record collects:

1. all existing issues and regressions about async saving, storage and input blocking;
2. every delta write entry point (deferred and direct);
3. every synchronous/blocking point in those paths, by build;
4. what the 2-second `requestIdleCallback` timeout actually does;
5. the complete free-roam gate-finish flow and why it is worse than race laps;
6. the profile instrumentation added to measure the problem.

## 2. Existing issues and regressions about async save / blocked input

### 2.1 Issues

| ID | Source | Status | Area | Complaint | Cause | Fix / conclusion |
|---|---|---|---|---|---|---|
| ISSUE-0004 | user | fixed | blackbox / recorder save, telemetry export, game responsiveness | Saving telemetry as ZIP hung the game with no way to control it; asked whether all telemetry files can be written asynchronously | Whole ZIP + Parquet payload was built synchronously on the game page main thread (CSV read, Parquet encoding, `zipSync(..., { level: 6 })`); JSONL built its whole text synchronously | Cooperative async CSV/JSONL/Parquet/ZIP paths that yield every few ms (`CooperativeWork`); recorder Save awaits them. Follow-up: yield now uses `requestAnimationFrame` when the tab is visible, timer fallback when hidden. Guard: `async-telemetry-write.test.ts` |
| ISSUE-0018 | user | fixed | analyzer / UI responsiveness, loading, replay | Analyzer still blocks the UI while loading and replay lags | Synchronous loading/analysis blocks and blocking busy veil | Cooperative slicing, responsive loading/replay (adjacent to saves, not a save path) |

### 2.2 Regressions

| ID | Status | Area | What regressed | Fix | Guard |
|---|---|---|---|---|---|
| REG-0076 | fixed | blackbox / recorder save, telemetry compat export, browser download | Saving a take in ZIP ran CSV parsing, Parquet encoding and `zipSync(level 6)` synchronously on the page main thread; long take froze the game. JSONL built full text synchronously too | Cooperative async write variants yield between CSV slices/rows, JSONL rows, metadata chunks, Parquet columns/pages and ZIP chunks/stream copies; recorder Save and `BrowserDownload.saveTake` await them; sync APIs stay for tests/converter/offline | `async-telemetry-write.test.ts` — sync/async output equality, v3/v4 round-trip, animation-frame yield, event-loop heartbeat |
| REG-0089 | fixed | blackbox / best-lap offer, recorder save, delta times | On a best lap `BestLapRecorder` immediately called `this.keep.state.csv`, assembling the whole lap CSV synchronously on the game main thread. Steering held during the finish could lose its key-up and the car hit a wall. Best-lap save was always `.csv` regardless of chosen format | Finish only snapshots the lap take; CSV/JSONL/ZIP built cooperatively on Save/View with `CooperativeWork`; offer follows recorder format by default (`bestFormat: 'auto'`) with its own setting for CSV/ZIP/JSONL; button reads `Save`. Checkpoints tightened to 8 ms cadence | `best-lap-offer.test.ts`, `async-telemetry-write.test.ts` |
| REG-0091 | fixed | delta times / storage, userscript fallback, best-lap finish | Delta storage detected only `chrome.storage.local`. Userscript builds had no such API and fell back to rewriting the whole `nfsu2-blackbox-best` array through synchronous `JSON.stringify` on every lap finish. Large histories blocked game input; userscript and extension storage diverged; old `b:<id>` extension records were not migrated | All builds persist one delta lap per shared-storage record through `SettingsStorage` (extension `chrome.storage`, userscript `GM_*`, standalone IndexedDB), with idle per-lap writes and no whole-history rewrite. Versioned compat adapters migrate old `b:<id>` and old best array; old keys cleared only after successful writes | `delta-targets.test.ts`, `delta-game-facts.test.ts` |
| REG-0092 | fixed | delta times / free roam storage, game input | `RoamStore.keep()` called `write()` directly when a gate finished a stretch. It serialized the whole stretch (up to 2000 points, `best` and `newest`) with `JSON.stringify` inside the car-feed finish handler and immediately queued `settingsStorage.writeRecord`. In userscript the queued `GM_setValue` write is synchronous, so every free-roam stretch could steal game input. Unlike race laps in `DeltaRepository`, free-roam writes had no idle deferral and wrote on every finish, including a slower `newest` drive | Free-roam records are coalesced per stretch key and serialized/queued one at a time from `requestIdleCallback` (with a `setTimeout` fallback), never on the feed/finish path. Turning saving off or clearing drops pending records; in-memory `best`/`newest` still update immediately. Later unified into `DeferredRecordWriter` (HIST-0048) | `delta-free-roam.test.ts` — "free roam records are written in idle time, not synchronously on the finish path" |

### 2.3 Related history

| ID | Date | Relevance |
|---|---|---|
| HIST-0042 | 2026-12-28 | Profiling findings: Parquet row groups produced multi-second cooperative slices; row-group/page sizing changed to keep slices short |
| HIST-0048 | 2026-12-29 | Shared `DeferredRecordWriter` for delta laps and free roam; 8 ms idle budget; queues coalesced by key; drop pending on save-off/clear |

### 2.4 Assessment of those "fixes"

The fixes removed the worst old behaviour (whole-history rewrite per lap; synchronous
telemetry/best-lap CSV build), but for **delta lap and free-roam persistence** they only
**moved** the blocking work from the finish stack into an idle callback that is forced
by a 2-second timeout:

- the deferred callback still runs `JSON.stringify` synchronously on the main thread;
- the userscript backend still calls synchronous `GM_setValue` / `GM_deleteValue`;
- `SettingsStorage.enqueueWrite()` runs `backend.write()` in a `.then` microtask, so the
  serialization and the synchronous storage call happen in the **same task**, with no
  frame or input turn between them;
- `DeferredRecordWriter` checks its 8 ms budget **after** `await run()`, i.e. after the
  blocking work has already happened;
- the free-roam guard only proves that `keep()` does not call the backend synchronously
  before the idle flush; it does not prove the flush is non-blocking, nor that the
  timeout does not fire while driving.

## 3. All delta write entry points

### 3.1 Race laps (`DeltaRecordStore.write` → `SettingsStorage.writeRecord`)

`DeltaRecordStore.write()` (`src/delta/DeltaRecordStore.ts:38-44`) executes
`JSON.stringify(copy)` and calls `settingsStorage.writeRecord(recordKey(id), text)`.

| Entry point | Trigger | Path | Deferred? |
|---|---|---|---|
| `DeltaLapStore.keepBest()` | Clean lap finish, first/best of its kind | `DeltaLapStore.ts:127-139` → `makeRecord` → `drop(gone)` (if replacing) → `DeltaRepository.put(record)` → `DeferredRecordWriter.schedule(record.id, ...)` → `DeltaRecordStore.write(snapshot)` | `put` deferred; `drop(gone)` **direct** |
| `DeltaLapStore.keepLap()` | Every clean race lap finish | `DeltaLapStore.ts:142-160` → `makeRecord` → `put(record)` → deferred `DeltaRecordStore.write(snapshot)` | Deferred |
| `DeltaLapStore.dropBest()` | Deleting a best or replacing after removal | `DeltaLapStore.ts:180-202` → `drop([id], true)` | **Direct** |
| `DeltaLapStore.setSave(true)` | Turning delta saving back on | `DeltaLapStore.ts:223-231` → load then `put(record)` for every ref | Deferred (scheduled) |
| `DeltaLapStore.rename()` | Naming a lap | `DeltaLapStore.ts:265-283` → hot records `put` (deferred) or cold `repository.updateStoredTitle` (deferred) | Deferred |
| `DeltaRepository.updateStoredTitle()` | Renaming a stored-only lap | `DeltaRepository.ts:200-211` → `writes.schedule('title:' + id, ...)` → read + `records.write` | Deferred |
| `DeltaRepository.loadNow()` compat migration | Startup, old `b:` / old best array present | `DeltaRepository.ts:160-163` schedules `compat-migrate` → `migrateCompat()` (`172-181`) loops `records.write` for old/moved records | Scheduled once, but batch writes run back-to-back |
| `DeltaRepository.drop()` | Removing obsolete bests/laps | `DeltaRepository.ts:48-51` → `DeltaRecordStore.removeMany()` → `Promise.all(removeRecord)` | **Direct** |
| `DeltaLapStore.remove()` / `forget()` / `removeRun()` / `keepFastest()` / `clear()` | User actions | `DeltaLapStore.ts:233-319` → `drop(...)` | **Direct** |
| `DeltaRepository.loadNow()` dedup | Startup removing worse duplicates | `DeltaRepository.ts:155` → `drop(gone)` | **Direct during load** |
| `DeltaRepository.clearStorage()` | Clear all delta times | `DeltaRepository.ts:226-231` → `DeltaRecordStore.clear()` → `clearRecords()` + compat clears | **Direct** |
| `DeltaRepository.writeMany()` | `DeltaBackup.restore()` | `DeltaRepository.ts:213-223` loops `await records.write(record)` | **Direct loop** (microtask chain) |
| `DeltaBackup.restore()` | Restore delta times from file | `DeltaBackup.ts:43-89` → `writeMany(take, done)`, plus `host.drop(gone, true)` | **Direct** |
| `SettingsFileSection.importFile()` | Import settings file with bests | `settings-file.ts:63-68` loops `await recordStore.write(lap)` | **Direct loop** |
| `DeltaRepository.saveSaving()` | Toggle "Save delta times" | `DeltaRepository.ts:184-186` → `settingsStorage.setItem(DELTA_SAVE_KEY, ...)` | **Direct settings write** (`GM_setValue`) |
| `DeltaBestRecordsCompatV1.write()` / `clear()` | Compat best array | `compat/DeltaBestRecordsCompatV1.ts:26-31` → `setItem/removeItem(BEST_KEY)` | **Direct** |
| `DeltaExtensionLapsCompatV1.remove()` / `clearAll()` | Extension compat old `b:` keys | `compat/DeltaExtensionLapsCompatV1.ts:48-59` → `chrome.storage.local.remove` | Direct call, async API |

### 3.2 Free roam (`RoamStore.write` → `SettingsStorage.writeRecord`)

`RoamStore.write()` (`src/delta/roam/RoamStore.ts:171-181`) schedules a callback that
stringifies the whole `{ car, model, from, to, best, newest }` stretch and calls
`settingsStorage.writeRecord(ROAM_RECORD_PREFIX + key, text)`.

| Entry point | Trigger | Path | Deferred? |
|---|---|---|---|
| `RoamStore.keep()` | Every gate crossing ending a stretch (including slower `newest`, unless detour > 1.3× best) | `RoamStore.ts:96-103` → `put(stretch)` → `write(stretch)` → `writes.schedule(key, ...)` | Deferred (`keep` itself only schedules) |
| `RoamStore.restore()` | Restore free-roam times | `RoamStore.ts:127-134` → merge then `write(merged)` | Deferred |
| `RoamStore.setSave(true)` | Turn saving back on | `RoamStore.ts:79-84` → load then `write(stretch)` for every stretch | Deferred |
| `RoamStore.clear()` | Clear free-roam times | `RoamStore.ts:115-120` → `writes.clear()` + `settingsStorage.clearRecords(ROAM_RECORD_PREFIX)` | **Direct** |

### 3.3 Storage layer

| Layer | File | Behaviour |
|---|---|---|
| `SettingsStorage.writeRecord` / `removeRecord` / `setItem` / `removeItem` | `src/common/storage/SettingsStorage.ts:46-53, 95-101` | Enqueue on the single global `written` promise chain |
| `SettingsStorage.enqueueWrite` | `SettingsStorage.ts:141-166` | `this.written = this.written.then(async () => backend.write(...))` — a **microtask**; no macrotask yield before `backend.write` |
| `SettingsStorage.clearRecords` | `SettingsStorage.ts:104-118` | `enqueueTask` loops `backend.write(key, null)` for every matching record |
| `DeltaRecordStore.write/removeMany/clear` | `src/delta/DeltaRecordStore.ts` | `JSON.stringify` + `writeRecord`; `removeMany` is `Promise.all(removeRecord)`; `clear` is `clearRecords` |
| `RoamStore.write` | `src/delta/roam/RoamStore.ts:171-181` | `JSON.stringify` + `writeRecord` inside deferred callback |
| `UserscriptBackend.write` | `src/common/storage/backends.ts:152-163` | **Synchronous `GM_setValue` / `GM_deleteValue`** |
| `ExtensionBackend.write` | `src/common/storage/backends.ts:99-106` | Async `chrome.storage.local.set/remove` callbacks |
| `IndexedDbBackend` | `src/common/storage/IndexedDbBackend.ts` | Async IndexedDB |
| `RecorderStorageBackend.write` | `src/common/storage/RecorderBackend.ts:31-39` | Synchronous `pageBridge.request(SHARED_STORAGE_SERVICE, 'write', ...)` on the caller page (live overlay → recorder shared store); not the recorder page's own delta lap write path |

## 4. Synchronous points (what can block input)

### 4.1 Synchronous in every build (plain JS on the main thread)

| # | Point | File | Synchronous work |
|---|---|---|---|
| 1 | `DeltaRecordStore.write()` | `src/delta/DeltaRecordStore.ts:38-44` | `JSON.stringify(copy)` of a full lap record including all `pts` |
| 2 | `RoamStore.write()` | `src/delta/roam/RoamStore.ts:171-181` | `JSON.stringify(snapshot)` of `best` + `newest`, up to 2000 points each |
| 3 | `DeltaLapStore.makeRecord()` | `src/delta/DeltaLapStore.ts:105-125`; `DeltaRanking.copyOf` `src/delta/DeltaRanking.ts:22-28` | `points.map(point => point.slice())` copies all lap points on the finish stack (unless WeakMap-cached for the same array+length) |
| 4 | `DeltaFinishHandler.finish()` | `src/delta/DeltaFinishHandler.ts:17-69` | `typical()` scans/filters/sorts all refs; `keepBest()` scans; `keepLap()` makes record, filters/reverses/finds/cools; `findBestForRun()` scans |
| 5 | `DeltaRepository.put()` | `src/delta/DeltaRepository.ts:38-45` | Shallow `Object.assign` snapshot; `writes.schedule` (Map set + `requestIdleCallback` scheduling — cheap) |
| 6 | `RoamStore.keep()` / `put()` | `src/delta/roam/RoamStore.ts:96-103, 138-145` | Map lookups/updates; `put` rebuilds `starts` array via `filter`; shallow spread in `write`; `keyOf` with `encodeURIComponent` |
| 7 | `DeltaRepository.writeMany()` | `src/delta/DeltaRepository.ts:213-223` | First `JSON.stringify` sync on entry to async IIFE; all records serialized/written along a microtask chain without macrotask yield |
| 8 | `DeltaRepository.migrateCompat()` | `src/delta/DeltaRepository.ts:172-181` | Loop of `records.write` (JSON.stringify + write) inside one idle callback; awaits resolve as microtasks |
| 9 | `DeltaRepository.updateStoredTitle()` | `src/delta/DeltaRepository.ts:200-211` | `JSON.parse` of read record + `JSON.stringify` on write, in idle task |
| 10 | `DeltaRepository.clearStorage()` / `DeltaRecordStore.clear()` / `RoamStore.clear()` | `DeltaRepository.ts:226-231`, `DeltaRecordStore.ts:51-53`, `RoamStore.ts:115-120` | `clearRecords` loops deletions; microtask chain |
| 11 | `DeltaRepository.loadNow()` / `DeltaLapRecordStore.readAll()` | `DeltaRepository.ts:108-169`, `DeltaRecordStore.ts:25-36` | Startup `JSON.parse` for every stored lap; `DeltaBestRecordsCompatV1.read()` `JSON.parse` |
| 12 | `RoamStore.load()` | `src/delta/roam/RoamStore.ts:164-171` | `JSON.parse` + `isStretch` validation for every stored stretch after async `readRecords` resolves |
| 13 | `DeltaBestRecordsCompatV1.write()` / `clear()` | `src/delta/compat/DeltaBestRecordsCompatV1.ts:26-31` | `JSON.stringify(records)` + `setItem/removeItem` |
| 14 | `DeltaRepository.saveSaving()` | `src/delta/DeltaRepository.ts:184-186` | `settingsStorage.setItem(DELTA_SAVE_KEY, ...)` queues a write |
| 15 | `SettingsFileSection.importFile()` | `src/blackbox/settings/settings-file.ts:41-76` | `JSON.parse(await file.text())`; loop `await recordStore.write(lap)` with `JSON.stringify` per lap; `setSetting` per setting |
| 16 | `SettingsStorage.enqueueWrite()` / `enqueueTask()` | `src/common/storage/SettingsStorage.ts:126-166` | `this.written = this.written.then(async () => ...)` is a **microtask**: backend call runs in the same task after the current stack, before the next frame/input turn |
| 17 | Global `SettingsStorage.written` queue | `src/common/storage/SettingsStorage.ts` | All settings, delta, analyzer writes serialized on one chain; later writes wait behind earlier ones |
| 18 | Delta settings persistence | `src/blackbox/settings/store.ts` / `SettingsRepository.save()` | `JSON.stringify(store)` + `settingsStorage.setItem(COMMON_STORE_KEY, ...)` on any setting change (including `dEnabled`, `dSave`, `dTarget`, `dPick`, `dRoam`, `secFlash`, `bestFormat`, `bestAuto`) |
| 19 | Free-roam per-message work | `src/delta/roam/RoamTracker.ts:114-263` | Every car message: `readCarMessage`, `gatesOf`, `gates.crossed`, `lengthen`, `follow` → `locate`/`choose` with `nearestPoint` scans (not a write, but synchronous per-frame cost in free roam; `choose` can scan all points of candidate stretches until a match, fetched through `store.from()` which sorts each call) |

### 4.2 Synchronous only in userscript builds

| # | Point | File | Synchronous work |
|---|---|---|---|
| 20 | `UserscriptBackend.write()` | `src/common/storage/backends.ts:152-163` | `GM_setValue(PREFIX + key, value)` / `GM_deleteValue(PREFIX + key)` are synchronous and block the main thread |
| 21 | Every path reaching a write in §3 | §3.1 / §3.2 / §3.3 | Because `SettingsStorage.enqueueWrite` runs the backend in a microtask, `GM_setValue`/`GM_deleteValue` executes in the same task as the caller (finish/idle/import/restore), with no frame between `JSON.stringify` and storage |
| 22 | `RecorderStorageBackend.write()` | `src/common/storage/RecorderBackend.ts:31-39` | Synchronous `pageBridge.request` when live overlay writes through the recorder's bridge; only affects live overlay settings, not recorder-page delta lap writes |

### 4.3 Not synchronous (do not confuse with the sync call)

| Point | Why not |
|---|---|
| `ExtensionBackend.write()` (`src/common/storage/backends.ts:99-106`) | `chrome.storage.local.set/remove` is async; only the preceding `JSON.stringify` and loop overhead are synchronous |
| `IndexedDbBackend` | Async IndexedDB operations |
| `DeltaExtensionLapsCompatV1.remove()` / `clearAll()` | `chrome.storage.local.remove` is an async API (call dispatch is sync, completion is not) |
| `requestIdleCallback` / `setTimeout` scheduling in `DeferredRecordWriter` | Scheduling itself is deferred; the **callback** still runs as one synchronous task containing serialization + userscript storage |
| `profiler.*` | Disabled in normal builds; profile build adds small synchronous timers |

## 5. The 2-second timeout in `DeferredRecordWriter`

Code (`src/delta/DeferredRecordWriter.ts:8-74`):

```ts
export class DeferredRecordWriter {
  private readonly pending = new Map<string, () => Promise<void> | void>();
  private scheduled = false;
  private waitingSince = 0;

  constructor(private readonly timeoutMs = 2000) {}

  private scheduleFlush(): void {
    if (this.scheduled || !this.pending.size) return;
    this.scheduled = true;
    const flush = (): void => { void this.drain(); };
    try {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(flush, { timeout: this.timeoutMs });
        return;
      }
    } catch (_) { /* Fall through to timeout. */ }
    setTimeout(flush, 0);
  }
}
```

`requestIdleCallback(cb, { timeout: 2000 })` means: "run `cb` when the browser is idle;
**if no idle window appears within 2 seconds, run it anyway by timeout**". It does not
mean "wait until the player stops driving". Therefore:

1. On a busy game page (WebGPU rendering / physics / input loop), there is rarely an idle
   window.
2. The first scheduled delta write starts a 2000 ms timer at schedule time (stretch finish
   in free roam or lap finish in races).
3. The timeout forces `drain()` while the player is still driving.
4. `drain()` runs `await run()`; `run()` executes `JSON.stringify` synchronously and
   `SettingsStorage.writeRecord`, whose backend write lands in a microtask — still in the
   same task.
5. The 8 ms `FLUSH_BUDGET_MS` check happens only **after** `await run()` returns, so it
   cannot constrain the first `JSON.stringify` + `GM_setValue` block.
6. The `deadline` argument from `requestIdleCallback` is never used (`timeRemaining()` is
   ignored).
7. There is no check for race/roam state, speed, input activity, pause, menu, or focus.
8. `setTimeout(flush, 0)` fallback (when `requestIdleCallback` is absent) is effectively
   immediate.
9. `clear()` only drops pending work on save-off/clear; there is no lock or deferral
   while driving.
10. `schedule()` coalesces by key and does not start a second flush while one is
    scheduled, but each new record after a flush schedules a new 2-second timeout; if
    several keys queue, `drain()` processes them one by one until the post-task budget
    check breaks.

### Why the timeout exists

It is a starvation guard: without any timeout, a permanently busy page might never grant
an idle callback, so a save could never happen until a tab becomes visible/idle or closes.
The chosen constant (2000 ms) turns that guard into "force a blocking save during active
driving".

## 6. Free-roam gate-finish flow (complete)

### 6.1 Per car-feed message

1. `DeltaService.install()` listens to `nfsu2-blackbox-feed` and calls
   `tracker.handleCarMessage(message)` (`src/delta/DeltaRuntime.ts:119-130`; profile metric
   `delta.feed`).
2. `DeltaTracker.handleCarMessage()` (`src/delta/DeltaTracker.ts:38-51`) checks master
   switch; in a race delegates to `RaceTracker`, otherwise `readCarMessage(message)` and
   `this.roam.handle(car)`.
3. `RoamTracker.handle()` (`src/delta/roam/RoamTracker.ts:114-150`):
   - ignores paused/replay;
   - `gatesOf(message.map, message.track)` — cached city gates or null;
   - records `before`/`here`, computes step/parked/jump;
   - `drive(gates, before, here, step, model)`.
4. `RoamTracker.drive()` (`:152-173`):
   - `gates.crossed(before, here)` — checks candidate gates in the cell(s);
   - if a crossing ends an active under-stretch: `lengthen(at, ...)`,
     `finish(crossing.key, at.time, here.car, model)`;
   - starts a new `under` stretch at the crossing and lengthens with the remaining step.
5. `RoamTracker.lengthen()` (`:175-186`) adds a point every 5 m (up to the 4000 m /
   300 s stretch limits), rounding coordinates to tenths and time to thousandths.

### 6.2 Gate finish

1. `RoamTracker.finish()` (`:192-210`) computes elapsed, lookups `store.find(car, from,
   to)`, computes gap and total, then calls:
   ```ts
   this.store.keep(car, model, under.from, to, {
     time: elapsed, length: Math.round(under.length),
     when: Date.now(), points: under.points,
   });
   ```
2. `RoamStore.keep()` (`src/delta/roam/RoamStore.ts:96-103`):
   - finds existing stretch;
   - rejects only if a known stretch is beaten and the new drive is > `DETOUR` (1.3×)
     longer than the best;
   - builds a new `RoamStretch` with `best` (old best or new drive) and `newest` (new
     drive);
   - `this.put(stretch)` updates `stretches` Map and `starts` Map (sync, small array
     rebuild);
   - `this.write(stretch)`.
3. `RoamStore.write()` (`:171-181`):
   - returns early if not persistent or saving off;
   - computes `key = [car, from, to].map(encodeURIComponent).join(':')`;
   - takes shallow `snapshot = { ...stretch }` (point arrays shared by reference);
   - `this.writes.schedule(key, callback)`.
   No serialization or storage call happens in this stack; the guard in
   `delta-free-roam.test.ts` asserts only this fact.

### 6.3 Two seconds later (or whenever idle arrives)

1. `DeferredRecordWriter.requestIdleCallback` callback (timeout 2000 ms) calls `drain()`.
2. `drain()` runs one or more pending callbacks:
   - `JSON.stringify(snapshot)` synchronously serializes `best.points` and
     `newest.points` (each up to ~800 points for a 4000 m stretch at 5 m spacing, schema
     allows up to 2000), plus car/model/from/to metadata;
   - `settingsStorage.writeRecord(ROAM_RECORD_PREFIX + key, text)` queues the write on
     the global `SettingsStorage.written` chain;
   - the queue callback is a microtask that runs in the same task;
   - in userscript builds `UserscriptBackend.write()` calls synchronous
     `GM_setValue(PREFIX + key, text)`.
3. `drain()` measures `delta.write.task` only after `await run()` resolves, so the whole
   blocking duration is recorded in `delta.write.task` / `storage.userscript.write`, and
   `delta.write.task.overBudget` fires if it crossed 8 ms.

### 6.4 Why free roam is worse than race laps

- No lap boundary / breather: the player drives continuously, so the 2-second timeout
  almost always fires while driving.
- Every gate finish schedules a write, **including a slower `newest` drive** (only
  detours > 1.3× are skipped); races write only on lap finishes and bests are two records
  per clean lap.
- One free-roam record contains **two full point arrays** (`best` + `newest`); lap `put`
  also writes two records on a new best (`keepBest` + `keepLap`), duplicating points.
- On a race lap finish, `keepBest()` additionally calls `drop(gone)` **immediately**
  (direct `removeMany` → `GM_deleteValue` in the same task), so race latest-best finishes
  have an extra direct sync delete on top of two deferred writes.
- Free-roam per-message work (`follow` / `locate` / `choose`, `gates.crossed`,
  `nearestPoint` scans) adds continuous main-thread cost even between writes.
- `RoamStore.setSave(true)` and `DeltaLapStore.setSave(true)` re-write every stored record
  after load.
- `DeltaBackup.restore`, `migrateCompat` and settings import can write many records in a
  microtask chain without any macrotask yield.

### 6.5 Race lap finish flow (contrast)

`RaceTracker.handleCarMessage` detects lap up / finish / start-line crossing →
`DeltaFinishHandler.finish()` (`src/delta/DeltaFinishHandler.ts:17-69`):

1. `typical(...)` — scans refs for this route/car/kind, computes lengths.
2. Short-lap guard.
3. `keepBest(run, time)`:
   - `makeRecord` (copies `pts` via `DeltaRanking.copyOf`);
   - if replacing a previous best: `drop(gone)` → **direct** `removeRecord` →
     microtask → synchronous `GM_deleteValue` in userscript;
   - `put(record)` → deferred schedule (JSON.stringify later).
4. `keepLap(run, time)`:
   - `makeRecord` (copy points again);
   - `put(record)` → second deferred schedule with duplicated points;
   - `cool` older laps (`pts = null`; snapshot preserves its own reference).
5. `findBestForRun(...)`, `tell(...)` dispatch `nfsu2-blackbox-lap`.
6. Best-lap offer (`BestLapRecorder.onLapEvent`) snapshots take; actual telemetry
   serialization for save remains cooperative on Save/View (REG-0089).

## 7. Profile instrumentation added

Instrumentation is guarded with `__PROFILE__` (normal builds define it false and remove
the calls). Files changed:

| File | Metrics / events added |
|---|---|
| `src/delta/DeferredRecordWriter.ts` | `delta.write.scheduled`, `delta.write.idleWait`, `delta.write.batchItems`, `delta.write.task`, `delta.write.task.overBudget`, `delta.write.overBudget` event, `delta.write.flush`, `delta.write.flush.overBudget` |
| `src/delta/DeltaRecordStore.ts` | `delta.write.serialize.lap`, `delta.write.bytes.lap` |
| `src/delta/roam/RoamStore.ts` | `delta.write.serialize.roam`, `delta.write.bytes.roam` |
| `src/delta/DeltaFinishHandler.ts` | `delta.finish`, `delta.finish.keepBest`, `delta.finish.keepLap`, `delta.finish.unclean` |
| `src/delta/roam/RoamTracker.ts` | `delta.roam.finish`, `delta.roam.keep` |
| `src/common/storage/SettingsStorage.ts` | `storage.write.queueWait`, `storage.write.queued`, `storage.write.delta` / `storage.write.setting`, `storage.write.bytes`, `storage.write.big` event |
| `src/common/storage/backends.ts` | `storage.userscript.write`, `storage.userscript.bytes` |
| `src/common/diag/ProfilerMonitor.ts` | HUD now lists `delta.feed`, `delta.finish`, `delta.roam.finish`, `delta.write.idleWait`, `delta.write.task`, `delta.write.serialize.lap`, `delta.write.serialize.roam`, `storage.write.queueWait`, `storage.write.delta`, `storage.userscript.write` |

Build and capture:

- Build: `node src/meta/scripts/build.mjs --profile` (normal `npm run build` stays
  non-profile).
- Install `build/blackbox/script/nfsu2-blackbox.user.js` (profile build).
- HUD `PROFILE · BLACKBOX` appears; use **Reset** before reproducing a finish; use
  **Download** (or `SLPTuningUtils_NFSU2Profile.download()`) after.
- Interpretation:
  - `delta.write.serialize.*` and/or `storage.userscript.write` with large `max` plus
    `delta.write.task.overBudget` events → the idle callback is blocking during save;
  - `delta.roam.keep` / `delta.finish.keepLap` large → work on finish stack;
  - `delta.write.idleWait` near 2000 ms → timeout forced the flush while driving;
  - `main.longtask` / `main.frameGap` spikes aligned with those timings confirm input loss.

Verification after instrumentation: `npm run typecheck` passed; `npm test` 473/473 passed;
`node src/meta/scripts/build.mjs --profile` built successfully.

## 8. Conclusion / what is actually broken

For the user's symptom (WASD/control loss during delta saves in the userscript build):

- The previous fixes did **not** remove the blocking. They replaced whole-history
  synchronous rewrites with per-record writes, then deferred them to
  `requestIdleCallback(..., { timeout: 2000 })`.
- The deferred callback still performs synchronous `JSON.stringify` of large records and
  calls synchronous `GM_setValue`/`GM_deleteValue` in the same task (microtask queue).
- On a busy WebGPU game page, idle time rarely arrives, so the 2-second timeout forces
  the write during active driving; in free roam this happens at gate finishes while the
  player keeps driving.
- Additional synchronous points: race finish `copyOf`/`typical`/`keepBest`/`keepLap`
  loops, immediate `drop(gone)` deletes on finish, batch loops in `writeMany` /
  `migrateCompat` / settings import, and startup `JSON.parse` of all stored records.
- The existing regression guards are insufficient: `delta-free-roam.test.ts` only proves
  `keep()` does not write before the idle flush; it does not test that the flush is
  non-blocking, that the timeout does not fire during driving, or that userscript
  storage is synchronous.

Required direction (not implemented in this investigation):

1. Never force delta writes during active driving/racing; gate on game state (speed,
   race/roam, pause/menu/focus) instead of a 2 s timeout.
2. Honor `deadline.timeRemaining()` and split serialization from storage into separate
   macrotasks; check budget before and after each slice.
3. Coalesce/reduce payload: avoid duplicated `pts` in best + lap records and in free-roam
   `best` + `newest`; serialize arrays in slices with `CooperativeWork`/chunked JSON.
4. In userscript builds stop using synchronous `GM_setValue` for delta records (move
   delta records to async storage such as IndexedDB, or otherwise avoid synchronous
   storage on the main thread).
5. Move immediate deletes (`drop`) off the finish path as well.
6. Add regression guards that fail if a delta flush runs during active driving or if
   `GM_setValue`/`GM_deleteValue` is called from a finish/idle blocking path without a
   cooperative yield.
