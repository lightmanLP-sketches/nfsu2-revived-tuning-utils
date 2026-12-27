# Analyzer against BLACKBOX 4.2 feature documentation (PDF)

- **Checked:** `experimental/main` @ `413642f`
- **Spec:** `context/history/0021-specs/BLACKBOX-4.2-feature-documentation.pdf` / extracted `context/history/0021-specs/BLACKBOX-4.2-feature-documentation.txt`
- **Scope:** analyzer sections 06–10 (loading, toolbar, screens, export, settings/themes, math/glossary), compared with `src/analyzer/**`. Recorder/live-overlay sections are outside this analyzer-only tree.

## Matches confirmed in code

- Loading: BLACKBOX CSV, site session export (CSV and JSONL), zip and analyzer backup; route/lap grouping and start alignment remain in `parse.ts`, `routes.ts`, `ui/loading.ts`.
- Top bar and pinned toolbar: Route/Rename, Car, Circuit Auto/On/Off, Auto-crop, Start & finish, Start Full/Common; Reference, Laps menu (picks + counting), Display menu + Also on this screen bar, Jump to..., table sorting/drag-scroll/row caps/foldable lists.
- Screens present: Overview, Laps & sections, Head to head, Tune vs tune, Corners, Charts & map, Replay, Driving & car, Tuning, Export & backup, Ask Claude, Settings, Help & guide; view levels Simple/Detailed/Full/Custom.
- Export: summary/full PDF reports, PNG images, interactive HTML report, video/replay page, corner PDF/PNG/CSV, spreadsheets, site-format CSV, backup/restore, share card.
- Settings/themes: units, thresholds, calibration, presets/settings file, reset keeps recordings/groups/presets, six built-in themes + dark/light, theme maker, AI template, import/export/remove theme, help `?` tips and rel/analyzer reload.
- Ask Claude: 9 ready questions, offline copy path, summary sections, prompt rules, no direct network in standalone.
- Math/thresholds: defaults in `settings/defaults.ts` match PDF examples (overAngle 6°, underDeg 4°, hard 5, pedalOn 5, fullAt 95, slowrate 0.35, tyres on, charts default, etc.).

## Discrepancies

1. **Dyno slot and stance labels are gone from the analyzer.**
   - PDF pp. 24, 28–31 promise car data in Tuning/Tune vs tune with **Dyno slot and stance shown as labels** (not counted as tune changes).
   - **Dyno fixed:** `info.dyno.setup`/`info.dyno.custom` are now recorded in the optional block and shown as a label in Tuning (CH-053), matching the PDF; not counted as tune evidence.
   - **Remaining:** `stance` is deliberately not recorded (user decision: visual), and `rating` remains dropped; the PDF's promise of stance labels is therefore still unmet, intentionally.

2. **Documented `R` replay shortcut was missing — fixed in CH-054.**
   - PDF p. 37 lists analyzer `R`: replay back to the start; PR also implemented `,`/`.` (frame step), `c` (cycle camera), `+`/`=`/`-` (zoom).
   - `src/analyzer/ui/listeners.ts` now handles all of them via `replaySeek`/`replayCycleCam`/`replayZoom`; Settings → Keyboard copy lists `R`, `,`/`.`, `C`, and `+`/`=`/`−`.

3. **Overview has an extra lap-time bar card — intentionally kept, verified.**
   - PDF p. 22 Overview lists tiles, tip, leaderboard, Where to find time, Best possible, track and personal bests; lap-time bars are not part of Overview (they are report/PDF content).
   - Ours keeps `Lap times in order` / `Run times in order` bars on Overview (`src/analyzer/screens/overview.ts:206`) by user decision. Browser check: canvas 1140×210, 21,878 non-transparent pixels, three lap colours drawn (L1/L2/L3); Display shows `4 of 5`.

4. **View preset selector contains an extra placeholder entry — fixed CH-055.**
   - PDF pp. 19/32 define four levels: Simple, Detailed, Full, Custom.
   - Removed `<option value="">View: custom</option>`; browser check now shows exactly Simple, Detailed (selected), Full, Custom.

5. **Jump-to-section labels include help `?` and hidden headings — fixed CH-055.**
   - PDF p. 20: “Jump to... any section of the current screen.”
   - `ui/toolbar.ts` now uses PR's `h2.part,h3,.card>b`, filters `e.closest('[hidden]')`, strips `.qi` nodes from labels, indents h3/card headings, and stores the chosen `jumpHeads` list shared with `ui/listeners.ts` (no index drift). Browser check: driving jump lists `Technique`, `All of them`, `Car & grip`, etc., with no `?`.

## Not discrepancies

- `Overview` lap bars happen to be an extra feature in the modular port, not a reason to remove code under the current read-only review rule; record for a separate product decision.
- Build size differences vs PR are recorded in `0011-blackbox-4.2-build-diff.md` and are not PDF feature gaps.
