# REG-90017 — Tampermonkey editor showed ESLint noise for the minified userscript

- **Status:** fixed
- **Area:** build / userscript, editor lint
- **Source:** `src/meta/scripts/build.mjs`
- **Guard:** generated userscript header contains `/* eslint-disable */`

## What regressed

Opening a built userscript in Tampermonkey's editor filled the Problems panel
with `eslint: no-sequences` and `eslint: no-return-assign` warnings. Those
patterns come from esbuild's minified output, not from the TypeScript sources,
and Tampermonkey lints the whole script with its bundled ESLint config.

## Fix

The userscript build writes `/* eslint-disable */` right after the
`// ==/UserScript==` metadata block, so Tampermonkey's inline ESLint control
comment suppresses the minifier-only warnings while keeping minification.
