# History index

Chronological records and deep-dive write-ups. These are reference documents; the
short, per-defect entries live in [../regressions/INDEX.md](../regressions/INDEX.md).

Numbers (`HIST-NNNN`) are assigned in ascending date order: older records have lower
numbers, newly recorded work takes the next number at the end. Numbers are unique and
stable; never reuse a number or create a duplicate record for the same work.

| ID | Document | Date | Scope |
|---|---|---|---|
| [HIST-0001](analyzer-code-review-2026-12-14.md) | [analyzer-code-review-2026-12-14.md](analyzer-code-review-2026-12-14.md) | 2026-12-14 | Post-refactor quality pass over `src/analyzer/**` (findings and correctness suspects) |
| [HIST-0002](analyzer-refactor.md) | [analyzer-refactor.md](analyzer-refactor.md) | 2026-12-14 | Analyzer refactor record, extraction order, parity gates and §6 defects found by the two-logger comparison |
| [HIST-0003](analyzer-start-alignment.md) | [analyzer-start-alignment.md](analyzer-start-alignment.md) | 2026-12-14 | Start alignment and filtering-layer defect write-up, measurements and regression table |
| [HIST-0004](blackbox-pr1-review-1.md) | [blackbox-pr1-review-1.md](blackbox-pr1-review-1.md) | 2026-12-15 | PR1 review 1: comma-sanitising hot-path regression |
| [HIST-0005](blackbox-pr1-review-2.md) | [blackbox-pr1-review-2.md](blackbox-pr1-review-2.md) | 2026-12-15 | PR1 review 2: approved fields only, no on-change CSV compression |
| [HIST-0006](blackbox-4.2-updates.md) | [blackbox-4.2-updates.md](blackbox-4.2-updates.md) | 2026-12-19 | Full 21-commit PR/blackbox-4.2 feature/updates table and deferral list |
| [HIST-0007](blackbox-4.2-analyzer-merge.md) | [blackbox-4.2-analyzer-merge.md](blackbox-4.2-analyzer-merge.md) | 2026-12-19 | Analyzer-only merge feature ledger and status |
| [HIST-0008](blackbox-4.2-changelog.md) | [blackbox-4.2-changelog.md](blackbox-4.2-changelog.md) | 2026-12-19 | Detailed audit changelog of analyzer port changes |
| [HIST-0009](field-coverage.csv) | [field-coverage.csv](field-coverage.csv) | 2026-12-19 | Feed field coverage table (approved/recommended/recorded/analyzer use) |
| [HIST-0010](blackbox-4.2-blackbox-merge.md) | [blackbox-4.2-blackbox-merge.md](blackbox-4.2-blackbox-merge.md) | 2026-12-20 | Blackbox 4.2 non-analyzer merge ledger, commit breakdown and alignment notes |
| [HIST-0011](blackbox-4.2-build-diff.md) | [blackbox-4.2-build-diff.md](blackbox-4.2-build-diff.md) | 2026-12-20 | Current analyzer build compared with `pr/blackbox-4.2` build |
| [HIST-0012](blackbox-4.2-pdf-diff.md) | [blackbox-4.2-pdf-diff.md](blackbox-4.2-pdf-diff.md) | 2026-12-20 | Analyzer compared with BLACKBOX 4.2 feature PDF |
| [HIST-0013](analyzer-game-verification.md) | [analyzer-game-verification.md](analyzer-game-verification.md) | 2026-12-20 | Analyzer-vs-game verification checklist, evidence and map-storage note |
| [HIST-0014](hydraulics-launch.md) | [hydraulics-launch.md](hydraulics-launch.md) | 2026-12-20 | Hydraulic start/wheelie research and telemetry detection plan |
| [HIST-0015](dyno-slider-findings.md) | [dyno-slider-findings.md](dyno-slider-findings.md) | 2026-12-20 | Reported Dyno sliders against the in-game Dyno screens; why values are not converted |
| [HIST-0016](track-outline-findings.md) | [track-outline-findings.md](track-outline-findings.md) | 2026-12-20 | What the game's track outline and surfaces do and do not say |
| [HIST-0017](field-coverage-v2.csv) | [field-coverage-v2.csv](field-coverage-v2.csv) | 2026-12-21 | Coverage of official in-game recorder exports (default CSV, Full CSV, `rig-telemetry` JSONL) vs analyzer reader and v3-blackbox decisions |
| [HIST-0018](compat-format-design.md) | [compat-format-design.md](compat-format-design.md) | 2026-12-21 | Versioned compat adapters design, formats v1/v2/v3-blackbox, site CSV/JSONL, compressed format and converter page |
| [HIST-0019](widgets-wishlist-gap-2026-12-21.md) | [widgets-wishlist-gap-2026-12-21.md](widgets-wishlist-gap-2026-12-21.md) | 2026-12-21 | Widget wishlist vs current platform: quick menu, inter-widget/pack intercom, resizable modal/dock, live widget and marketplace findings |
| [HIST-0020](widgets-blackbox-live-split-2026-12-21.md) | [widgets-blackbox-live-split-2026-12-21.md](widgets-blackbox-live-split-2026-12-21.md) | 2026-12-21 | Proposed widget architecture: overlay Blackbox + modal current-session analyzer + settings in host UI + separate full/individual live widgets |
| [HIST-0021](specs/README.md) | [specs/](specs/README.md) | 2026-12-21 | Original BLACKBOX 2.0 and 4.2 feature documentation PDFs (plus 4.2 text extraction) |
| [HIST-0022](compat-architecture-plan.md) | [compat-architecture-plan.md](compat-architecture-plan.md) | 2026-12-23 | Compat split plan: container/format/pipeline, site telemetry vs lap recorder, versions, manifests |
| [HIST-0023](shared-storage-research.md) | [shared-storage-research.md](shared-storage-research.md) | 2026-12-23 | Shared storage research and design across extension/userscript/standalone builds (ISSUE-0001) |
| [HIST-0024](blackbox-5-port.md) | [blackbox-5-port.md](blackbox-5-port.md) | 2026-12-23 | BLACKBOX 5 rewritten on this tree: what was ported and what not, fields that need approval, open points |
| [HIST-0025](subagent-reports/README.md) | [subagent-reports/](subagent-reports/README.md) | 2026-12-23 | Ordered archive of 10 subagent review/research reports, with manifest and reconciliation against the refactor todo |
| [HIST-0026](analyzer-v5-game-verification.md) | [analyzer-v5-game-verification.md](analyzer-v5-game-verification.md) | 2026-12-24 | v5 analyzer metrics/labels pending in-game verification (hide if cosmetic or meaningless) |
| [HIST-0027](blackbox-5.2-pr-review.md) | [blackbox-5.2-pr-review.md](blackbox-5.2-pr-review.md) | 2026-12-24 | BLACKBOX 5.2 PR review running summary: decisions, adaptations, open points |
| [HIST-0028](blackbox-5.1.3-diff.md) | [blackbox-5.1.3-diff.md](blackbox-5.1.3-diff.md) | 2026-12-24 | BLACKBOX 5.1.3 feature documentation diff vs 4.2 and `experimental/main` |
| [HIST-0029](save-file-findings.md) | [save-file-findings.md](save-file-findings.md) | 2026-12-24 | Where a save keeps the Dyno tunes, what ties its files together, and a car's figures from its parts |
| [HIST-0030](live-without-blackbox.md) | [live-without-blackbox.md](live-without-blackbox.md) | 2026-12-24 | Live telemetry standalone without Blackbox: ownership split, settings button, delta hidden and feed/storage host |
| [HIST-0031](delta-ownership-decision.md) | [delta-ownership-decision.md](delta-ownership-decision.md) | 2026-12-24 | Delta moved to shared `src/delta`; supersedes old Blackbox ownership note (old kept) |
| [HIST-0032](compat-pipeline-consolidation.md) | [compat-pipeline-consolidation.md](compat-pipeline-consolidation.md) | 2026-12-24 | Legacy adapter delegates canonical pipelines; descriptor-driven formats; shared registry; recorder/compat source dedupe |
| [HIST-0033](storage-record-boundary.md) | [storage-record-boundary.md](storage-record-boundary.md) | 2026-12-24 | Typed RecordStore boundary, shared key/reset ownership and validation helpers |
| [HIST-0034](delta-recorder-split.md) | [delta-recorder-split.md](delta-recorder-split.md) | 2026-12-24 | Delta repository/ranking/backup + RaceTracker split; recorder collaborators and typed PageBridge delta service |
| [HIST-0035](ci-architecture.md) | [ci-architecture.md](ci-architecture.md) | 2026-12-24 | CI architecture across `master` and `experimental/main`; fixed channel layout and separate-build proposal |
| [HIST-0036](analyzer-deduplication.md) | [analyzer-deduplication.md](analyzer-deduplication.md) | 2026-12-24 | Shared sector observation/formatter, slider+part catalog, Dyno presentation split (todo #15) |
| [HIST-0037](v4-blackbox-approval.md) | [v4-blackbox-approval.md](v4-blackbox-approval.md) | 2026-12-24 | v4-blackbox promoted from temporary to locked stable version (todo #20) |
| [HIST-0038](playwright-pages-check.md) | [playwright-pages-check.md](playwright-pages-check.md) | 2026-12-24 | Playwright Firefox check of built landing, converter and analyzer pages (todo #19) |
| [HIST-0039](live-overlay-oop-refactor.md) | [live-overlay-oop-refactor.md](live-overlay-oop-refactor.md) | 2026-12-24 | Live parts/kit burned; typed overlay widgets, surface, telemetry frame, catalog and add-on adapter (REG-0075) |
| [HIST-0040](blackbox-5.4.1-pr-review.md) | [blackbox-5.4.1-pr-review.md](blackbox-5.4.1-pr-review.md) | 2026-12-25 | BLACKBOX 5.4.1 PR review running summary: decisions, adaptations, open points |
| [HIST-0041](save-dialog-browser-research.md) | [save-dialog-browser-research.md](save-dialog-browser-research.md) | 2026-12-26 | `showSaveFilePicker` and browser download prompts vs PR #13 save-once behavior (Chrome/Edge/Firefox/Safari) |
