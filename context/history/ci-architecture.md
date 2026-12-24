# CI architecture

`master` and `experimental/main` are separate branches with their own similar build
processes. The fixed layout is defined by `REG-0029`, `REG-0030` and `REG-0031`: CI invokes
the build for each branch worktree, then assembles both channels into the Pages site —
stable at the site root and experimental under `/experimental/`. Build/channel folders
must not move.

Separate per-branch builds are an alternative worth considering: each branch could run
its own build and push its result to a shared generated `ci` branch, which would collect
the Pages release. This would remove the current coupling where a workflow in one branch
has to know the other branch's build-script path. It is not implemented yet; the shared
concurrency and Pages deployment flow would need to be designed first.
