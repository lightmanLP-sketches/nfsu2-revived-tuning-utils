# HIST-0057 — Small points after 5.9.0: handling limits, row data, what waits for others

- **Date:** 2026-12-29
- **Area:** analyzer / balance, tables; widgets; updates

## Oversteer and understeer limits checked on real driving

Open since HIST-0007: whether the defaults (body 6° past the direction of travel, front tires 4° more than the rear) fit. Three recordings, two cars,
39,000 cornering samples, read apart from the analyzer's code:

| recording | body slip, middle / 75 % / 95 % | oversteer at 4° / 6° / 8° | understeer at 2° / 4° / 6° |
|---|---|---|---|
| 240SX, Bellavista | 2.1 / 4.7 / 14.2° | 32 / 23 / 18 % | 45 / 43 / 33 % |
| Mustang, long | 0.1 / 0.9 / 2.6° | 6 / 3 / 3 % | 22 / 20 / 17 % |
| Mustang, short | 3.1 / 4.9 / 9.9° | 37 / 17 / 10 % | 52 / 47 / 31 % |

6° lies above what three quarters of all cornering reaches, in every recording; at 4° ordinary cornering is counted too. For understeer 2° and 4° give nearly
the same, so 4° is not on an edge. **Both stay.** Countersteering alone decides under 1 % of the samples. The understeer share is high as the keyboard turns
the front wheels all the way; it compares laps and tunes, it is no mark.

## Tables

A row says what it is about in `data` (`{ corner: 3 }`), written as `data-` attributes in one place, escaped there. The report and the Overview read the value instead
of searching the HTML for it. `RouteGroup.cache` and `.finish` say who writes them and when.

Left from the list in HIST-0002: one channel table, the owner of the tab registry, `PAGE`, more in `Scope`, reindenting. They change nothing for anyone, touch
most of the analyzer, and are better done when nothing else is under way.

## Waiting for others

- **Update check:** it reads `src/blackbox/package.json` on `master`. That file is not there before `experimental/main` is merged, so the check finds nothing until
  then. Nothing to change here.
- **ISSUE-0005:** `widgets.txt` still gives a widget no anchor (`layout`: width, height, dpr, rect, fullscreen, hud, menuSafeRect, remote).
- **ISSUE-0013:** needs two recordings of a start with hydraulics, one where the game counted the bonus and one where it did not.
- **Free roam in Olympic City, Rockport and Palmont** (HIST-0050) and **an edited save in the game**: tried with made-up drives and in the analyzer only.
