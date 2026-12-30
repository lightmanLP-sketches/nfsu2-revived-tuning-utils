# nfsu2.xyz documentation snapshots

Versioned snapshots of the public text docs so additions/changes can be diffed
over time:

- `llms.txt` — the game page's notice and supported-interface summary.
- `feeds.txt` — View and car feeds guide for browser extensions.
- `widgets.txt` — In-App Sandboxed Widgets guide.
- [`widget-playground.md`](widget-playground.md) — how to run built widgets in the site's
  Widget Playground and original `widget-sandbox.html` with browser automation, what it
  covers and its caveats.
- [`widget-host-layout.md`](widget-host-layout.md) — probed host layout / Arrange overlays
  behavior (anchors, offsets, scale, preview boxes) and the two-link live preview assembly.

Only these public documentation texts are stored. The game's JavaScript module
and generated HTML pages are not copied into this repository.

## Run

```sh
npm run game-docs -- snapshot        # fetch current docs; writes a dated folder only if changed
npm run game-docs -- list            # list saved snapshots
npm run game-docs -- diff            # diff the two latest snapshots
npm run game-docs -- diff 2026-12-19 2026-12-21
```

`snapshot` fetches from `https://nfsu2.xyz/{llms,feeds,widgets}.txt`, compares
against the latest snapshot and writes `snapshots/<date>/` with `meta.json`
(URLs, hashes, byte counts). If the same date already exists with different
content, a `-2`, `-3`, … suffix is added; if everything is identical, nothing
is written even when the date is new (use `--date` when backfilling).

## Saved history

| Snapshot | Contents | Origin |
|---|---|---|
| `2026-12-14` | `llms.txt`, `widgets.txt` | recovered from the December working copies (`.tmp/llms.txt`, `.tmp/widgets.txt`) |
| `2026-12-19` | `feeds.txt`, `widgets.txt` | recovered from `.tmp/w/feeds.txt`, `.tmp/w/widgets.txt`; `feeds.txt` already the raw Markdown form |
| `2026-12-21` | all three | fetched from the site; first snapshot with the expanded three-interface `llms.txt` and new feed/widget additions |
| `2026-12-30` | all three | fetched from the site; `widgets.txt` unchanged, `llms.txt` gained the site intro/links and `feeds.txt` updated the `winter.fireworks` wording |

The December 15 rendered-text `feeds.txt` copy was not kept: it was page text,
not the raw Markdown source, so diffing it against later raw copies is noisy.
The old Blackbox feature PDFs are kept separately under
`context/history/0021-specs/`.

## Map data export

The analyzed game map/road/telemetry-data package is kept here as
[`map-data-export/`](map-data-export/README.md). Its source references point to
local-only research files under `.local/game-sources/` (ignored by git).
