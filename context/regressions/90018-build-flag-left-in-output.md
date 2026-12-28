# REG-90018 — Every tool stopped on start: a build flag was left in the outputs

- **Status:** fixed
- **Area:** build / userscripts, extensions, widgets, analyzer
- **Source:** `src/meta/scripts/build.mjs`
- **Guard:** `assertBuildFlagsReplaced` in the build itself: it fails when an output still holds a flag

## What regressed

`bundleOutputs` set `define: { __PROFILE__, ...options.define }` and then spread `...options` over it, so
any caller with a `define` of its own (all of them) replaced the whole object and `__PROFILE__` was never
filled in. In 5.6.0 the live userscript stopped with "`__PROFILE__` is not defined" on its first line, and
the same name was left in the recorder, both extensions and the analyzer page.

The tests did not see it, as they bundle the sources with their own flags.

## Fix

The caller's `define` is taken out of the options and merged. The build now reads its own outputs and
stops, naming the file and the flag, when one is left.
