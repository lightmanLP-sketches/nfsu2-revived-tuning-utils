# 06 — live-refactor-review

- Subagent: `live-refactor-review`
- Completed: `2026-12-24T07:01:23.604Z`
- Source order: 6

---

Reviewed the live-overlay refactor against the pre-refactor code. Concrete behavior regressions:

1. **Existing braking-point add-on styles break**
   - `src/live/catalog.ts:70,80-88` now expects styles as `{ id, label, height }` objects and reads `style.id`.
   - `src/live/addons/braking-point.ts:204` still supplies legacy tuples, e.g. `['lamps', 'Text and lamps', 38]`.
   - Result: `lookFor('cue')` returns `undefined` (coerced to `''`), the menu renders `<option value="undefined">undefined</option>` for all cue looks, `styleOf('cue')` is empty, and the `big`/`bar` looks can never be selected or drawn (always falls back to `DRAW`). `heightFor` also ignores the alternate look heights. This also breaks any third-party add-on using the prior styles format.

2. **Free-layout dragging jumps trimmed parts**
   - `src/live/free-layout.ts:27-28,41-42` captures `existing` before creating the piece, so inside the `pointerdown` handler `existing` is always `undefined` and `crop` is always `{ x: 0, y: 0 }`.
   - Old code read `pieces.get(id).crop` at pointerdown. Since `placePiece` (`:167-168`) adds `crop.x/y` back to `state.pos`, dragging any trimmed piece now offsets its position by the crop margins on the first move (e.g. the dial jumps by its trimmed margin) and that shifted position is saved.

3. **Delta part no longer appears for pre-lap sector flashes**
   - `src/live/catalog.ts:21-23` defines delta readiness as `Boolean(delta.flash) || status ok/off`.
   - Pre-refactor `paint.ts` included `Boolean(ctx.sectors?.flash())` in `READY.delta`, so a sector split could show the delta part before a reference lap existed. That condition is gone; the delta is now hidden until another ready condition is met.

4. **Add-on drawing kit `theme` contract changed from string to function**
   - `src/live/addons.ts:27` now exposes `theme: () => ctx.theme()`, whereas the old add-on API returned the theme string (`ctx.theme()`).
   - External add-ons comparing `u.theme === 'map'` (or similar) now break. The in-repo braking point happens to tolerate both via a `typeof` check, but this is an incompatible public add-on API change.
