# ISSUE-0012 — Localize the tools into the original site's languages

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** localization / accessibility / UI copy

## Complaint

> Make locales for different languages, based on list on the original site. Just simple accessability with low priority.

## Context

Low-priority accessibility work: make the UI available in the languages listed on the original site. Use that language list as the reference for locale coverage and confirm it before implementing. The original site's language mapping includes: English (`en`), French (`fr`), German (`de`), Italian (`it`), Spanish (`es`), Dutch (`nl`), Swedish (`sv`), Danish (`da`), Finnish (`fi`), Korean (`ko`), Chinese Traditional (`zh-Hant`), Japanese (`ja`), Russian (`ru`), Thai (`th`), Portuguese Brazil (`pt-BR`), Polish (`pl`), Turkish (`tr`), Hungarian (`hu`), Ukrainian (`uk`), Czech (`cs`), Slovak (`sk`) and Greek (`el`).

Scope to decide while implementing: which tools/surfaces get locales first (analyzer UI/help/tips/guide, recorder/live widgets, landing/manual as practical), how language is chosen (user setting and/or browser language with an English fallback), and how saved settings/data remain compatible across locales.

## Desired outcome

A simple locale mechanism and initial translated locales based on the original site's language list, with English fallback and incremental translation support. Keep it lightweight; no heavy framework unless justified. Low priority, but accessible language selection should be discoverable.

## Documentation notes (appended 2026-12-27)

- Existing locale-related documentation is narrow:
  - `context/history/0008-blackbox-4.2-changelog.md` CH-062: reverse track naming with localized game names; game `track_name` returns localized `REVERSE_TRACK_NAME_<id>`; added `src/common/telemetry/reverse-tracks.ts` with 56 track IDs that have a game reverse-name table (from a game language dump); `gameName` and recorder `notePlace` skip the extra suffix for those tracks, with English regex only as fallback; tests cover localized reverse names.
  - `context/history/0010-blackbox-4.2-blackbox-merge.md` row #3: recorder core kept locale-aware reverse naming (live-filename throttle skipped). `context/formats/v4-blackbox.md`: `race.routeKey` exists because localized track names are not safe route identifiers and is used for matching across languages and reverse variants.
  - `context/history/0024-blackbox-5-port.md` / `0028-blackbox-5.1.3-diff.md`: no UI localization work; added help/guide/Ask Claude/race story/setup advice copy is English, and localized game names are handled only for reverse suffixes/route keys.
  - `src/analyzer/claude.ts` prompt includes "Answer in the language the request is written in"; `resources/user_manual/chapters/09-export.html` repeats this. That is response language, not UI locale support.
- Current UI/manual strings are hardcoded English:
  - `src/analyzer/help/content.ts` and `guide.ts` hold English HELP/COLHELP/TABHELP/guide copy; `src/analyzer/README.md` lists the `help/` modules.
  - `resources/user_manual/chapters/*.html` are English-only manual chapters built by `src/user_manual/build.py`.
  - `src/analyzer/analysis/tuning.ts`, `features/dyno-text.ts`, `screens/dyno-card.ts`, `report/dyno-picture.ts` format numbers with `'en'`; some history/report/share-card code uses the default locale for dates.
  - `context/history/0001-analyzer-code-review-2026-12-14.md` notes that the PDF cover uses `new Date().toLocaleDateString()`, making PDF bytes date-dependent (keep report/regression checks in mind if date formatting changes).
- Gap: repo docs contain no localization architecture, message catalog, language picker, translation workflow or locale tests. The original site's language list is not in repo docs; re-confirm the reference list recorded in this issue's Context against the original site before implementation. The existing localized game-name/reverse handling is the only locale-sensitive path and has its own guard.

## Conclusion (2026-12-30)

Every language of the list above, and Bulgarian, in every tool: recorder, live telemetry, settings window, analyzer with its help, guide, reports, pictures and video, widgets, converter, start page, and
the manual (HIST-0061).

- **Chosen** in ⚙ → Language, in the analyzer's top bar and on the start page and the converter. Until then the tools follow the browser, widgets always the site.
- **English is the key**: the sources keep their English texts, and `src/locales/<code>.json` holds English → translation. What has none shows in English. No framework was added.
- **Saved data does not know of languages**: settings, recordings, file columns, route keys and tune names are what they were, so a file opens the same in every language.
- **Stay in English**: names the game or the site uses, file columns, what is sent to Claude, the theme template for an AI, and the manual as a PDF and its pictures.

The list was taken from this issue. The site's own menu could not be read from where this was made, so please compare it once.
The translations were made by an AI and no native speaker has read them. `src/locales/README.md` says how to correct one.
