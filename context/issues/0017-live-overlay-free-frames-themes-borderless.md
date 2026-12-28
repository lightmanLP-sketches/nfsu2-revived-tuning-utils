# ISSUE-0017 - Live overlay free frames, themes and borderless behavior

- **Kind:** issue
- **Source:** developer
- **Status:** fixed
- **Area:** live telemetry / free layout / themes / frames / borderless

## Complaint

Original wording (2026-12-28):

> мне кажется хуйня полная по ui получается. сравни поведение рамок, тем, обводок, и
> прочего с мастером. на мастере скорее всего лежит правильная тема, с небольшими
> помарками.
> У нас сейчас проблемы и с тем, что вообще делает свитч бордерлесс, и с тем как
> именно темы должны влиять на виджеты в телеметрии, и с тем как рамки должны
> выглядеть, и с тем что их две блять рисуется если бордерлесс потыкать.
> напиши об этом ишью. сделай сравнение. сходи на мастер, посмотри и опиши под
> ишью результаты.

Earlier observation about the four free-widget screenshots:

> вот ты показал щас 4 скриншота. они все не каноничные, потому что это дизайн
> рамок блекбокса. у них 2 угла круглые и 2 угла острые. а должны быть все круглые.
> к тому же на черных похоже на наложение рамок.

## Comparison with master

Master reviewed at `c8a3c83`; current experimental at `b885103` plus the in-progress
worktree changes. This issue records the comparison, not an accepted implementation.

### Frames: stacked and free are two separate styling systems

Master stacked overlay (`#nfsu2-blackbox-live`):

- Default/ug stacked live panel: `border-radius: 10px` (all four corners rounded);
  no visible border (an early legacy rule sets `border-color` only, without style or
  width, and the later rule sets radius/background); background uses
  `var(--bxl-alpha)`.
- Themes change the live panel background via `var(--bxl-alpha)`; map/min/retro/digi/
  claude also have theme-specific border/radius/shadow rules for the stacked panel.

Master free layout (`#nfsu2-blackbox-live-free .bxl-piece`):

- Pieces have their own duplicate theme rules instead of sharing the stacked themes.
- Default: `1px solid rgba(148, 163, 184, 0.2)`, radius `8px`, background
  `rgba(8, 10, 14, calc(var(--bxl-alpha, 0.6) * 0.9))`.
- ug: `1px` cyan border, radius `2px 12px` (two sharp corners, two rounded corners),
  background `rgba(4, 14, 13, 0.6)` (hardcoded alpha).
- map: `2px solid #d5dbe0`, radius `16px`, background `rgba(10, 11, 10, 0.72)`.
- min: no border, radius `4px`, background `rgba(10, 12, 16, 0.28)`.
- retro: `1px solid #ff3fd1`, radius `6px`, background `rgba(22, 9, 40, 0.72)`,
  pink glow.
- digi: `1px solid rgba(0, 229, 255, 0.28)`, radius `0`, background
  `rgba(0, 0, 0, 0.7)`.
- claude: `1px solid #45423d`, radius `14px`, background `rgba(31, 30, 29, 0.72)`.

Consequences found in master:

- Free pieces do not match the stacked live panel frame: default free has a 1px border
  and 8px radius, stacked has no visible border and 10px radius; ug free has the
  asymmetric `2px 12px` radius and cyan border even though stacked ug is 10px and
  borderless.
- The theme styles for free pieces are duplicated, so theme/frame fixes in one layout
  do not automatically apply to the other.
- Master free themes ignore See-through except default (and min); their alphas are
  hardcoded. Current experimental changed them to `var(--bxl-alpha)`, so See-through
  now affects all free themes, but this diverges from master static colors and was
  not yet accepted as the canonical look.

### Two frames / backing architecture

- In master `src/live/paint.ts`, `paint()` draws a second rounded rectangle behind each
  part whenever Backing `state.plate > 0`:
  `roundRect(1, -1, BASE_W - 2, height + 2, 7)` filled with `rgba(0,0,0,plate)`.
  This applies to both stacked and free layout.
- In free layout the `.bxl-piece` DOM element already draws the theme frame/background.
  So with Backing > 0 there are two different rounded rectangles:
  the CSS theme frame (radius 0 / 2px-12px / 4 / 6 / 8 / 14 / 16 depending on theme) plus
  the canvas backing plate (radius 7, inset 1px). This creates the double-frame/double-
  background look, especially visible on dark/digi/ug themes.
