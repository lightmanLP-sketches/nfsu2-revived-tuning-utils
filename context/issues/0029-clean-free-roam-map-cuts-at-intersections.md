# ISSUE-0029 — Clean up free-roam map cuts at intersections (close them on the boundary)

- **Source:** developer
- **Kind:** issue
- **Status:** fixed
- **Area:** analyzer / replay / free roam / city streets / street-piece cuts

## Complaint

> add issue to do something with free roam map cuts. they arent really clean and not closed on
> the cross point (не режет на перекрестке). Оно вместо этого берет еще кусок дороги после
> перекрестка во все стороны. надо прям там аккуратно по границе закрыть. на круглых
> перекрестках - сделать круг. на плоских - перекрыть плоско. на фонатне оставить круг
> фонтана. на заезде на шоссе - взять только дорогу заезда, и в его направлении
> (не показывать съезды такими длинными, если они обратно на дорогу и не ведут, а это обычно
> значит, что они просто параллельная линия).ю

## Context

The free-roam city-street cut is drawn from the game's road network in
`src/analyzer/replay/street-piece.ts` (`cutStreets`, with `REACH_M` 38 m,
`AFTER_CROSSING_M` 14 m, `FURTHEST_M` 110 m, `ONE_CUT_M` 25 m and the crossing/median
heuristics — see ISSUE-0019 and ISSUE-0026).

Current problems reported:

- The cut is not clean and is not closed at the crossing point; instead it takes another
  piece of road beyond the intersection in every direction.
- Need to close the cut right at the boundary, neatly:
  - roundabouts: draw a circle;
  - flat crossings: cover flat (one flat end face at the crossing);
  - a fountain (traffic circle with a fountain in the middle): keep the circle of the fountain;
  - highway on-ramp: take only the ramp road, and only in its direction;
  - do not show exits so long when they lead back onto the road and go nowhere — that
    usually just means they are a parallel line (parallel lane/carriageway) that should not
    be drawn as a long off-road strip.

## Reproduction / note

Visible on the free-roam city streets around representative drives in replay (all four
cities; fixtures and guard in `src/meta/tests/analyzer-street-piece.test.ts`). No new
regression guard or fix is in place yet.

## Clarification (developer)

> параллельные то пусть рендерятся.

Parallel lanes/carriageways should still be rendered; the complaint is about exits taken
too long back toward the road as if they led somewhere, not about hiding the parallel road
itself.

## Alternative and fix (developer)

> ну и давай добавим альтернативу - эти обрубки от дорог, которые получились, должны плавно
> затухать. ну и не должны так сильно выделяться на фоне трассы, по которой игрок проехал.
> это же по сути одна и та же трасса, им вообще точно разный цвет нужен?

- **Alternative** (to closing the cut with a hard boundary): the cut-off road stubs that
  result should fade out smoothly.
- **Fix / correction** (to the rendering): not about the cutoffs — the original maps stand
  out against the road the player drove in general. They are essentially the same road, so
  question whether the original maps need a different colour at all.

## Conclusion (2026-12-29)

The alternative was taken, and with it the colour question answered: the streets are the same road, so they have its colour, and they fade out instead of being cut
(HIST-0059).

- **No end faces any more.** A street is the road's own colour at the crossing and gone 30 m from the edge of the road driven, so nothing of the next piece of road shows.
- **Roundabouts and the fountain** are drawn as a whole ring with the middle open, however little of it was driven. There are two in the four cities.
- **Slip roads** also get paler by their own length and are gone after 75 m, so one that only runs along beside the road no longer looks as if it led somewhere.
- **The other carriageway** is still drawn, as asked, now in the road's own colour.
