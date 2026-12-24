# CI architecture

`master` and `experimental/main` are separate branches with their own similar build
processes. They keep only a caller workflow: on push/pull_request it calls the shared
reusable workflow stored on the orphan `ci` branch
(`uses: lightmanLP-sketches/nfsu2-revived-tuning-utils/.github/workflows/ci.yml@ci`).

The full CI pipeline lives on `ci`: the shared workflow checks out both branch worktrees,
runs each branch's build, assembles the Pages site (stable at the root, experimental under
`/experimental/`), publishes the rolling releases and deploys Pages. The fixed layout is
defined by `REG-0029`, `REG-0030` and `REG-0031`.

Concurrency is one shared group with `cancel-in-progress: true`: when another source push
arrives, the older run is cancelled and the newer run rebuilds both channels from the
latest refs. This avoids races without losing either channel.