- The current in-progress worktree moved the backing plate into the free piece CSS
  background stack and stopped drawing the canvas plate in free layout; this is one
  possible direction, not yet accepted.

### Borderless

Master `.bxl-borderless .bxl-piece`:

- Sets `background: transparent !important`, `border-color: transparent !important`,
  `box-shadow: none !important`.
- It does not remove border width (`map` keeps a 2px transparent border in the box
  model) and does not suppress the canvas backing plate.
- Because the canvas backing plate is independent of borderless, with Backing > 0
  borderless hides the CSS theme frame but leaves the black rounded backing plate.
  Toggling borderless therefore changes the look from two frames to one remaining frame
  (or back), and the surviving frame/inset can shift because border width and theme
  radius change.
- In stacked layout the same rule removes the outer container frame but per-part
  backing plates still draw on canvas when Backing > 0.
- Master also hides the resize grip in borderless until hover (`opacity: 0`, hover 1);
  current experimental behavior differs in how grip visibility is handled.

### Current experimental status

- Current HEAD/free layout already removed the old base border and changed some free
  theme backgrounds to `var(--bxl-alpha)`, while still keeping the asymmetric ug radius
  and map radius 16 mismatch.
- The working tree has further provisional changes: radius set to 10 for default/ug,
  theme borders restored/removed inconsistently, backing moved to CSS, canvas plate
  skipped for free. These are not a coherent final spec and are not accepted as fixed.
- The unresolved question is not only CSS values: the actual behavior of the
  Borderless switch, where backing is drawn, and what a theme is allowed to change on
  telemetry widgets are still undefined.

## Open decisions

1. Canonical live telemetry frame: should every theme use all four rounded corners on
   free pieces (canonical screenshot) and which radius matches stacked live?
2. Should Blackbox theme frames (asymmetric corners, menu borders, decorative glows)
   affect telemetry widgets at all, or should telemetry widgets only inherit colors,
   typography and accents from the theme?
3. Backing: one single layer per part, drawn once with the same radius as the piece
   frame; should stacked and free use the same source (canvas or CSS) and the same
   radius/inset?
4. Borderless: should it remove only the theme frame while keeping Backing, or remove
   both frame and backing? Should border width be zeroed (no 2px layout shift) and
   should See-through still apply?
5. Theme consistency: should free pieces use the same theme colors/alpha/shadow as the
   stacked live panel, including `var(--bxl-alpha)` for See-through?
6. Testing: every combination theme x stacked/free x Backing min/max x See-through
   min/max x borderless on/off must be checked visually; see
   `context/flows/visuals.md` section 3.

## Decisions (2026-12-28)

Accepted direction from the developer:

1. Keep the existing separate theme rule sets for stacked and free layouts working.
   Do not collapse them into a single selector or remove the per-layout definitions.
2. Use the theme frames from master's stacked live theme definitions as the canonical
   frame set, and apply those same frame properties to both stacked and free pieces:
   - ug/default: no border, radius 10px, background `rgba(4, 16, 15, var(--bxl-alpha))`;
     no theme shadow.
   - map: `2px solid #d5e4f7` border, radius 24px, background
     `rgba(10, 11, 10, var(--bxl-alpha))`, stacked ring/shadow.
   - min: no border, radius 4px, background
     `rgba(10, 12, 16, calc(var(--bxl-alpha) * 0.45))`, backdrop blur.
   - retro: `1px solid #ff3fd1` border, radius 6px, background
     `rgba(22, 9, 40, var(--bxl-alpha))`, neon glow/inset shadow.
   - digi: `1px solid rgba(0, 229, 255, 0.28)` border, radius 0, background
     `rgba(0, 0, 0, var(--bxl-alpha))`, cyan corner brackets and glow.
   - claude: `1px solid #45423d` border, radius 14px, background
     `rgba(31, 30, 29, var(--bxl-alpha))`, soft drop/inset shadow.
3. Theme background alpha must be dynamic (`var(--bxl-alpha)`), not hardcoded per
   free-theme override.
4. Backing (`plate`) must work in both layouts and in the embedded widget target, using
   the active theme frame radius rather than a hardcoded radius. In free layout the
   backing darkening belongs to the piece's single CSS frame; in stacked/widget the
   canvas backing uses the theme frame radius. `--bxl-plate` is set from `state.plate`
   for the free layer.
