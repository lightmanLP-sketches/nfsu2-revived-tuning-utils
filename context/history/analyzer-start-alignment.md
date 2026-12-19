# Start alignment: the same play recorded twice is not the same clock

Status: fixed. Guards: `test/start-alignment.test.ts`, `test/clamp-window.test.ts`,
`test/theme-swap.test.ts` (`npm test`).
Code: `syncStarts`, `clamp` and `shared` in `src/analyzer/routes.ts`, called from
`rebuild()` in `src/analyzer/app/library.ts`. Setting: **Start** (Common / Full),
next to Auto-crop.

---

## In short: what the code does now

Three ranges, three names, one owner each. Nothing else reads a distance.

| range | value | decided by | read by |
|---|---|---|---|
| **measured** — `shared(segs)` | `[max first sample, min last sample]`: the road every selected recording drove — **common start, common end** | nothing, always Common | `segment()` / `detail()` → sections, corner rows, head to head, average lap, the report. Speed, gap, throttle, brake traces are sampled through the same `at()` reads, so a trace ends where its recording ends instead of being clamped |
| **drawn** — `clamp(segs, startMode, finish)` | `[the start the setting asks for, the finish line]` | **Start** (inner = shared start, outer = earliest first sample) + the finish | chart/map left edge (`charts.ts` span = `[WIN.a, LEN]`), the watch-clip clamp, the corner cache key |
| **bounded** — `s.win` | `[earliest first sample, furthest last sample]`: the whole recorded road | nothing, always the union | `at()`: it answers `null` outside it, and outside a recording's own samples, so no read can invent a value |

So, to answer the two questions directly:

- **Yes, the measurements are still Common-ended.** Segments, sections, corners, head
  to head, the average lap and every speed trace are measured over the road *all*
  selected recordings drove. The far end of the *drawn* track is the finish line.
- **Yes, the inner/outer Start concept is still there**, and only that: `syncStarts`
  (Common cuts the head and aligns the clocks at `X0`; Full keeps everything and the
  recording that opens later waits for its own data) plus the start of the drawn
  range. The End switch is gone; the playback span is the last recorded moment.

There is no End setting to remove anything else from: `replay.ts` `duration()` takes
the max of the data ends, `stateAt()` marks a car as `waiting` / `ended`, and no
setting can shorten the race.

---

## What was wrong

Two files of the same run — `dataset/tests/telemetry.csv`, written by the game
page, and `dataset/tests/blackbox.csv`, written by the Blackbox recorder — load
into one route. In the replay both cars were placed on the same point of the
track and started to move, but one of them ran ahead of the other. The gap kept
growing until both were up to speed and never closed again, and every distance
delta chart showed the same constant bias.

That is not two different drives. It is one drive, recorded by two loggers whose
windows open at different moments.

## The measurement

Both files carry the game's own clock (`time_s`), so the two windows can be
compared sample by sample:

| | first frame | first `time_s` | route distance at the first sample |
|---|---|---|---|
| `telemetry.csv` (segment starts at its `i0`, frame 61359) | 61359 | 1489.4838 | 0.00 m |
| `blackbox.csv` (the file starts at frame 61380) | 61380 | 1489.8685 | 0.95 m |

`telemetry.csv` row 104 and `blackbox.csv` row 0 are the *same frame*: frame
61380, `time_s` 1489.8685, 2.94 m/s. The two windows share one clock; the page
file simply holds 21 frames (0.385 s) more of the run at the front and 0.56 s
more at the tail.

Now compare the two clocks at the same *point of the track* — interpolate each
segment's own time at the same route distance:

```
pos(m)    tA(telemetry)  tB(blackbox)  tB - tA
    10         2.658         2.273      -0.385
   250        12.243        11.858      -0.385
   650        19.775        19.390      -0.385
  1250        28.656        28.271      -0.385
```

The offset is constant, so it is not a pace difference: it is a clock-origin
difference. At every point of the track the blackbox car is 0.385 s ahead,
because its zero is 0.385 s later in the run.

## Why the app showed it as a growing gap

