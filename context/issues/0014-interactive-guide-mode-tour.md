# ISSUE-0014 — Interactive guide mode / tour for the analyzer

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** analyzer / onboarding / help & guide / accessibility

## Complaint

> interactive guide mode/tour for analyzer. low-mid priority accessability

## Context

The analyzer currently has a static Help & guide screen (`src/analyzer/help/guide.ts`, copy in `content.ts`) plus `?` tips. There is no interactive guide mode/tour that walks a user through the analyzer's workflow and screens on the loaded data. (The 5.4.3 whats-new copy only mentions the existing Help & guide; confirm at implementation time whether any partial tour exists.)

## Desired outcome

Low-to-mid priority accessibility: add an interactive guide/tour mode that introduces the analyzer and its main workflow (load/record -> Overview -> Corners/Replay -> Tuning/Where to find time) step by step, highlights the relevant controls/screens, supports next/back/skip, works with the existing Simple/Detailed/Full/Custom views, and does not block normal use. Keep it easy to dismiss/remember and keep the static Help & guide in sync where copy overlaps.

## Documentation notes (appended 2026-12-27)

- Static help/guide already documented:
  - `context/history/0008-blackbox-4.2-changelog.md` CH-018: added `help/content.ts`, `help/tips.ts` (`?` markers, hover/click/focus `#tip`), `help/guide.ts` guide tab, registered `guide` in nav/levels; smoke verified 22 help marks, visible tip, guide 9 sections / 61 glossary rows / brand mark, 0 errors; all 13 tabs visited.
  - CH-045: reviewed Help & guide/content/tips against PR copy; no code changes needed. `context/history/0007-blackbox-4.2-analyzer-merge.md` marks `?` tips and Help & guide page done; `0006-blackbox-4.2-updates.md` item 19 lists `?` tips and Help & guide page under analyzer settings/help.
  - `context/history/0012-blackbox-4.2-pdf-diff.md`: analyzer screens include Help & guide; view levels are Simple/Detailed/Full/Custom via settings levels.
  - `context/history/0028-blackbox-5.1.3-diff.md`: Declutter hides all `?`, descriptions, notes and disclaimers while Help & guide still has everything; glossary entries added; keyboard keys include 1-9 screens, `[` `]` previous/next, Space play/pause, arrows step/corner, R restart, Z zoom, `?` quick help, Esc close.
  - `context/history/0040-blackbox-5.4.1-pr-review.md`: save help/guide updates (#13, #17) and off-road labels/guide copy (#19).
- Current implementation/docs:
  - `src/analyzer/README.md`: `help/` has `content.ts` (help/tips copy), `tips.ts` (`?` markers and floating `#tip`), `guide.ts` (Help & guide screen); `screens/nav.ts` has the `help/guide` tab.
  - `src/analyzer/help/guide.ts`: static HTML sections currently include Getting started, The screens, Making screens calmer, Words and numbers, Recording tips, Keyboard, Themes, Something looks wrong?, Race sheets, Your game save (experimental), and About BLACKBOX; no step/spotlight/next-back state or interactive tour component in this module.
  - `src/analyzer/ui/whats-new.ts`: 5.4.3 blurb says "Help & guide has the tour"; this refers to the static guide page rather than an interactive tour (confirm before implementing).
  - `resources/user_manual/chapters/07-analyzer.html`, `08-screens.html`, `10-settings.html`, `12-glossary.html`: manual documents analyzer screens/controls/settings/glossary and mentions `(?)` headings, Display/Jump to/Laps/Start/Declutter controls; `src/user_manual/build.py` builds manual chapters.
  - `src/analyzer/settings/levels.ts`: Simple/Detailed/Full/Custom view tab sets include `settings` and `guide`; `src/analyzer/display/laps.ts` treats `guide` like a no-lap-count screen.
- Gap: docs and code describe a static Help & guide screen, `?` tips, Declutter and manual; no interactive tour/guide mode (step progression, element highlight/spotlight, next/back/skip, state persistence) is documented or implemented. Build on existing guide content/screens and preserve Declutter/help behavior.

## Built (2026-12-29)

`src/analyzer/help/tour-steps.ts` (what it says and points at) and `src/analyzer/ui/tour.ts` (the card and the frame around the control).

- Up to 13 steps: recordings, screens, view, route and car, Overview, laps, reference, Corners, Replay, Driving, Tuning (named experimental), Export, help.
  Steps whose screen the view leaves out are skipped (Simple: 10), and with nothing loaded only the two that make sense are shown.
- Next, Back, End tour, Esc. It covers nothing: the page can be used meanwhile, and when another screen is opened the card waits.
- Started from Help & guide and from the quick help (?). Offered by itself only to someone new, after their first recording, once; whatever
  the answer, `settings.tour` keeps it. Nobody who updates is asked.
- Moving is by keyboard as well: the card takes the focus at the start and gives it back at the end; its text is read out (`aria-live`).
- Checked at 1440, 1100 and 390 pixels, in Simple, Detailed and Full, and in the analyzer window inside the game.

Guard: `src/meta/tests/analyzer-tour.test.ts`.
