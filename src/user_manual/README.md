# Feature manual

The source of `BLACKBOX-<version>-feature-documentation.pdf`: what every part of BLACKBOX
does, for the people who use it. It describes the current version only. It is not a
changelog; older versions are mentioned only where old recordings or settings need it.

## Build

Requires Node dependencies (`npm install`), Python 3.10+, the project dependencies
(`pip install ./src/user_manual`), Git LFS fonts and an installed Chrome or Chromium.

```
npm install
pip install ./src/user_manual
git lfs pull                        # the fonts
npm run build                       # first: creates build/landing/
python src/user_manual/build.py     # build/user_manual/BLACKBOX-<version>-feature-documentation.pdf
```

| Path | What it is |
|---|---|
| `resources/user_manual/chapters/*.html` | the text, one file per chapter, in reading order |
| `resources/user_manual/images/` | the pictures |
| `resources/user_manual/style.css` | the look on paper |
| `src/user_manual/build.py` | chapters -> one page -> PDF with bookmarks and a clean cover |
| `src/user_manual/pyproject.toml` | the manual's Python dependencies |
| `src/user_manual/help-texts.mjs` | hands the analyzer's own help texts to the build |
| `src/user_manual/screenshots.py` | retakes the analyzer's pictures from the built analyzer |

CI runs the manual build separately after `npm run build` for each channel that has this source, so the PDF is published under the landing page (`/user_manual/` for stable, `/experimental/user_manual/` for preview) and linked from it.

## Places in the text

- `{{version}}`: from `src/blackbox/package.json`
- `{{about:<screen>}}`: the line under a screen's name, from `src/analyzer/help/content.ts`
- `{{measures}}`, `{{sections}}`: the glossary, from the same file

So a change to the app's help reaches the manual by itself.

## Pictures

`npm run build`, then `python src/user_manual/screenshots.py recording.csv sheet.csv`. The
recording is only read; do not commit it. Pictures that need something the recording does
not have are left as they are and named at the end. Those of the recorder and the overlay
(`e-*`, `et-*`, `bp-*`) come from the game.

`resources/user_manual/images/` is tracked in Git LFS with the other resources (`/resources/**`).