`makeSeg` re-bases every segment's clock on its own first sample
(`t: time_s - t0`). For laps of one circuit that is correct — each lap starts at
the start/finish line, so the line *is* a common origin. For two recordings of
the same run whose windows open at different moments it is not: the segment that
started earlier gets a clock zero that is 0.385 s earlier than the others, so at
replay time `t` it is 0.385 s *behind* where the same run actually is. Both cars
are drawn at their own start sample at `t = 0`, and from then on the later
window is ahead by 0.385 s of driving — 1 m at crawling speed, 26 m at 20 s. The
offset was never taken out, so the faster-looking car was simply the one whose
logger started later.

Nothing in the replay code was ever aware of this: `drawRace` maps replay time to
each segment's own clock 1:1, and every chart does the same through
`at(s, s.t, x)`.

## The fix

One segment clock origin, shared, chosen by position instead of by sample index:

1. `align()` has already put every segment on the reference lap's distance
   scale (`s.x`).
2. `syncStarts()` picks a common route distance `X0` — the furthest first sample
   among the segments, capped at 25 m (the `sameRoute` tolerance) so one file
   that opens mid-route cannot drag the rest.
3. Each segment's time at `X0` is read off by interpolation and its clock zero is
   moved there. The shift is `s.shift`; `s.t = s.tRaw + s.shift`,
   `s.end = s.time + s.shift`. The segment that reaches `X0` last is not touched.

After that every consumer — replay, video, PDF snapshots, distance deltas,
section/corner times, the exported replay page — reads one clock, because they
all read `s.t`. In the test fixture both cars are then within 1.5 m of each other
at every replay time (they used to be 26 m apart), and the residual clock
difference at any point of the track is below 0.02 s instead of 0.385 s.

Lap times (`s.time`) are deliberately untouched: they are window lengths, and a
window that opens earlier really does contain more of the run. That is a
separate axis from where the clock zero sits.

## The filtering layer: clamp first, calculate second

The clock fix makes the two files agree at the same point of the track. It does
*not* make the two files cover the same stretch of road, and that was the second
half of the defect. The pipeline is now explicit, and every screen reads the
output of the last step instead of the raw recordings:

1. **Map.** Every run is put on one distance scale: `align()` builds it from the
   group's longest recording. Never from the reference lap — see below.
2. **Group.** Runs whose GPS paths line up (`sameRoute`) are one group.
3. **Clamp.** `clamp(segs)` computes the window the whole group covers,
   `a = furthest first sample`, `b = nearest last sample`, and stores it on every
   segment as `s.win`.
4. **Calculate.** `at()` refuses any distance outside `s.win`, so charts, gaps,
   corners, sections, head to head and the report are measured only where both
   recordings have real samples.

`dataset/tests` shows why step 3 is needed. The window of the pair is
`0.95 … 1292.08 m`: everything before 0.95 m exists only in the page file.

| read | before | after |
|---|---|---|
| both cars at 1292.08 m | `at()` clamped the shorter file to its last sample | same sample for both, 30.40 s |
| last corner, 1137 → 1292 m | measured 0.55 s apart | 0.00 s apart |
| head to head total | 0.16 s or 0.55 s, depending on the reference | 0.000 s |

Three separate inventions did that, all of them reading a distance as "some
clock this file happens to hold":

- `segment()` replaced the time at the last metre with the segment's *recording
  end* (`t1 = s.end`), so a file that stopped earlier reported a shorter time at
  the same spot;
- it also replaced a start at the route's first metre with the segment's first
  clock, which hid the head instead of measuring it;
- `at()` searched past the end of the data and returned the last sample, so a
  corner running past the shorter file was compared at two different road
  positions.

All three are gone: there is one reader, it interpolates, and outside the window
it answers `null`. The card's two halves can no longer disagree either —
`corners + stretches` is now the total by construction, because both are summed
over the same window (the printed `-0.00` is normalised to `0.00`).

Checked in the real analyzer, both fixtures, every reference lap, all four
start combinations: `telemetry is 0.00 s faster, corners 0.00 s, the stretches
between them 0.00 s`, and the same window and route length every time.

### Full start

Full start is the wider track: nothing cut, the later recording waits 0.385 s, so
the clock starts 0.385 s earlier in the run and is 0.385 s longer (31.30 s against
30.92 s for Common). Both play to the same last moment — every ghost pair sampled
on the same clock in both modes reads the same speed — and Full does not widen the
calculation window: a comparison over samples a recording does not have is not a
measurement.

