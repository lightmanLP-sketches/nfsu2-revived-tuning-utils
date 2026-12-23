# REG-0039 — Closing the analyzer in Firefox userscripts threw on window delete

- **Status:** fixed
- **Area:** blackbox / userscript analyzer viewer
- **Source:** src/blackbox/targets/script/viewer.ts
- **Guard:** src/meta/tests/targets.test.ts — "script analyzer close clears its teardown hook without deleting from window"

## What regressed

The userscript analyzer's `close()` invoked the analyzer teardown and then deleted
`window.__nfsu2AnalyzerTeardown`. Firefox userscript sandboxes expose `window` through a
proxy whose `deleteProperty` returns false for expando properties, so strict-mode code
threw `TypeError: can't delete property '__nfsu2AnalyzerTeardown'` mid-close. The session
had already been detached, leaving its listeners and overlay element behind and breaking
the next open. The hook is now cleared by assignment inside a guarded `try` block, and
cleanup always proceeds.
