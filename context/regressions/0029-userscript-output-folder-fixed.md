# REG-0029 — Built userscripts live under build/<channel>/<tool>/script, not a flat build/scripts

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
for `build/` are deleted. A flat `build/scripts/` staging folder is gone too: scripts sit
under their own tool. **Built userscripts are written to `build/<channel>/<tool>/script/` next to `extension/` and
`widget/`. That per-tool layout must not move — if you see the userscript folder
starting to wander, panic.**