The ghosts looking identical is correct: this pair *is* the same play, so no
setting can change where the cars are. What Full adds is 0.95 m of road at the
front and 0.55 s of tail, and on a 1.29 km map 0.95 m is half a pixel. The mode
is visible in the track the map and charts draw, and — in the part of the span
where one recording has no samples at all — in the cards:

| clock | Common | Full |
|---|---|---|
| 0.0 s | both driving | blackbox card: *first sample at 0.38 s, waiting* |
| 30.6 s | both driving | both driving |
| 30.9 s | telemetry card: *recording ended at 30.37 s* | telemetry card: *recording ended at 30.75 s* |

That last row used to read `14 km/h · gear 6` and `+0.03 s` for the car that had
stopped delivering samples: the drawing holds its last sample (that is what
Full means), and the card was printing that frozen sample as a live speed and a
live gap. A car outside its own recording now says so, and no gap is computed
from a frozen sample (`stateAt`/`gapText` in `replay.ts`, pinned by
`test/start-alignment.test.ts`). The same reading applied to the numbers the user
sees: `+0.03 s` with both dots on one pixel was 3 cm of road at 15 km/h.

On real data (`dataset/junction`, five 7.8 km runs of one route) the spread of
starts is 0.0–2.6 m, so the window is effectively the whole route, and the
comparison still shows real differences: fastest against slowest, 14.32 s over
the window = 6.94 s in the corners and 7.38 s on the straights.

## The settings: a stretch of track, not a length of time

Who holds the road one recording has and another does not is asked once: **Start**
in the top bar, next to Auto-crop. It defaults to **Common**. Whichever way it is
set the clocks are aligned, so nothing drifts.

| | **Common** (inner) | **Full** (outer) |
|---|---|---|
| **Start** | the head of every window is cut and the clocks are aligned at `X0`: every car starts together where all recordings are present | nothing is cut; each starts where it is, the file that opens later holds its first sample until its own data begins |

The far end is the finish line, always: the fixed end the race is measured to.

**There used to be an End setting too, and it was useless.** It only picked where
the *drawing* stopped — at the finish line or at the furthest recorded point — and
nothing reads that edge: the charts take their right edge from the route length,
which is the finish. Every number it could have touched was already measured over
the road both recordings drove. So it was removed rather than left as a switch
that does nothing (the regressions it caused on the way are in the table below).

**The start setting chooses which stretch of track is drawn. It never chooses how
long the race lasts.** `duration()` in `replay.ts` is the single place that
decides the span, and it reads the recordings, not the settings:

- the race runs to the **last recorded moment** of every selected recording;
- it never stops when one recording ends — the recording that ended holds its
  last sample and the card says *recording ended at 30.75 s* instead of pretending
  to have a current speed and gap (`stateAt` / `gapText`);
- it never stops at a **declared lap time** either: `s.time` / `s.end` are where
  the car crossed the line, which can be earlier than the last frame, and a clock
  that stops before the last frame it must draw freezes the picture mid-motion.

Measurements are not affected by either setting: `shared()` is the road both
recordings drove, and that is what corners, sections, head to head, the average
lap and the report read. Full draws more track; it does not measure more.

Flipping either one is lossless: `s.tRaw` keeps the recorded clock, so a switch
never cuts or shifts twice.

Checked in the real analyzer with the two fixture files, replay clock at 20 s,
both reference laps, both starts:

| start | scrubber max | gap | speeds |
|---|---|---|---|
| Common | 30.92 s | ±0.00 s | 226 / 226 km/h |
| Full | 31.30 s | ±0.00 s | 224 / 224 km/h |

(Common start cuts 0.385 s of head; Full start keeps it, so on the Full clock
20 s lands 0.385 s earlier in the run — 224 vs 226 km/h. The clock is 0.385 s
longer for exactly that reason. Inside every combination the two cars agree, which
is the point.)

![the defect](assets/replay-start-defect.png)
![common start](assets/replay-start-common.png)
![full start, aligned](assets/replay-start-outer.png)

### The regressions this file pins

Each one was introduced while wiring the two settings, and each one has a test:

