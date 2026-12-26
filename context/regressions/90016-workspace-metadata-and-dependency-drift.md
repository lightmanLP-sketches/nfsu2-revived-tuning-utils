# REG-90016 — Package versions, dependencies and author credits drifted

- **Status:** fixed
- **Area:** architecture / workspace packages, metadata, build
- **Source:** `src/*/package.json`, `project.json`, `src/meta/scripts/build.mjs`, `src/meta/docs/build.py`
- **Guard:** `src/meta/tests/workspace-metadata.test.ts` — "workspace packages have independent versions sharing one major number", "workspace dependency sets point only at valid shared-major workspace packages", "project metadata is the single source of author names"

## What regressed

All tools lived in one npm package and build tree. Their versions were copied
between tool manifests and build constants, author names were repeated in
manifests, landing HTML, UI credit lines, analyzer credits and manual chapters,
and every tool shared the root runtime dependency set (including compression
and Parquet libraries used only by common telemetry code).

## Fix

Sources stay in their original `src/*` folders, each with a workspace `package.json`. Each package owns
its version and dependency set; all package versions share the major number
from `project.json` (`majorVersion`). Author names and roles live only in
`project.json`; tool manifests, generated manifests/userscripts/widgets, UI
credits, manual placeholders and build/docs code derive them from that source.
`common` owns the zip/Parquet dependencies, `analyzer` adds only `fflate`,
and the tool packages depend only on the workspace packages they use. `src/archived/accel-graph` stays archived and is not a workspace or build target.
