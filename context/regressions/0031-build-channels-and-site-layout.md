# REG-0031 — Build channels and Pages site layout are fixed

- **Status:** fixed
- **Area:** build / channel and release layout
- **Source:** scripts/build.mjs, .github/workflows/ci.yml
- **Guard:** test/targets.test.ts — "build channels, release assets and the Pages site keep their fixed layout"

## What regressed

The build mixed release assets, channel-specific outputs and CI assembly, so the local layout did
not match what CI published. The tree is now one channel per build:

- locally `npm run build` writes the current tree straight into `build/` (`landing/`, `analyzer/`,
  per tool `<tool>/{script,extension,widget}/`, extension zip inside `<tool>/extension/`)
- CI builds the two branch worktrees with the same script and lays them out as `build/main/`
  and `build/experimental/`

CI assembles `build/site/` from the stable and experimental landing/analyzer only. Rollout assets go
to the rolling `latest` release for main and the rolling `preview` release for experimental. Do not
move these folders or collapse the channels back into one tree.
