# REG-90001 — Live overlay parts are loose shared-context callbacks, not normal OOP modules

- **Status:** open — refactor required
- **Area:** architecture / live parts, delta ownership
- **Source:** `src/live/parts/*`, `src/live/index.ts`, `src/live/addons.ts`, `src/live/targets/widget/host.ts`, `src/delta/*`
- **Guard:** pending refactor — requires architecture/type regression guards in the refactor change

## Status note (2026-12-24)

Delta now lives in the shared `src/delta` domain by developer decision; live -> blackbox import and fake widget globals were removed. The remaining live runtime/shared-state part is still open.

## What regressed

The live overlay is split into files under `src/live/parts/`, but they are not real
components: they are functions registered into a shared mutable catalogue through
`addons.ts` / `parts/index.ts` and draw against one mutable `ctx` object built in
`src/live/index.ts`. The code uses `@ts-nocheck`, weak names (`ctx`, `u`, `m`, `W`, `d`),
shared mutable state and implicit coupling between parts, add-ons, settings, layout and
paint loop. Splitting into files without encapsulation is not decomposition.

Delta makes the boundary worse: drawing lives in `src/live/parts/delta.ts`, while the
runtime/store/tracker/geometry live in `src/delta/*`. The live widget
(`src/live/targets/widget/host.ts`) imports `installDelta` from Blackbox directly and
fakes a minimal Blackbox panel, so a live widget runs delta without Blackbox only by
bundling and bootstrapping Blackbox's delta code.

## Required refactor (not cosmetic)

1. **Architectural redistribution.** Separate layers and ownership explicitly: live
   parts are presentation components; delta runtime/store/tracker is a domain service
   behind a typed interface; no `live -> blackbox` imports; each target (Blackbox,
   extension, userscript, widget) is a composition root choosing its services.
2. **Normal OOP.** Each part is a class/component with encapsulated state, explicit
   dependencies and named methods (`draw`, `layout`, `settings`, looks, etc.), not
   callbacks over one shared `ctx`. Registry/catalogue is typed and does not let parts
   mutate each other.
3. **Proper names.** Use domain names for classes, methods, fields and files; remove
   `ctx`, letter-soup variables and historical abbreviations; names must describe what
   the thing is/does.
4. **Cover with types.** Remove `@ts-nocheck` and `any` from live parts, add-ons and
   delta runtime; define explicit interfaces for the part contract, render model,
   settings and delta provider; typecheck must cover the whole tree.
5. **Not cosmetic.** This is a real module-boundary refactor with behavior preserved,
   not renames/reflows. Add architecture and regression tests that fail if shared-scope
   callbacks, `@ts-nocheck`, direct `live -> blackbox` imports or untyped public
   boundaries return.