5. Borderless removes frames completely: no border, no background, no theme
   background-image, no shadow, no backdrop-filter and no backing plate, in both
   stacked and free layouts.
6. No separate borderless theme variants: borderless is an override on the active
   theme.

## Conclusion (2026-12-28)

Implemented and accepted after visual review:

- `src/common/ui/panel.css`: free pieces now use the stacked live theme frame values
  (border, radius, background and shadow/glow) through their own theme rules; ug defaults
  to no border and 10px radius; all theme backgrounds use dynamic `var(--bxl-alpha)`.
- Free backing is drawn once in the piece CSS frame via `--bxl-plate`; stacked and widget
  canvas backing uses `frameRadius(ctx.theme())` from `src/live/looks.ts` and is skipped
  in free layout and when borderless.
- Borderless forces border 0, no background/background-image, no shadow, no backdrop and
  no canvas backing for stacked and free layouts.
- Guarded by `src/meta/tests/live-overlay.test.ts`; visual matrix rerun passed 52 states
  with 0 issues; see REG-0087.

## Follow-up problems (2026-12-28)

Reported after the frame/borderless pass was accepted:

1. Free (non-stacked) layout does not show a cursor over the pieces. Hovering a piece
   should show the move cursor, dragging it should show the grabbing cursor, and hovering
   the resize grip should show the diagonal resize cursor; currently no cursor is
   displayed over the non-stacked layout.

Developer clarification (2026-12-28):

> там отображается подсветка, что ты на виджет навелся, но не отображается курсор.
> причем эта подсветка есть только на индивидуальных виджетах, что странно.

Additional details:

- Hit-testing works in free layout: the hover outline/highlight appears when a piece is
  hovered, but the cursor still does not change to the move/grab/grabbing/resize cursor.
- The hover highlight currently exists only on the individual (free layout) pieces and
  not on the stacked overlay; this asymmetry is also reported as unexpected.

## Borderless, backing, See-through and resize grip problems (2026-12-28)

Developer report:

> на borderless написано - no frame, title on hover. получается не должно быть рамки,
> но должен появляться title когда ховеришься. не очень понимаю, о каком тайтле речь,
> но должен появляться. это на ишью обозначим.
> на практике:
> borderless полностью выключает backing на стакеде, и фон становится прозрачным. на
> индивидуальных тоже становится прозрачным.
> тем временем без бордерлесса:
> с нулевым бекингом: стакед показывает пустоту, фона нет. индивидуалки показывают
> полупрозрачный фон.
> в обоих случаях увеличение бекинга реально затемняет фон.
> про какие тайтлы речь - не понятно. эффекта от ховера мышкой тоже нет у бордерлесса.
> в обоих режимах.
> see through похоже еще один backing на индивидуалках, а на стакеде ничего вообще не
> делает. я думал он на обоих контролирует прозрачность непосредственно виджета
> самого, а не его фона.
> и у меня стакеде диагональка ресайза опять справа сверху. причем во всех лейаутах.
> я заебался уже.

Observed problems:

1. Borderless label says "Borderless (no frame, title on hover)", but it is unclear what
   "title" means. Hovering in borderless produces no title/label and no hover effect in
   either stacked or free layout.
2. Borderless on stacked completely disables backing and makes the background
   transparent; on individual/free pieces the background also becomes transparent.
3. With borderless off and backing at zero: stacked shows no background (empty), while
   individual/free pieces still show a semi-transparent background. Raising backing
   darkens the background in both layouts.
4. See-through behaves like an additional backing layer on individual/free pieces, while
   on stacked it does nothing at all. Expected: See-through controls the transparency of
   the widget itself on both layouts, not just its background.
5. Stacked resize diagonal grip is at the top-right again, in every layout. This is a
   recurrence of REG-0085.
6. In the wide layout, per-widget sizes are ignored: the tires and dial leave a large
   gap, while another widget grows huge instead of keeping its configured size.

## Root cause note (2026-12-28)

The grip top-right recurrence and missing free cursor came from nfsu2.xyz main.css
applying `.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%;
 cursor: none; }` to the live canvases, because the page mounts the overlay inside
`.stage > #ext-overlay`. The stacked live box collapsed to height 0 and the free
piece canvases lost their cursor. `src/common/ui/panel.css` now resets the live
canvases to `position: static; inset: auto; height: auto` and restores
`cursor: inherit` on free piece canvases; guarded in
`src/meta/tests/live-overlay.test.ts`.

