# Delta and recorder monolith split

Date: 2026-12-24

- Delta lap persistence split out of `DeltaLapStore` (670 lines) into `DeltaRepository` (typed `chrome.storage.local` boundary, legacy/hot/cold storage, idle writes), `DeltaRanking` (route matching, sizing, list/find/keep-fastest ranking) and `DeltaBackup` (backup/restore with duplicate-best rules). `DeltaLapStore` remains the facade and owns targets/mutations.
- Delta tracker split into typed feed boundary `DeltaMessage` (`readCarMessage`), `DeltaReferenceResolver` (target/newest/picked/ideal selection), `DeltaFinishHandler` (lap save, short-lap rejection, unclean lap, race event) and `RaceTracker` (state machine). `DeltaTracker` is now a thin compatibility facade.
- `DeltaRuntime` publishes through typed `PageBridge.publishDeltaService` (`available/read/points`); the published `read` still strips `on.pts` and keeps the `points` request path for the live overlay.
- Recorder split into `RecorderRows` (dynamic columns/sector/place/row append), `RecorderSnapshots` (sparse car-info facts), `RecorderIdleWatch` (throttle/idle stop), `RecorderCsv` (CSV assembly) and `RecorderTypes`; `Recorder` coordinates auto-start and feed handlers.
- Verification: `npm run typecheck`, 293 tests and `npm run build` pass. Delta targets/facts, backup/restore, recorder CSV/columns and live-overlay bridge behavior preserved.
