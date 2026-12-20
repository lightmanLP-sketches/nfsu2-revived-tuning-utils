# REG-0029 — Built userscripts belong in build/scripts, not the repo tree

- **Status:** fixed
- **Area:** build / userscript output layout
- **Source:** scripts/build.mjs, .gitignore, .github/workflows/ci.yml
- **Guard:** test/targets.test.ts — "experimental channel publishes under /experimental with site-local downloads"

## What regressed

The build once committed two legacy userscript stubs (`build/nfsu2-blackbox.user.js` and
`build/nfsu2-accel-meter.user.js`) directly in `build/` and wrote full bundled code into them.
The files were dead weight: published builds ship through the rolling `latest` release and
Pages artifact, not the repo tree.

The stubs, their `legacyVersion` machinery, `build:check`, the pre-commit hook and the LFS rules
for `build/` are deleted. **Built userscripts are written to `build/scripts/` and nowhere else.
If that folder ever starts moving again, panic — do not "helpfully" relocate it.**
