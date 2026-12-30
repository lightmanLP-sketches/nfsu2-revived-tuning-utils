# REG-90032 — Default route ignored the dropped batch

- **Status:** fixed
- **Area:** analyzer / routes, loading
- **Source:** `src/analyzer/routes.ts` (`defaultRouteOf`), `src/analyzer/app/library.ts`, `src/analyzer/ui/loading.ts`
- **Guard:** `src/meta/tests/analyzer-route-default.test.ts`

## What regressed

After dropping one or more recordings, the analyzer picked the route with the most recordings
instead of the route the dropped batch belonged to. A single dropped take could open a
different route than the one the user had just loaded.

## Fix

The dropped batch now picks its route (the route with the most recordings from that batch if
the batch spans several); without a dropped batch the biggest route still wins.
