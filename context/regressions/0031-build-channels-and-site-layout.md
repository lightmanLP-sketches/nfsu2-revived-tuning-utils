# REG-0031 — Build channels and Pages site layout are fixed

- **Status:** fixed
- **Area:** build / channel and release layout
- **Source:** scripts/build.mjs, .github/workflows/ci.yml
- **Guard:** test/targets.test.ts — "build channels, release assets and the Pages site keep their fixed layout"

## What regressed

The build mixed release assets, channel-specific outputs and CI assembly, so the local layout did
not match what CI published. The tree is now one channel per build:

- `build/main/` — stable build (`npm run build`)
- `build/experimental/` — preview build (`node scripts/build.mjs --experimental`)
- each channel contains `landing/`, `analyzer/` and per tool `<tool>/{script,extension,widget}/`,
  with the extension zip inside `<tool>/extension/`

CI assembles `build/site/` from the stable and experimental landing/analyzer only. Rollout assets go
to the rolling `latest` release for main and the rolling `preview` release for experimental. Do not
move these folders or collapse the channels back into one tree.