## Final verification: diagonal resize grip (2026-12-28)

Confirmed fixed on the real nfsu2.xyz page with both userscripts injected by
Tampermonkey: the stacked live overlay keeps its full height and the diagonal resize grip
sits at the bottom-right. The remaining follow-up items above stay open.

## Updated behavior report (2026-12-28)

After the latest changes:

1. Borderless now removes the background and frame in every mode. No darkening is
   applied, and neither See-through nor Backing has any effect while borderless is on.
2. With borderless off, See-through and Backing now work consistently in both stacked
   and free modes.
3. See-through and Backing still duplicate each other: both only darken the same
   background, so the darkening is effectively split across two sliders. This is the
   remaining design issue for this group.

### Clarification on the stacked duplication (2026-12-28)

On stacked layout the split is:

- See-through changes the visibility of the shared overall background.
- Backing changes the individual backgrounds of all components.

They control different background layers, which is still surprising and inconsistent with
how the two sliders are presented.

## Conclusion on the remaining follow-ups (2026-12-28)

Decided by SCANDALOUZ, built and checked in the browser on the built userscript (stacked and free, borderless
on and off, Backing 0 / 0.6 / 1, See-through 1 / 0.4):

1. **See-through and Backing do different things now.** See-through fades the whole widget, its numbers and
   its frame too, in both layouts. Backing is the one background layer, from none to solid; the second layer
   (the canvas plate behind each part) is gone, so stacked and free are the same. Settings version 4: older
   settings get the darkness that the two sliders made together, and See-through starts solid. Only the
   embedded widget pages, which have no frame element, still paint their background on the canvas; there the
   site's own Opacity is the see-through.
2. **Borderless**: no frame and no background; Backing is greyed out as there is nothing for it to darken,
   See-through still works. Pointing at the overlay, or at a free piece, shows a thin outline, the widget's
   name (the "title" of the old label) and the resize corner, which are hidden otherwise.
3. **Hover**: the stacked window has the same outline as the free pieces, and its picture shows the move
   cursor (the site's `.stage canvas { cursor: none }` reached it too).
4. **Wide layout**: `src/live/stack-layout.ts`. Every part keeps its size from the free layout and a big one
   gets a wider column; the parts are split so that both columns end as level as they can. "Same size" is
   offered there as well.

Guards: `src/meta/tests/live-overlay.test.ts` (settings upgrade, columns, sizes, frame rules).

## Review verification and follow-up fixes (2026-12-29)

Checked the built live userscript in Firefox (Python Playwright) for this issue after the PR commit:
Backing 0/1, See-through 1/0.15, menu open, borderless hover in stacked and free layouts, full and
single-widget states, and the wide two-column layout. Backing, See-through, borderless hover and the
column width by the largest scale in a column behave as described above. Three follow-ups came out of
the review:

1. **Free-layout pieces of `tyres`, `g-force` and `race` were too wide.** They used the full 280 px
   piece width while their content sits in corners, leaving empty side space. They now have a per-part
   `minimal` state in live settings (`minimal: Record<string, boolean>`) with an optional narrow width
   (`WidgetDefinition.minimalWidth`: tyres 176, g-force 220, race 176); the free layout renders and
   trims them at that width, and the corner labels sit closer without overlapping. The state is kept
   reusable so wide layout can turn it on later; wide does not use it now. The "How each part looks"
   list offers a `Narrow` checkbox for parts that have a minimal width.
2. **Graph one-row option.** The graph gained the `side` look ("Speed and pedals side by side"):
   speed/rpm get the left half and throttle/brake the right half, each half as wide as half the graph,
   with the same 8-second window (the graph compresses, it is not clipped). It is available in stacked,
   wide and free layouts through the usual look selector.
3. **Single part with two columns enabled stretched to the doubled width.** `OverlayPainter.draw()`
   collapsed `columns` to 1 when only one part was shown, while the window width still used the doubled
   `state.w`. It now computes the width share from `state.columns`, so one part in two-column mode keeps
   its normal column size (half of the two-column width).

Wide layout keeps the column width based on the largest `scale` in that column; the gap around normal
parts sharing a column with an enlarged part was accepted as normal for wide, and no `minimal` width is
applied there yet. Guards: `src/meta/tests/live-overlay.test.ts` (minimal width state/rendering, single
part in two columns, custom part width, graph side look).
