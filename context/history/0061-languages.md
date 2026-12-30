# HIST-0061 — The tools in 23 languages

- **Date:** 2026-12-30
- **Area:** localization / every tool / manual
- **Issues:** [ISSUE-0012](../issues/0012-locales-from-original-site-languages.md)

## Later additions

- The Language page became a shared common section (`78e43b17`); standalone live telemetry without the recorder can pick its language too (`ff2ed2b9`).
- Analyzer guides and tour translated (`609c2bdc`); finalization added the 12 new guide/widget UI keys across all languages and widget `force_english`.

## Decision

- **The tools go on writing English.** It is translated where it leaves them: text and titles in the page as they appear (`PageTranslator`), text drawn on canvases and in PDFs while the drawing runs
  (`speaking`), dialogs and copied texts (`dialogs`, `say`). So no call site needs a key, and new code works in English before anybody translates it.
- **The English text is the key**, with `{0}` for values. A text is looked up as it is, then as a pattern, then as something put together from other messages; a pattern counts only when nothing of the
  English is left over, so a sentence is never half translated. What is not found stays English.
- **One JSON file per language** in `src/locales`, the manual's in `src/user_manual/locales`. `npm run translations` counts what is missing. `src/meta/scripts/messages.mjs` finds the messages in the
  sources; what it cannot see (texts put together at run time) stands in `extra.txt`.
- **Where they are**: files of their own in the extension and on the site, packed inside the userscript, the widgets and the one-file analyzer. Only the language in use is read.
- **Where it is picked**: the recorder's Language page is for every tool. Live telemetry without the recorder has a page of its own, which goes away when a recorder turns up.
- **The manual is one HTML file** with a language menu, pictures and fonts inside. The PDF is still made, in English. A PDF per language would have been 22 more files of the same size.
- Names of options in the manual come from the tools' own translations, so the two cannot call one thing by two names.

## What stays English

Names of the game and the site (tracks, cars, Dyno sliders, Saves, Restore), file columns, what goes to Claude, the theme template for an AI, the pictures in the manual.
