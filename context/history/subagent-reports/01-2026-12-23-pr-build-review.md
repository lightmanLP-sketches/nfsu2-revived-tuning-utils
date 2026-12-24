# 01 — pr-build-review

- Subagent: `pr-build-review`
- Completed: `2026-12-23T15:04:48.697Z`
- Source order: 1

---

## Build/tooling/docs/context hygiene review — `c5606b4..pr/blackbox-5.2`

**Findings**

- **High — accidental debris:** `askask.png` (507 KB), `askguide.png` (1.7 MB), `asktuning.png` (795 KB) added at repo root in `06fd96c`, unreferenced anywhere in the tree (no HTML/MD/TS/PY references). Looks like leftover Ask-Claude screenshots → remove per AGENTS "No leftover debris".
- **Medium — portability:** `package.json:10` `"manual": "python3 manual/build.py"`. On Windows (this repo's dev environment) `python3` is usually absent (`python`/`py -3`); `npm run manual` fails out of the box. Use a platform-neutral invocation or document it.
- **Low — residue risk:** `manual/build.py:126,134` writes `manual/.manual.html` inside the tracked `manual/` directory and only removes it in `finally`. A killed build leaves it untracked and it is not in `.gitignore`. Use `tempfile` or add `manual/.manual.html` to `.gitignore`. Also `page_file.unlink()` would mask an earlier write error.
- **Low — docs mismatch:** `manual/build.py:5` lists `pip install playwright pypdf`, but `manual/screenshots.py` also needs `pillow` (README correctly lists it).
- **Low — history index formatting:** `context/history/INDEX.md:29-30` adds a blank line before the new rows, splitting the table (there is already one pre-existing split at line ~24); new rows render headerless. Drop the blank line.
- **Low — typed-code rule:** new/changed production code still introduces `any`: `src/blackbox/recorder/TrackData.ts:53` (`route: any`), `src/blackbox/delta/DeltaIdealBuilder.ts:24,101,123`, new `DeltaLapStore`/`DeltaTracker` helpers, `src/analyzer/app/index.ts:1718` (`as any`), `src/analyzer/app/environment.ts:10`. `npm run typecheck` passes, but AGENTS asks to avoid `any`.
- **Nit — regression record:** `context/regressions/0046-...md:5` uses `Source: nfsu2.xyz/feeds.html` (external contract) instead of a repo path like other records; guards (`settings-storage.test.ts`, `page-mount.test.ts`) exist and match.

**OK**

- `scripts/build.mjs`: only adds `GM_addValueChangeListener` to `GRANTS`; build/target layout untouched. `scripts/test.mjs` unchanged.
- Regression IDs 0039–0046 files and `INDEX.md` rows match one-to-one; REG-0038 guard path corrected and `rateAt` reference accurate; test names cited in records exist.
- Manual images are ordinary Git content as documented in `manual/README.md`; LFS rules unchanged.
- `AGENTS.md`/`README.md`/landing copy edits accurate and consistent with 5.2.0 manifests.
- New `src/**` modules are covered by existing `tsconfig.blackbox.json` include list.
- Version bumped to 5.2.0 in both manifests; `package.json` version left at 1.0.0 (pre-existing, unchanged).
