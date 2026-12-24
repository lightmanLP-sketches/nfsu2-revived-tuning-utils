# CI architecture

`master` and `experimental/main` are separate branches with their own similar build
processes. Each source branch keeps only a caller workflow (`.github/workflows/ci.yml`)
triggered on push/pull_request/workflow_dispatch. The caller on `master` uses the local
callable workflow; the caller on `experimental/main` references it on `master`:
`uses: lightmanLP-sketches/nfsu2-revived-tuning-utils/.github/workflows/build-pages.yml@master`.

The full pipeline lives in `.github/workflows/build-pages.yml` on `master` and is callable
via `workflow_call`. It checks out both branch worktrees, runs each branch's build,
assembles the Pages site (stable at the root, experimental under `/experimental/`),
publishes the rolling releases and deploys Pages. The fixed layout is defined by
`REG-0029`, `REG-0030` and `REG-0031`.

Concurrency is one shared group with `cancel-in-progress: true`: when another source push
arrives, the older run is cancelled and the newer run rebuilds both channels from the
latest refs. This avoids races without losing either channel.
