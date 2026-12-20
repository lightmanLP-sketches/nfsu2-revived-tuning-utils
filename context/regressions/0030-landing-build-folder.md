# REG-0030 — Landing build output spilled into the build root

- **Status:** fixed
- **Area:** build / Pages landing output
- **Source:** scripts/build.mjs, .github/workflows/ci.yml
- **Guard:** test/targets.test.ts — "experimental channel publishes under /experimental with site-local downloads"

## What regressed

`npm run build` wrote `index.html`, `landing.css`, `img/` and `fonts/` directly into the root
of `build/` next to the tool folders. The whole landing now builds into `build/<channel>/landing/`; CI copies
that folder's contents to the Pages site root (`site/` and `site/experimental/`) and removes the
duplicate `landing/` directory. The build root should contain folders only.
