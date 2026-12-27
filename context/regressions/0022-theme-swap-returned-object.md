# REG-0022 — createThemeSwap returned an object instead of the function callers invoked

- **Status:** fixed
- **Area:** analyzer / exports
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "Along the way: the share card and the PDF never ran at all"
- **Guard:** test/theme-swap.test.ts — both tests

## What regressed

`createThemeSwap()` returned `{ withTheme }`, while call sites used the return value as the function (`const withTheme = createThemeSwap(…)`). Every share card and PDF export threw `t is not a function` before drawing the first pixel.

`createThemeSwap()` returns the function itself. It restores the screen theme, including when the callback throws, and the `look` paint hook is not called over the screen.
