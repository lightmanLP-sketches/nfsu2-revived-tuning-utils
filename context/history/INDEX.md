# History index

Chronological records and deep-dive write-ups. These are reference documents; the
short, per-defect entries live in [../regressions/INDEX.md](../regressions/INDEX.md).

| Document | Date | Scope |
|---|---|---|
| [analyzer-code-review-2026-12-14.md](analyzer-code-review-2026-12-14.md) | 2026-12-14 | Post-refactor quality pass over `src/analyzer/**` (findings and correctness suspects) |
| [analyzer-refactor.md](analyzer-refactor.md) | 2026-12-14 | Analyzer refactor record, extraction order, parity gates and §6 defects found by the two-logger comparison |
| [analyzer-start-alignment.md](analyzer-start-alignment.md) | 2026-12-14 | Start alignment and filtering-layer defect write-up, measurements and regression table |
| [blackbox-pr1-review-1.md](blackbox-pr1-review-1.md) | 2026-12-15 | PR1 review 1: comma-sanitising hot-path regression |
| [blackbox-pr1-review-2.md](blackbox-pr1-review-2.md) | 2026-12-15 | PR1 review 2: approved fields only, no on-change CSV compression |
| [field-coverage.csv](field-coverage.csv) | — | Feed field coverage table (approved/recommended/recorded/analyzer use) |
| [field-coverage-v2.csv](field-coverage-v2.csv) | 2026-12-21 | Coverage of official in-game recorder exports (default CSV, Full CSV, `rig-telemetry` JSONL) vs analyzer reader and v3-blackbox decisions |
| [compat-format-design.md](compat-format-design.md) | 2026-12-21 | Versioned compat adapters design, formats v1/v2/v3-blackbox, site CSV/JSONL, compressed format and converter page |
| [widgets-wishlist-gap-2026-12-21.md](widgets-wishlist-gap-2026-12-21.md) | 2026-12-21 | Widget wishlist vs current platform: quick menu, inter-widget/pack intercom, resizable modal/dock, live widget and marketplace findings |
| [widgets-blackbox-live-split-2026-12-21.md](widgets-blackbox-live-split-2026-12-21.md) | 2026-12-21 | Proposed widget architecture: overlay Blackbox + modal current-session analyzer + settings in host UI + separate full/individual live widgets |

| [blackbox-4.2-updates.md](blackbox-4.2-updates.md) | 2026-12-19 | Full 21-commit PR/blackbox-4.2 feature/updates table and deferral list |
| [blackbox-4.2-analyzer-merge.md](blackbox-4.2-analyzer-merge.md) | 2026-12-19 | Analyzer-only merge feature ledger and status |
| [blackbox-4.2-blackbox-merge.md](blackbox-4.2-blackbox-merge.md) | 2026-12-20 | Blackbox 4.2 non-analyzer merge ledger, commit breakdown and alignment notes |
| [blackbox-4.2-changelog.md](blackbox-4.2-changelog.md) | 2026-12-19 | Detailed audit changelog of analyzer port changes |

| [blackbox-4.2-build-diff.md](blackbox-4.2-build-diff.md) | 2026-12-20 | Current analyzer build compared with `pr/blackbox-4.2` build |
| [blackbox-4.2-pdf-diff.md](blackbox-4.2-pdf-diff.md) | 2026-12-20 | Analyzer compared with BLACKBOX 4.2 feature PDF |
| [analyzer-game-verification.md](analyzer-game-verification.md) | 2026-12-20 | Analyzer-vs-game verification checklist, evidence and map-storage note |
| [hydraulics-launch.md](hydraulics-launch.md) | 2026-12-20 | Hydraulic start/wheelie research and telemetry detection plan |
| [specs/](specs/README.md) | — | Original BLACKBOX 2.0 and 4.2 feature documentation PDFs (plus 4.2 text extraction) |
| [compat-architecture-plan.md](compat-architecture-plan.md) | 2026-12-23 | Compat split plan: container/format/pipeline, site telemetry vs lap recorder, versions, manifests |
| [shared-storage-research.md](shared-storage-research.md) | 2026-12-23 | Shared storage research and design across extension/userscript/standalone builds (ISSUE-0001) |
| [analyzer-v5-game-verification.md](analyzer-v5-game-verification.md) | 2026-12-24 | v5 analyzer metrics/labels pending in-game verification (hide if cosmetic or meaningless) |
| [blackbox-5.2-pr-review.md](blackbox-5.2-pr-review.md) | 2026-12-24 | BLACKBOX 5.2 PR review running summary: decisions, adaptations, open points |
| [blackbox-5-port.md](blackbox-5-port.md) | 2026-12-23 | BLACKBOX 5 rewritten on this tree: what was ported and what not, fields that need approval, open points |
| [dyno-slider-findings.md](dyno-slider-findings.md) | 2026-12-20 | Reported Dyno sliders against the in-game Dyno screens; why values are not converted |
| [save-file-findings.md](save-file-findings.md) | 2026-12-24 | Where a save keeps the Dyno tunes, what ties its files together, and a car's figures from its parts |
| [track-outline-findings.md](track-outline-findings.md) | 2026-12-20 | What the game's track outline and surfaces do and do not say |
| [live-without-blackbox.md](live-without-blackbox.md) | 2026-12-24 | Live telemetry standalone without Blackbox: ownership split, settings button, delta hidden and feed/storage host |
| [delta-ownership-decision.md](delta-ownership-decision.md) | 2026-12-24 | Delta moved to shared `src/delta`; supersedes old Blackbox ownership note (old kept) |
| [compat-pipeline-consolidation.md](compat-pipeline-consolidation.md) | 2026-12-24 | Legacy adapter delegates canonical pipelines; descriptor-driven formats; shared registry; recorder/compat source dedupe |
| [storage-record-boundary.md](storage-record-boundary.md) | 2026-12-24 | Typed RecordStore boundary, shared key/reset ownership and validation helpers |
| [delta-recorder-split.md](delta-recorder-split.md) | 2026-12-24 | Delta repository/ranking/backup + RaceTracker split; recorder collaborators and typed PageBridge delta service |
| [subagent-reports/](subagent-reports/README.md) | 2026-12-23–2026-12-24 | Ordered archive of 10 subagent review/research reports, with manifest and reconciliation against the refactor todo |
| [ci-architecture.md](ci-architecture.md) | 2026-12-24 | CI architecture across `master` and `experimental/main`; fixed channel layout and separate-build proposal |
| [analyzer-deduplication.md](analyzer-deduplication.md) | 2026-12-24 | Shared sector observation/formatter, slider+part catalog, Dyno presentation split (todo #15) |
| [v4-blackbox-approval.md](v4-blackbox-approval.md) | 2026-12-24 | v4-blackbox promoted from temporary to locked stable version (todo #20) |
| [playwright-pages-check.md](playwright-pages-check.md) | 2026-12-24 | Playwright Firefox check of built landing, converter and analyzer pages (todo #19) |
| [live-overlay-oop-refactor.md](live-overlay-oop-refactor.md) | 2026-12-24 | Live parts/kit burned; typed overlay widgets, surface, telemetry frame, catalog and add-on adapter (REG-0075) |
| [save-dialog-browser-research.md](save-dialog-browser-research.md) | 2026-12-26 | `showSaveFilePicker` and browser download prompts vs PR #13 save-once behavior (Chrome/Edge/Firefox/Safari) |
