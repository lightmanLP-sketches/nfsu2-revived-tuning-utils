# CI architecture

`master` and `experimental/main` are separate branches. The rebuild pipeline is
centralized on `master`; both source branches only send a lightweight signal.

Each source branch keeps `.github/workflows/ci.yml`:

- On push/workflow_dispatch it sends `repository_dispatch` (`event_type: rebuild`) with
the pushed `source_branch` and `source_sha`. The token only needs `contents: write`.
- On pull_request it calls the central callable workflow for the PR check (`./` on
`master`, or `@master` from `experimental/main`).

The full pipeline lives in `.github/workflows/build-pages.yml` on `master`, triggered by
`repository_dispatch` and `workflow_call`. It checks out the source branch commit for the
tests, builds both branch worktrees with their own `npm ci`, assembles the Pages site
(stable at the root, experimental under `/experimental/`), publishes the rolling
releases and deploys Pages. The fixed layout is defined by `REG-0029`, `REG-0030` and
`REG-0031`.

All centralized rebuilds share one concurrency group with `cancel-in-progress: true`:
when another signal arrives, the older rebuild is cancelled and the newer run rebuilds
both channels from the latest refs. This avoids races without losing either channel.
