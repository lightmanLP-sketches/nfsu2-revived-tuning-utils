# ISSUE-0001 — Settings and recordings must share one storage across all builds

- **Source:** developer
- **Status:** open
- **Area:** storage / settings / recordings / analyzer

## Complaint

The developer wants settings and recordings kept in one common storage, the same across
all builds. The site and the game version must not keep separate stores either. If a split
is needed for some reason, it must be a flag written next to the record, not a separate
storage.

## Current mismatch

- Settings use per-tool storage (`SettingsStorage` in the recorder extension/userscript and
  in the live extension/userscript separately); keys are split into recorder and live lists,
  with a bridge between them.
- Analyzer targets use different stores: userscript-viewer analyzer gets `settingsStorage`,
  extension-iframe analyzer falls back to extension-origin `localStorage`, standalone/page
  analyzer uses page `localStorage`.
- Analyzer recordings live in IndexedDB `blackbox-analyzer`, separate per origin.
- Page `localStorage` settings of old releases are migrated away from the page, not shared
  with it, and the site contract REG-0049 forbids extension data in the page's `localStorage`.

## Desired outcome

- One shared storage for settings and recordings across recorder, live, analyzer and other
  builds.
- No separate storage by site or game version; when partitioning is unavoidable, store a
  flag alongside each record in that same storage.
