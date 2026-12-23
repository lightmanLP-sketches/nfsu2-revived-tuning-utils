# Feature manual

The source of `BLACKBOX-<version>-feature-documentation.pdf`: what every part of BLACKBOX
does, for the people who use it. It describes the current version only. It is not a
changelog; older versions are mentioned only where old recordings or settings need it.

## Build

```
npm install
pip install playwright pypdf pillow
playwright install chromium
git lfs pull                 # the fonts
npm run manual               # build/manual/BLACKBOX-<version>-feature-documentation.pdf
```

| Path | What it is |
|---|---|
| `chapters/*.html` | the text, one file per chapter, in reading order |
| `images/` | the pictures |
| `style.css` | the look on paper |
| `build.py` | chapters → one page → PDF with bookmarks and a clean cover |
| `help-texts.mjs` | hands the analyzer's own help texts to the build |
| `screenshots.py` | retakes the analyzer's pictures from the built analyzer |

## Places in the text

- `{{version}}`: from `src/blackbox/manifest.json`
- `{{about:<screen>}}`: the line under a screen's name, from `src/analyzer/help/content.ts`
- `{{measures}}`, `{{sections}}`: the glossary, from the same file

So a change to the app's help reaches the manual by itself.

## Pictures

`npm run build`, then `python3 manual/screenshots.py recording.csv sheet.csv`. The
recording is only read; do not commit it. Pictures that need something the recording does
not have are left as they are and named at the end. Those of the recorder and the overlay
(`e-*`, `et-*`, `bp-*`) come from the game.

`images/` is ordinary Git content, about 7 MB. Move it to LFS with a line in
`.gitattributes` if it grows.