| regression | what it looked like | guard |
|---|---|---|
| the span followed the End setting | Common stopped the whole race dead at 30.37 s, when the *first* recording ended, while the other car was still rolling — the race was "finished" without everyone finishing. The End switch is gone now; the span is never a setting | `the race runs to the last recording end, never to the first` |
| the span used the declared lap end | `s.end` / `s.time` (the finish crossing) can be 0.03 s *before* the last sample, so the last frame was never drawn and the cars froze still moving | same test (`dataEnd`, not `endOf`) |
| the drawing window leaked into the numbers | Full changed the head-to-head totals and the section times | `the start setting moves the drawn track, never the measurements` |
| a frozen sample read as live | `14 km/h · gear 6 · +0.03 s` on a card whose recording had already ended, with both dots on one pixel (3 cm of road at 15 km/h) | `a car outside its own recording is reported, not measured` |
| the reference lap owned the scale | swapping the two files moved every sample and changed `LEN`, so the same play read 0.16 s or 0.55 s | `the distance scale belongs to the group, not to the reference lap` |
| a max accumulator initialised at `Infinity` | `clamp()` silently fell back to "everything", so Common and Full drew the same range | `the shared window is the stretch of road every recording of the group covers` |

## The trap behind the first fix: the reference lap

The common point `X0` is a *route distance*, so it is only as good as `s.x`. When
`align()` cannot find a point for a sample on the reference lap — the earlier
window's head, which lies before the reference's first sample — it used to clamp
it to `A.d[0]`. With the later window picked as the reference, that made the
whole head sit at distance `0`, `X0` came out `0`, and every segment "reached" it
at its own first sample: nothing to align, and the drift returned. Which file the
Reference picker happened to select decided whether the defect was visible.

`align()` now gives that head a *negative* route distance along the segment's own
path (`s.x = -(s.d[head] - s.d[i])`, monotonic, joining the anchor scale at 0).
Both reference choices then produce the same cuts, which
`which lap is the reference does not change the alignment` pins.

The same trap reached the measurements: the scale *and* the route length used to
belong to the reference lap, so swapping the two files moved every sample of the
other one, changed `LEN`, and changed the numbers on screen (0.16 s against
0.55 s for the same play). Both belong to the group now; the Reference box only
picks which lap is highlighted and compared against.

## Along the way: the share card and the PDF never ran at all

Verifying the export tab in Chrome turned up an unrelated wiring bug:
`createThemeSwap()` returned `{ withTheme }`, while the call sites used the
return value as the function (`const withTheme = createThemeSwap(…)`). Every
share card and every PDF export threw `t is not a function` before drawing
anything. The swap now returns the function itself, which is what all callers
already assumed; `test/theme-swap.test.ts` pins the shape.

## The guard

`npm test` runs `test/*.test.ts` (bundled with esbuild, executed by
`node --test`; see `scripts/test.mjs`). `test/start-alignment.test.ts` asserts,
on the two real files and on hand-computed segments:

- unaligned, the pair is more than 0.3 s apart at the same track position and the
  ghosts are more than 15 m apart at 20 s — the defect is reproducible;
- Common start: the clocks agree to 0.02 s at every position and the ghosts stay
  within 1.5 m of each other at every replay time, the earlier window is the one
  cut (0.385 s ± 0.05) and `s.end` / `s.t[0]` follow;
- Full start: nothing is cut and the later window waits 0.385 s;
- the race span is the last recorded moment in every combination, and never the
  first recording's end;
- every start × reference combination still aligns, and the head really sits at a
  negative route distance;
- applying a setting twice, or switching between them, never cuts or shifts
  twice.

If someone re-introduces a per-segment clock zero, the second test fails with the
measured drift instead of the analyzer quietly drawing two cars apart.

`test/clamp-window.test.ts` guards the filtering layer on the same two files plus
hand-built segments:

- the window is exactly `[furthest first sample, nearest last sample]` and every
  segment covers it;
- nothing reads outside it (`at()` answers `null` past either edge, a range that
  leaves it is not measured), and the dropped head is not readable;
- head to head totals to 0.000 s for the same play in all six
  reference × start combinations, with `corners + stretches = total`;
- a corner that runs past the window is clipped, not clamped (the 0.55 s
  regression);
- the start setting moves the drawn track but not the measured window, and the
  drawn end never moves;
- a recording that stops earlier cannot report a shorter time over the same road;
- sections are cut to the window, not to the route.
