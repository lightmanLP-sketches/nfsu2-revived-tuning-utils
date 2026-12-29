# Languages

One file per language: `{ "English text": "translation" }`. The English text is what stands in the sources, so nothing else has to be changed to correct a translation: edit the right side, keep the left.

- `{0}`, `{1}` are values (a time, a lap, a car). Each one of the English text has to be in the translation, in any order.
- `<b>…</b>` and the other tags have to be there too.
- A translation that is the same as the English text is a choice (a name, a unit), not something left to do.
- What has no translation shows in English. `npm run translations` counts what is missing, `npm run translations -- de` lists it.
- `extra.txt` has the texts the script cannot find in the sources, because they are put together as the tools run.

The manual has its own files in `src/user_manual/locales/`, made the same way.

The translations were made by an AI. Corrections by people who race in the language are very welcome.
