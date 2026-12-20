# Analyzer build differences: experimental/main vs pr/blackbox-4.2

- **Ours:** `experimental/main` @ `413642f` (analyzer-only merge, OOP controllers)
- **PR:** `pr/blackbox-4.2` @ `3617ad7` (4.2.1)
- **Method:** clean `npm run build` on both trees; compare analyzer artifacts; smoke both standalone analyzers on the same sample recording.

## Checks

- `npm test`: **56/56 pass**; `npm run build:check`: up to date; repeated build is byte-identical.
- Standalone inline analyzer bundle equals `build/blackbox/extension/analyzer.js` (trailing newline only).
- Both built analyzers expose the **same 13 tabs** and tab headings:
  `overview`, `laps`, `versus`, `groups`, `corners`, `charts`, `replay`, `driving`, `tuning`, `export`, `ask`, `settings`, `guide`.
- Smoke test on both: **0 console/page errors**.

## Analyzer artifact differences

| Artifact | Ours (bytes) | PR (bytes) | Why |
|---|---:|---:|---|
| `build/analyzer/index.html` | 819455 | 754389 | Modular TS rewrite + OOP controllers + approved field/copy review changes vs PR shared-scope analyzer join |
| `build/blackbox/extension/analyzer.js` | 381372 | 323878 | Same analyzer bundle difference |
| `build/blackbox/extension/analyzer.html` | 438106 | 430534 | Analyzer shell + inline styles page differences between modular and PR builds |

Earlier check found same 13-tab surface and 0 errors; the current re-check below lists the concrete UI differences found.

Differences outside analyzer outputs (recorder, live overlay, landing, extension manifest/targets, fonts/icons) are intentionally out of scope for this analyzer-only branch.


## Re-check @ `413642f` vs PR `3617ad7`

Built both trees cleanly (`npm run build` in a detached PR worktree) and compared the analyzer artifacts and the same smoke run on `4-sample-recordings/scandalouz-circuit.csv`.

### Same

- 13 tabs and headings identical; both 0 console/page errors.
- Both inline analyzer HTML bundles equal their own `build/blackbox/extension/analyzer.js` (modulo trailing newline).
- Theme select and theme swap to `retro` (`#ff3fd1`) identical.

### Differences found

1. **View preset dropdown adds a placeholder.**
   - Ours (`src/analyzer/ui/frame.ts`): `preset.innerHTML` starts with `<option value="">View: custom</option>`, so the select has 5 entries including a lowercase `custom` placeholder.
   - PR (`parts/app/frame.js`): only the four real entries `Simple`, `Detailed`, `Full`, `Custom`.

2. **Overview has an extra lap-time bar card.**
   - Ours (`src/analyzer/screens/overview.ts`): adds `Lap times in order` / `Run times in order` canvas bars on Overview when `VALID.length > 1`.
   - PR (`parts/screens/overview.js`): no lap-time bars on Overview; the bars are only in the report/PDF (`parts/export/reports.js`).
   - Consequence in Display menu on Overview: ours `4 of 5`, PR `3 of 4` sections.

3. **Jump-to-section dock labels include help badges and hidden headings.**
   - Ours (`src/analyzer/ui/toolbar.ts`): reads `view().querySelectorAll('h3,.card>b')` and uses full `textContent`, so labels show `Leaderboard?`, `Where to find time?`, `Best possible?`, etc.
   - PR (`parts/ui/toolbar.js`): excludes `[hidden]` and strips child `.qi` help nodes before reading labels, so options show `Leaderboard`, `Where to find time`, `Best possible`, `Lap times in order`.
