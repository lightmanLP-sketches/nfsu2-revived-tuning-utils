# Feature manual

The source of `BLACKBOX-<version>-feature-documentation.pdf`: what every part of BLACKBOX
does, for the people who use it. It describes the current version only. It is not a
changelog; older versions are mentioned only where old recordings or settings need it.

## Build

Requires Node dependencies (`npm install`), Python 3.10+, the project dependencies
(`pip install ./src/manual`), Git LFS fonts and an installed Chrome or Chromium.

```
npm install
pip install ./src/manual
git lfs pull                        # the fonts
npm run build                       # first: creates build/landing/
python src/manual/build.py          # build/manual/BLACKBOX-<version>-feature-documentation.pdf
```

| Path | What it is |
|---|---|
| `resources/manual/chapters/*.html` | the text, one file per chapter, in reading order |
| `resources/manual/images/` | the pictures |
| `resources/manual/style.css` | the look on paper |
| `src/manual/build.py` | chapters -> one page -> PDF with bookmarks and a clean cover |
| `src/manual/pyproject.toml` | the manual's Python dependencies |
| `src/manual/help-texts.mjs` | hands the analyzer's own help texts to the build |
| `src/manual/screenshots.py` | retakes the analyzer's pictures from the built analyzer |

CI runs the manual build separately after `npm run build` for each channel that has this source, so the PDF is published under the landing page (`/manual/` for stable, `/experimental/manual/` for preview) and linked from it.

## Places in the text

- `{{version}}`: from `src/blackbox/package.json`
- `{{about:<screen>}}`: the line under a screen's name, from `src/analyzer/help/content.ts`
- `{{measures}}`, `{{sections}}`: the glossary, from the same file

So a change to the app's help reaches the manual by itself.

## Pictures

`npm run build`, then `python src/manual/screenshots.py recording.csv sheet.csv`. The
recording is only read; do not commit it. Pictures that need something the recording does
not have are left as they are and named at the end. Those of the recorder and the overlay
(`e-*`, `et-*`, `bp-*`) come from the game.

`resources/manual/images/` is tracked in Git LFS with the other resources (`/resources/**`).
