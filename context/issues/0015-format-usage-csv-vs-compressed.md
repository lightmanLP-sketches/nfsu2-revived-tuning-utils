# ISSUE-0015 — Decide the saved format: CSV vs compressed usage

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** recordings / export formats / best-lap CSV / compression

## Complaint

> make it issue to decide on format usage. putted csv, might be used compressed.

## Context

- The new-best-lap offer currently saves a plain `.csv` (`src/blackbox/recorder/BestLapRecorder.ts`, buttons in `src/blackbox/ui/best-offer.ts`, settings `bestCsv` / `bestAuto` in `src/blackbox/settings/delta-section.ts`).
- Other exports already use a compressed container where it makes sense (see `src/common/io/BrowserDownload.ts`: `csv`, `zip` — "Compressed telemetry (ZIP + Parquet)" — and `jsonl`; ISSUE-0004 covers async telemetry export).
- Format documents live under `context/formats/` (`site-telemetry-recorder-csv-v1.md`, `site-telemetry-recorder-jsonl-v*.md`, `v1`–`v4` blackbox records, `nfsu2-telemetry.md`).

## Desired outcome

Decide when saved laps/recordings should stay plain CSV and when compressed output (for example ZIP or gzip) should be used or offered, then align the best-lap offer, recorder saves, analyzer import and settings copy with that decision.

## Note (2026-12-29)

The best-lap row's format is part of this decision too: its button was a literal
`CSV` / `Save CSV` button with `bestCsv` / `bestAuto` settings. Best laps are
BLACKBOX recordings, so they now save in the recorder's selected telemetry format
by default (`bestFormat: 'auto'`), and a separate format can be chosen for lap
times (`auto` / `csv` / `zip` / `jsonl`, in the Delta times section and the widget
settings). The row button is `Save` instead of `CSV` / `Save CSV`; the save itself
follows the chosen format.

## Conclusion (2026-12-29)

Fixed. Recorder saves already use the selected telemetry format (`csv` / `zip` /
`jsonl`), best laps now follow the recorder format by default and can override it
with `bestFormat`, the offer button says `Save`, and the analyzer accepts all
three formats. The settings copy and widget settings expose the lap format too.
