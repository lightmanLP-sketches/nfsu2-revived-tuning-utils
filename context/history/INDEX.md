# History index

Chronological records and deep-dive write-ups. These are reference documents; the
short, per-defect entries live in [../regressions/INDEX.md](../regressions/INDEX.md).

Numbers (`HIST-NNNN`) and the matching `NNNN-slug` file names are assigned in ascending date order: older records have lower
numbers, newly recorded work takes the next number at the end. Numbers are unique and
stable; never reuse a number or create a duplicate record for the same work.

| ID | Document | Date | Scope |
|---|---|---|---|
| [HIST-0001](0001-analyzer-code-review-2026-12-14.md) | [0001-analyzer-code-review-2026-12-14.md](0001-analyzer-code-review-2026-12-14.md) | 2026-12-14 | Post-refactor quality pass over `src/analyzer/**` (findings and correctness suspects) |
| [HIST-0002](0002-analyzer-refactor.md) | [0002-analyzer-refactor.md](0002-analyzer-refactor.md) | 2026-12-14 | Analyzer refactor record, extraction order, parity gates and §6 defects found by the two-logger comparison |
| [HIST-0003](0003-analyzer-start-alignment.md) | [0003-analyzer-start-alignment.md](0003-analyzer-start-alignment.md) | 2026-12-14 | Start alignment and filtering-layer defect write-up, measurements and regression table |
| [HIST-0004](0004-blackbox-pr1-review-1.md) | [0004-blackbox-pr1-review-1.md](0004-blackbox-pr1-review-1.md) | 2026-12-15 | PR1 review 1: comma-sanitising hot-path regression |
| [HIST-0005](0005-blackbox-pr1-review-2.md) | [0005-blackbox-pr1-review-2.md](0005-blackbox-pr1-review-2.md) | 2026-12-15 | PR1 review 2: approved fields only, no on-change CSV compression |
| [HIST-0006](0006-blackbox-4.2-updates.md) | [0006-blackbox-4.2-updates.md](0006-blackbox-4.2-updates.md) | 2026-12-19 | Full 21-commit PR/blackbox-4.2 feature/updates table and deferral list |
| [HIST-0007](0007-blackbox-4.2-analyzer-merge.md) | [0007-blackbox-4.2-analyzer-merge.md](0007-blackbox-4.2-analyzer-merge.md) | 2026-12-19 | Analyzer-only merge feature ledger and status |
| [HIST-0008](0008-blackbox-4.2-changelog.md) | [0008-blackbox-4.2-changelog.md](0008-blackbox-4.2-changelog.md) | 2026-12-19 | Detailed audit changelog of analyzer port changes |
| [HIST-0009](0009-field-coverage.csv) | [0009-field-coverage.csv](0009-field-coverage.csv) | 2026-12-19 | Feed field coverage table (approved/recommended/recorded/analyzer use) |
| [HIST-0010](0010-blackbox-4.2-blackbox-merge.md) | [0010-blackbox-4.2-blackbox-merge.md](0010-blackbox-4.2-blackbox-merge.md) | 2026-12-20 | Blackbox 4.2 non-analyzer merge ledger, commit breakdown and alignment notes |
| [HIST-0011](0011-blackbox-4.2-build-diff.md) | [0011-blackbox-4.2-build-diff.md](0011-blackbox-4.2-build-diff.md) | 2026-12-20 | Current analyzer build compared with `pr/blackbox-4.2` build |
| [HIST-0012](0012-blackbox-4.2-pdf-diff.md) | [0012-blackbox-4.2-pdf-diff.md](0012-blackbox-4.2-pdf-diff.md) | 2026-12-20 | Analyzer compared with BLACKBOX 4.2 feature PDF |
| [HIST-0013](0013-analyzer-game-verification.md) | [0013-analyzer-game-verification.md](0013-analyzer-game-verification.md) | 2026-12-20 | Analyzer-vs-game verification checklist, evidence and map-storage note |
| [HIST-0014](0014-hydraulics-launch.md) | [0014-hydraulics-launch.md](0014-hydraulics-launch.md) | 2026-12-20 | Hydraulic start/wheelie research and telemetry detection plan |
| [HIST-0015](0015-dyno-slider-findings.md) | [0015-dyno-slider-findings.md](0015-dyno-slider-findings.md) | 2026-12-20 | Reported Dyno sliders against the in-game Dyno screens; why values are not converted |
| [HIST-0016](0016-track-outline-findings.md) | [0016-track-outline-findings.md](0016-track-outline-findings.md) | 2026-12-20 | What the game's track outline and surfaces do and do not say |
| [HIST-0017](0017-field-coverage-v2.csv) | [0017-field-coverage-v2.csv](0017-field-coverage-v2.csv) | 2026-12-21 | Coverage of official in-game recorder exports (default CSV, Full CSV, `rig-telemetry` JSONL) vs analyzer reader and v3-blackbox decisions |
| [HIST-0018](0018-compat-format-design.md) | [0018-compat-format-design.md](0018-compat-format-design.md) | 2026-12-21 | Versioned compat adapters design, formats v1/v2/v3-blackbox, site CSV/JSONL, compressed format and converter page |
| [HIST-0019](0019-widgets-wishlist-gap-2026-12-21.md) | [0019-widgets-wishlist-gap-2026-12-21.md](0019-widgets-wishlist-gap-2026-12-21.md) | 2026-12-21 | Widget wishlist vs current platform: quick menu, inter-widget/pack intercom, resizable modal/dock, live widget and marketplace findings |
| [HIST-0020](0020-widgets-blackbox-live-split-2026-12-21.md) | [0020-widgets-blackbox-live-split-2026-12-21.md](0020-widgets-blackbox-live-split-2026-12-21.md) | 2026-12-21 | Proposed widget architecture: overlay Blackbox + modal current-session analyzer + settings in host UI + separate full/individual live widgets |
| [HIST-0021](0021-specs/README.md) | [0021-specs/](0021-specs/README.md) | 2026-12-21 | Original BLACKBOX 2.0 and 4.2 feature documentation PDFs (plus 4.2 text extraction) |
| [HIST-0022](0022-compat-architecture-plan.md) | [0022-compat-architecture-plan.md](0022-compat-architecture-plan.md) | 2026-12-23 | Compat split plan: container/format/pipeline, site telemetry vs lap recorder, versions, manifests |
| [HIST-0023](0023-shared-storage-research.md) | [0023-shared-storage-research.md](0023-shared-storage-research.md) | 2026-12-23 | Shared storage research and design across extension/userscript/standalone builds (ISSUE-0001) |
| [HIST-0024](0024-blackbox-5-port.md) | [0024-blackbox-5-port.md](0024-blackbox-5-port.md) | 2026-12-23 | BLACKBOX 5 rewritten on this tree: what was ported and what not, fields that need approval, open points |
| [HIST-0025](0025-subagent-reports/README.md) | [0025-subagent-reports/](0025-subagent-reports/README.md) | 2026-12-23 | Ordered archive of 10 subagent review/research reports, with manifest and reconciliation against the refactor todo |
| [HIST-0026](0026-analyzer-v5-game-verification.md) | [0026-analyzer-v5-game-verification.md](0026-analyzer-v5-game-verification.md) | 2026-12-24 | v5 analyzer metrics/labels pending in-game verification (hide if cosmetic or meaningless) |
| [HIST-0027](0027-blackbox-5.2-pr-review.md) | [0027-blackbox-5.2-pr-review.md](0027-blackbox-5.2-pr-review.md) | 2026-12-24 | BLACKBOX 5.2 PR review running summary: decisions, adaptations, open points |
| [HIST-0028](0028-blackbox-5.1.3-diff.md) | [0028-blackbox-5.1.3-diff.md](0028-blackbox-5.1.3-diff.md) | 2026-12-24 | BLACKBOX 5.1.3 feature documentation diff vs 4.2 and `experimental/main` |
| [HIST-0029](0029-save-file-findings.md) | [0029-save-file-findings.md](0029-save-file-findings.md) | 2026-12-24 | Where a save keeps the Dyno tunes, what ties its files together, and a car's figures from its parts |
| [HIST-0030](0030-live-without-blackbox.md) | [0030-live-without-blackbox.md](0030-live-without-blackbox.md) | 2026-12-24 | Live telemetry standalone without Blackbox: ownership split, settings button, delta hidden and feed/storage host |
| [HIST-0031](0031-delta-ownership-decision.md) | [0031-delta-ownership-decision.md](0031-delta-ownership-decision.md) | 2026-12-24 | Delta moved to shared `src/delta`; supersedes old Blackbox ownership note (old kept) |
| [HIST-0032](0032-compat-pipeline-consolidation.md) | [0032-compat-pipeline-consolidation.md](0032-compat-pipeline-consolidation.md) | 2026-12-24 | Legacy adapter delegates canonical pipelines; descriptor-driven formats; shared registry; recorder/compat source dedupe |
| [HIST-0033](0033-storage-record-boundary.md) | [0033-storage-record-boundary.md](0033-storage-record-boundary.md) | 2026-12-24 | Typed RecordStore boundary, shared key/reset ownership and validation helpers |
| [HIST-0034](0034-delta-recorder-split.md) | [0034-delta-recorder-split.md](0034-delta-recorder-split.md) | 2026-12-24 | Delta repository/ranking/backup + RaceTracker split; recorder collaborators and typed PageBridge delta service |
| [HIST-0035](0035-ci-architecture.md) | [0035-ci-architecture.md](0035-ci-architecture.md) | 2026-12-24 | CI architecture across `master` and `experimental/main`; fixed channel layout and separate-build proposal |
| [HIST-0036](0036-analyzer-deduplication.md) | [0036-analyzer-deduplication.md](0036-analyzer-deduplication.md) | 2026-12-24 | Shared sector observation/formatter, slider+part catalog, Dyno presentation split (todo #15) |
| [HIST-0037](0037-v4-blackbox-approval.md) | [0037-v4-blackbox-approval.md](0037-v4-blackbox-approval.md) | 2026-12-24 | v4-blackbox promoted from temporary to locked stable version (todo #20) |
| [HIST-0038](0038-playwright-pages-check.md) | [0038-playwright-pages-check.md](0038-playwright-pages-check.md) | 2026-12-24 | Playwright Firefox check of built landing, converter and analyzer pages (todo #19) |
| [HIST-0039](0039-live-overlay-oop-refactor.md) | [0039-live-overlay-oop-refactor.md](0039-live-overlay-oop-refactor.md) | 2026-12-24 | Live parts/kit burned; typed overlay widgets, surface, telemetry frame, catalog and add-on adapter (REG-0075) |
| [HIST-0040](0040-blackbox-5.4.1-pr-review.md) | [0040-blackbox-5.4.1-pr-review.md](0040-blackbox-5.4.1-pr-review.md) | 2026-12-25 | BLACKBOX 5.4.1 PR review running summary: decisions, adaptations, open points |
| [HIST-0041](0041-save-dialog-browser-research.md) | [0041-save-dialog-browser-research.md](0041-save-dialog-browser-research.md) | 2026-12-26 | `showSaveFilePicker` and browser download prompts vs PR #13 save-once behavior (Chrome/Edge/Firefox/Safari) |
| [HIST-0042](0042-profiling-save-findings.md) | [0042-profiling-save-findings.md](0042-profiling-save-findings.md) | 2026-12-28 | Profiling build/HUD fixes; clean blackbox profile: parquet.encode 16.3 s and row-group yield cause |
| [HIST-0043](0043-analyzer-view-responsiveness.md) | [0043-analyzer-view-responsiveness.md](0043-analyzer-view-responsiveness.md) | 2026-12-28 | Analyzer View responsiveness: zero-copy canonical view, no pre-window blocking, throttle analysis not game/UI |
| [HIST-0044](0044-compile-time-targets.md) | [0044-compile-time-targets.md](0044-compile-time-targets.md) | 2026-12-28 | Compile-time `__TARGET__` flags, target host storage/updater/analyzer entry mountpoints, runtime host probing removed |
| [HIST-0045](0045-dyno-research-decisions.md) | [0045-dyno-research-decisions.md](0045-dyno-research-decisions.md) | 2026-12-28 | Dyno research decided: automatic gearbox, slider steps, peaks between points, online caps, test run |
| [HIST-0046](0046-free-roam-delta.md) | [0046-free-roam-delta.md](0046-free-roam-delta.md) | 2026-12-28 | Delta times in free roam: fixed timing gates on the game's own road network, a time per stretch |
| [HIST-0047](0047-blackbox-5.7.0-pr-review.md) | [0047-blackbox-5.7.0-pr-review.md](0047-blackbox-5.7.0-pr-review.md) | 2026-12-29 | BLACKBOX 5.7.0 PR review running summary: decisions, adaptations, open points |
| [HIST-0048](0048-roam-uniform-deferred-writes.md) | [0048-roam-uniform-deferred-writes.md](0048-roam-uniform-deferred-writes.md) | 2026-12-29 | Free roam delta persistence uses the shared deferred delta writer; no synchronous serialization on gate finish |
| [HIST-0049](0049-delta-master-switch.md) | [0049-delta-master-switch.md](0049-delta-master-switch.md) | 2026-12-29 | Master delta-times switch cuts all race/free-roam timing, best-lap events and live delta/braking-point output off |
| [HIST-0050](0050-every-city-in-free-roam.md) | [0050-every-city-in-free-roam.md](0050-every-city-in-free-roam.md) | 2026-12-29 | Free roam in every city: timing gates in Olympic City, Rockport and Palmont, and the city's streets in the replay |
| [HIST-0051](0051-blackbox-5.9.0-pr-review.md) | [0051-blackbox-5.9.0-pr-review.md](0051-blackbox-5.9.0-pr-review.md) | 2026-12-29 | BLACKBOX 5.9.0 PR review running summary: decisions, adaptations, open points |
| [HIST-0052](0052-delta-save-blocking-audit.md) | [0052-delta-save-blocking-audit.md](0052-delta-save-blocking-audit.md) | 2026-12-29 | Delta save blocking audit: issue/regression history, all write points, synchronous work, 2 s timeout, free-roam flow, profile metrics |
| [HIST-0053](0053-async-storage-and-low-priority-saves.md) | [0053-async-storage-and-low-priority-saves.md](0053-async-storage-and-low-priority-saves.md) | 2026-12-29 | Decisions: IndexedDB for all userscript storage, remove GM grants and old GM data, BroadcastChannel watch, low-priority sliced delta saves |
| [HIST-0054](0054-settings-migration-build-commit-save.md) | [0054-settings-migration-build-commit-save.md](0054-settings-migration-build-commit-save.md) | 2026-12-29 | Settings migration by version, 5.10.0 bump, preview build commit in credit line, Save picker inside click gesture |
| [HIST-0055](0055-save-picker-illegal-invocation-observation.md) | [0055-save-picker-illegal-invocation-observation.md](0055-save-picker-illegal-invocation-observation.md) | 2026-12-29 | Observed log: built Blackbox userscript resolves picker true, call throws Illegal invocation, fallback starts ZIP without dialog | 
| [HIST-0056](0056-nothing-stored-while-driving.md) | [0056-nothing-stored-while-driving.md](0056-nothing-stored-while-driving.md) | 2026-12-29 | Nothing is stored while the car is driven, and no canvas on the screen is read: what still held up the keys |
| [HIST-0062](0062-blackbox-5.12.0-pr-review.md) | [0062-blackbox-5.12.0-pr-review.md](0062-blackbox-5.12.0-pr-review.md) | 2026-12-30 | BLACKBOX 5.12.0 PR review running summary: decisions, adaptations, open points |
