# Analyzer code review — quality after the refactor

Date: 2026-12-14
Scope: `src/analyzer/**` (read-only; `src/lib/compat-in.ts` excluded as instructed)
Method: read `docs/analyzer-refactor.md`, then every module in the map, cross-checked with
grep for duplicated literals/expressions. No build, no test run, no edits besides this file.

Deliverable: findings ordered by value, severity high/medium/low, with the smallest concrete
fix each. Correctness suspicions are in their own section at the end. A "clean" list follows.

Legend: `H` = worth a commit this week, `M` = worth folding into the next cleanup pass,
`L` = nit.

---

## 1. Findings, highest value first

### 1.1 `H` — The export-theme swap is hand-rolled in three places, only one has `finally`

- `src/analyzer/report/emit.ts:12-19` (`savePdf`): `look(…)` … `await d.pdf.blob(…)` … `setTheme(keepTH)`.
  No `finally`. Any throw (a font, an image, a `toBlob` rejection) leaves the whole screen in the
  PDF theme with no way back except a re-render.
- `src/analyzer/save/video.ts:58-68` (`frame`): `const k = theme(); setTheme(shot); … setTheme(k)` per
  frame. Same shape, same hazard, and it also means one bad frame poisons the palette for the
  rest of the recording.
- `src/analyzer/ui/busy.ts:69-76` (`split`): `viewState.target = …` twice then `= null` at the end.
  If `side()` or `main()` throws, every later `add()` appends to the wrong column forever.
- `src/analyzer/report/theme.ts:6-14` already provides exactly this pattern *with* `finally`
  (`withTheme`) and is used by everything else.

Why it matters: the swap is global mutable state (`TH` is one closure binding). A single throw
turns the analyzer visually wrong in a way the operator cannot diagnose, and the refactor doc
even records `savePdf`'s missing `finally` as "kept" — i.e. it was noticed and not fixed.

Fix: wrap each body in `try { … } finally { setTheme(keepTH) }` (3 lines each). For `split`, set
`target = null` in a `finally`. `withTheme` cannot be reused for `savePdf`/`frame` because it is
synchronous and the bodies await; either give it an async variant or keep the local `finally`.

### 1.2 `H` — CSV file-name sanitising is copy-pasted, and the two copies already differ

`src/analyzer/save/csv.ts:18-31` (`saveCompatCsv`) and `src/analyzer/save/csv.ts:74-87` (`saveCsv`)
are the same 14 lines: default name, `askFileName`, `null` check, the four chained `replace`es,
empty-name message, `+ '.csv'`. The only real difference is the `msg('Load a recording first.')`
guard in one of them.

Why it matters: this block is the only thing standing between a prompt answer and the filename
that reaches `a.download`. Editing one copy is a silent divergence; the second copy also carries
a `// User cancelled.` comment the first does not, which is exactly the kind of drift that shows
two edits happened.

Fix: `const askName = (kind) => { …; return safeName; }` returning `null` on cancel; both callers
become two lines.

### 1.3 `H` — Four copies of the channel chart list, five copies of the spd-wrapping

The `['Throttle', s => s.c.throttle, 100]` style table exists at:

- `src/analyzer/screens/chartmap.ts:62-73` (10 rows)
- `src/analyzer/screens/tune.ts:146-153` (7 rows)
- `src/analyzer/report/docs.ts:96-107` (9 rows)
- `src/analyzer/screens/versus.ts:137-146` (throttle/brake inline)

and `series(x, s => s.kmh).map(q => ({ ...q, f: (x) => spd(q.f(x)) }))` exists verbatim at
`docs.ts:58`, `docs.ts:70` (as the local `spdSeries`), `chartmap.ts:52`, `tune.ts:136`,
`versus.ts:133`.

Why it matters: adding a channel (or a channel that needs converting, e.g. `slip_deg`) is
currently a 4-file edit and the screens already disagree about which channels exist. The heights
and labels have drifted too (`Front tyre side slip` is 110/110/130).

Fix: one `CHANNELS: [label, get, height][]` in a single module (tables/data.ts or a new
`screens/channels.ts`), plus `const speedSeries = (list) => series(list, s => s.kmh).map(…)`
exported once from `screens/charts.ts`.

### 1.4 `H` — The "recording order" key is a magic string compare, written three times

The same key — `run.id + String(lap).padStart(3,'0')` — is reconstructed at:

- `src/analyzer/stats.ts:351-356` (`newest`)
- `src/analyzer/screens/charts.ts:131` (`barsChart` sort)
- `src/analyzer/ui/listeners.ts:199-201` (the "latest 3" picker)

It is a string-concatenation ordering hack that happens to work while ids are
`Date.now()-000` strings. `src/analyzer/ui/loading.ts:184` already breaks that assumption by
appending `'b'` to make duplicate ids unique, and `loading.ts:211` pads a counter into the id —
three different id shapes now flow through one comparator.

Fix: export `orderKey(s)` (and `byOrder(a, b)`) from `stats.ts` next to `newest`, use it in all
three places.

### 1.5 `H` — The route group carries two fields written by one module and read by others

`src/analyzer/routes.ts:269` writes `g.finish = f` inside `routeSegs`, and
`routes.ts:285` (`chooseRef`) reads `g.finish`. `src/analyzer/app/library.ts:114` writes
`g.cache = segs`, `library.ts:122` reads it back, and `src/analyzer/ui/frame.ts:127` and `:134`
read `g.cache` and `g.finish` again for the car dropdown and the finish box.

Why it matters: this is hidden shared state with an undocumented ordering contract — `chooseRef`
is only correct if `routeSegs` ran first for that route, and `frame.render` is only correct if
`rebuild` ran. The `RouteGroup` type is `any` (`contracts.ts:22`), so nothing catches a reader
that now runs before the writer. `g.finish` also survives a rebuild that no longer produces it
(delete the last long run, `finish` is stale and `frame.ts:134` paints an old number).

Fix: have `chooseRef` return `{ A, len, finish }` (it already computes `len` from `g.finish`) and
have `frame.render` take the finish from the last `rebuild` result instead of the group. Declare
`RouteGroup` with `finish?`, `cache?` and a comment naming the producer.

### 1.6 `H` — Three modules append to the tab registry that a fourth owns

`src/analyzer/screens/index.ts:375-387` builds `V` from the factories it just created; then
`src/analyzer/app/replay.ts:132` does `V.replay = …` and `src/analyzer/claude.ts:188` does
`V.ask = …`. `V` is also threaded into `createFrame` (`frame.ts:14`) and `createListeners`.

Why it matters: the registry is the one place that knows which tabs exist, but the replay and the
Claude tab are registered by side effect from modules that only happen to be constructed before
`render()` runs. `TABS` (`screens/nav.ts:1-16`) lists 13 tabs, `V` gets 11 + 2 later, and the
keyboard handler (`listeners.ts:501-505`) trusts `visibleTabs()` rather than `V` — so a
mismatch would be a silent dead tab, not an error.

Fix: pass the two views into `createScreens` as a `late` object (`{ replay, ask }`) and build `V`
in one place, or at minimum `Object.assign(V, …)` in the screens module. One line of intent
instead of two invisible assignments.

### 1.7 `M` — Stale comments that name the pre-refactor owner

These read as if `app.ts` still contains the code:

- `src/analyzer/screens/setups.ts:2` "picked up by the change handler in app.ts"
- `src/analyzer/screens/settings.ts:2` "which the change handler in app.ts turns into a write to S"
- `src/analyzer/screens/share.ts:2` "the work is done by the handlers in app.ts"
- `src/analyzer/screens/tune.ts:2` "The only screen that writes S.groups … and so calls keep()" —
  false: `listeners.ts:173,179,296,306`, `ui/actions.ts:279` and `ui/presets.ts:120,150` all write
  `S.groups`, and `tune.ts:46-52` is not even the only screen that seeds them.
- `src/analyzer/routes.ts:1-4` "the one function that writes a global (groupRoutes) returns the
  route list instead" — nothing in this file writes a global; `routeSegs` mutates `g.finish`,
  which the comment does not mention.
- `src/analyzer/contracts.ts:86-87` `cornerCache` "bumped whenever the reference lap changes" — it
  is set to `null` (`frame.ts:48`, `reference.ts:34`) or to `{key, list}` (`library.ts:89`); it is
  never bumped.
- `src/analyzer/app/replay.ts:53-57` three orphan comment lines ("one frame of the race…", "when a
  clip is on…", "seconds each car is behind…") whose code moved to `replay.ts`.

Why it matters: this is the exact class of comment the brief asked for — they describe the
pre-refactor shape and will send the next reader to a file that no longer has the code.

Fix: delete or re-point each (one line each). The `tune.ts` one should simply be removed, since
the invariant it claims is now wrong.

### 1.8 `M` — Dead exports and dead locals carried over from the split

- `src/analyzer/report/docs.ts:219` `const fastestFirst = [...sel];` — never read.
- `src/analyzer/screens/charts.ts:151,153` `getPending` — exported, never imported. `pending` is
  already module-private and nothing outside needs it.
- `src/analyzer/ui/presets.ts:88` `emptyGroups` — exported, destructured at `app/index.ts:686`,
  never called; meanwhile `tune.ts:46-52` hardcodes the identical two group objects. Delete the
  destructure and use `emptyGroups()` in `tune.ts` (that also removes a literal duplication).
- `src/analyzer/contracts.ts:56` `Themeish.setLook` — the only assignment target of `themeish` is
  `look()`. Either use it in `video.ts`/`emit.ts` instead of their own `setTheme` or drop it.
- `src/analyzer/storage.ts:65` `db` — returned, never destructured (`app/index.ts:129` takes
  `{store, saveRun}`). `store` itself is only used by `runs.ts`, `listeners.ts`, `start.ts`.
- `src/analyzer/report/layout.ts:15` `anchors: any = {}` — the `: any` is the only one in the file
  and hides that `anchors` is `Record<string, {page, y, title?}>`, which `pdf/doc.ts:131,145`
  consumes positionally.

Fix: delete the two dead names, wire `emptyGroups`, type `anchors`.

### 1.9 `M` — Palette hexes are re-typed outside `PAL`

`app/index.ts:55-56` defines the palette; then:

- `screens/car.ts:70-73` `WHEELS` repeats `#6f8cf0` and `#f0a04b` (plus two more palette colours)
- `screens/versus.ts:58` `color: … ? '#f0a04b' : …`
- `tables/data.ts:474-475` `[A, '#6f8cf0'], [B, '#f0a04b']` for the two groups
- `tables/data.ts:91-93` section best/loss backgrounds `rgba(111,140,240,…)` / `rgba(229,72,77,…)`
- `screens/car.ts:111-119` prose that names those colours in words ("rear left orange, rear right
  pink")

Why it matters: the accent is user-configurable (`settings.ts:441`) and `PAL` is injected into
`createDraw` and `createLibrary`, so the two hardcoded `#6f8cf0`s are already wrong the moment
someone picks a different accent, while the palette-driven ones follow it. It is also the sort of
duplication that makes "why is group A blue here and teal there" unreportable.

Fix: `WHEELS` colours and the group A/B colours should come from `pal()` (already a dep of
`createDraw`; `tables/data.ts` would take it through the existing `d` bag).

### 1.10 `M` — `cell`/`textCols`/`htmlTable` are fine, but the same table descriptor is produced twice

The corner table (Lap | Time | Entry | Slowest | Exit | Brakes at | Full throttle at) exists as:

- `src/analyzer/screens/corners.ts:166-195` (screen)
- `src/analyzer/report/docs.ts:248-269` (PDF)
- and its CSV sibling `src/analyzer/save/csv.ts:34-72`

Why it matters: `tables/data.ts` is documented as "every table producer … the same table is seen
by all four outputs", and these three are the exception. The two copies have already drifted:
`corners.ts:190` falls back to `['–','–',…]` when `detail` is null, `docs.ts` indexes `x.d.time`
after a `.filter(x => x.d)`, so a null-detail lap is a six-dash row on screen and an absent row in
the PDF.

Fix: add `cornerTableOf(d, list, c)` to `tables/data.ts`; `cornerCsvTable` becomes a column
subset of the same descriptor.

### 1.11 `M` — Table row attributes are produced as strings and consumed by regex

- `tables/data.ts:66` builds `attr: 'data-go="' + esc(s.key) + '"'`
- `screens/overview.ts:55` parses it back with `r.attr.match(/data-go="([^"]*)"/)[1]` (unguarded
  `[1]`, and `esc()` is applied on one side only, so a key containing `&` round-trips to `&amp;`)
- `screens/overview.ts:61` then rewrites the string to `data-row` to stop the click handler
  matching it
- `report/layout.ts:88` parses `attr.match(/data-corner="(\d+)"/)` to place the PDF link

Why it matters: three modules encode meaning in one HTML attribute string; a producer change is
invisible to the consumers, and `overview.ts:55` throws on any row whose attr is not exactly that
shape. `data-gkey`/`data-gname` are read from the DOM elsewhere but never written from a
descriptor, so the convention is half-applied.

Fix: give `Row` a typed side-channel (`go?: string`, `corner?: number`) and have `htmlTable`,
`drawTable` and `layout.table` render/consume that instead of regexing `attr`.

### 1.12 `M` — `saveFile` swallows every error that is not `'declined'`, and the host probe contradicts itself

`src/analyzer/save/host.ts:10-11` and `:15-16`:

```ts
const w = window as any;
const host = typeof window !== 'undefined' ? w.NFSU2AskFileName : null;
```

The `typeof window` guard can never run: line 10 already dereferenced `window`. `:12` then calls
`window.prompt` unguarded. Meanwhile `:38-40` catches and reports everything except
`e.code === 'declined'` — a bare `catch` around `createObjectURL`, `appendChild`, `click` and
`dl.save`, i.e. exactly the failures worth telling the user about are reported with a generic
"Could not save the file", and a host that throws a non-Error (`e` = string) prints "Could not
save the file." with the reason lost.

Fix: drop the impossible guard (`const host = (globalThis as any).NFSU2AskFileName`), keep the
`declined` special case, and include `String(e)` in the fallback message.

### 1.13 `M` — `SC`/`595` and the letter/A4 mapping are literals spread over two modules

`report/layout.ts:9-11` defines `PW = 1123, PH = 794`; `pdf/doc.ts:80` derives `SC = 842/1123`; then
`doc.ts:131`, `:143`, `:154` hardcode `595` (three times) as a page height. `layout.ts:12-38`
paints at `PW × PH` and `doc.ts` scales at serialisation time.

Why it matters: the one number that ties the two coordinate systems together exists as three
independent `595`s. Any change to the page size (a landscape/portrait option is an obvious
future ask) fails silently — the PDF still renders, just cropped or letterboxed.

Fix: export `PAGE = { w: 842, h: 595, sc: 842/1123, srcW: 1123 }` from `pdf/num.ts` or `doc.ts`
and use the fields.

### 1.14 `M` — Host globals read directly in modules that otherwise take a `scope`

`scope` exists so the shadow host can own the window (`app/index.ts:44-60`, `contracts.ts:25-40`).
But: `innerHeight`/`innerWidth` (`app/replay.ts:66`, `screens/map.ts:64-65`, `screens/corners.ts:162`,
`ui/listeners.ts:152,545`, `ui/toolbar.ts:119`), `devicePixelRatio` (`draw.ts:53`),
`requestAnimationFrame`/`performance.now` (`app/replay.ts:122,129`, `screens/charts.ts:258`,
`ui/busy.ts:37`), `window.prompt`/`window.claude` (`save/host.ts:12,19`, `claude.ts:187`),
`window.CompressionStream` (`save/blob.ts:25`, `pdf/doc.ts:62`), and `window.__nfsu2AnalyzerTeardown`
(`app/index.ts:1257`) all bypass it.

The userscript half-works because its `document` proxy (`nfsu2-blackbox.user.js` `Ao`) enumerates
host-document properties, not window ones. So a widget dock that hosts the analyzer in a
normal-sized frame gets the game's viewport for the replay height and the map height.

Fix: extend `Scope` with `size()` (`{w,h,dpr}`), `raf`, `now`; keep the `window.claude` probes as
an explicit `Host` dep (they are a documented host hook). `__nfsu2AnalyzerTeardown` at minimum
deserves a comment saying it is a `window` contract read by the userscript.

### 1.15 `M` — Teardown removes the flag but not the handlers

`ui/listeners.ts:118,220,376,491` register on `document` (tracked by the userscript's proxy, not
by any other host) and `:385-489` assign `onclick` on elements. `teardown()` (`:559-571`) only
clears timers and the job stop. Of the four document handlers, only the paths that end in
`render()`/`load()` consult `isTorn()` — `change`/`input`/`keydown` still mutate `S`, `viewState`
and `sel` after teardown, and `$('file').click()` from a stale `data-act` still opens a picker.

Fix: one `AbortController` in `createListeners`, pass `{signal}` to all four
`document.addEventListener` calls (and to `addEventListener`), `ac.abort()` in `teardown`; or add
`if (torn) return;` as the first line of each of the four.

### 1.16 `M` — `library.rebuild` pushes the same `library` entry twice

`app/library.ts:111-121` loops routes, caching `segs` for the selected route and pushing
`{g, car, n, best}` per car; `:124-127` then repeats the identical per-car loop for `sel` because
it was skipped by `continue` at `:113`.

Fix: compute `const segs = g === sel ? (g.cache = routeSegs(g)) : routeSegs(g)` and let one loop
collect the cars for every route including the selected one.

### 1.17 `M` — `boardTableOf` builds the `STATS` index twice

`tables/data.ts:26` `defs = Object.fromEntries(d.STATS.map(s => [s[0], s]))`, used for
`defs[k][1]` (label) and `defs[k][3]` (direction) — while `statText` (`:12-16`) does
`d.STATS.find(s => s[0] === k)[2](v)` per cell, an O(n) `find` in the row×column loop.

Fix: `statText(d, k, v, defs)` → `defs[k][2](v)`; drop the free function or make it take `defs`.

### 1.18 `M` — Two opposite conventions for the same `dir` number

`app/library.ts:141-160` `STATS` rows end in a direction where `-1` means *lower is better*
(`time`) and `1` means *higher is better* (`top`). `ui/listeners.ts:137` picks a sort direction
where `-1` means *higher is better* (`d.sort === 'top' || 'avg' || 'thr' ? -1 : 1`).

Why it matters: `boardTableOf` multiplies `(x - y) * d.sort.dir` (`data.ts:52`) — i.e. `1` =
ascending = lower first — so the two tables agree by accident and disagree in sign. The magic
three-name list at `listeners.ts:137` is also the only place that knows `brk`/`g`/`us` are
higher-better and it does not know it.

Fix: name it — `BEST_DIR = { time: 'low', top: 'high', … }` in one place, derive both the sort and
`bestOf` from it; `STATS[k][3]` becomes `±1` interpreted by one helper.

### 1.19 `M` — `undefined` is pushed into lap lists and then dereferenced

Three "if the list is empty, use the first element of the other list, whatever it is" guards that
push an `undefined`:

- `report/docs.ts:37` `if (!list.length) list.push(segs()[0]);` → `cover(d, 'Summary', [undefined])`
  → `label(undefined)` / `drawMap(… {lap: undefined})`
- `claude.ts:73` `if (!few.length) few.push(getSEGS()[0]);` → `trace(undefined)` at `:150`
- `report/images.ts:77` `shareCard(fastest(valid()) || segs()[0])` → `shareCard(undefined)`

All three are reachable only when the Export/Ask tab is somehow rendered with no data (the shell
guards `have` in `frame.ts:85`), so callers currently protect them. They are the kind of guard that
will be removed by the next refactor and then crash.

Fix: `if (!list.length) return null;` and have each caller show "load a recording first", or bail
inside the function (`if (!R) return canvas(1,1)`).

### 1.20 `M` — `arc()` in the PDF context silently ignores its angles

`src/analyzer/pdf/canvas.ts:117-127`: `arc(x, y, r)` accepts 5 arguments and always emits four
Bézier quadrants, i.e. a full circle. Every current caller passes `0, 7`, so nothing is broken
today, but `draw.ts` and the screens call `g.arc(x, y, r, 0, 7)` against *both* a canvas and a
`PdfCtx`; the first caller that passes a real sweep (a gauge, a needle) will get a full circle in
the PDF and a pie on screen.

Fix: either reject (throw) on a non-full sweep, or implement the two-arg case and document the
limitation in the class comment.

### 1.21 `L` — `createStorage` returns a `db` nobody uses, and its error text lies about the cause

`storage.ts:16-24` reports the *first* failure with a fixed message ("This browser would not save
the recordings…") regardless of whether the reason was a timeout, a blocked upgrade or a disabled
IndexedDB; `fail(why)` puts the real reason only into the thrown `Error`, which `store()` then
swallows (`:57-60`).

Fix: append the reason to the user message once (`'… (' + why + ')'`), it is the only diagnosis
the operator gets.

### 1.22 `L` — `host.askFileName` says "for the CSV" for every caller

`save/host.ts:12` prompt text is CSV-specific; `createCsv` is the only user today, so it is
currently accurate — but `createSaveHost` is the general save path (`askFileName` is a dep of
`createCsv` only by accident of wiring). Cheap fix: take the noun from the caller.

### 1.23 `L` — `awkward` ternaries that a lookup table would remove

- `screens/map.ts:89` `k === 'diff' ? 'Faster' : k === 'slip' ? 'Grip' : k === 'pedal' ? 'Pedals' : k === 'nos' ? 'NOS' : v`
  — a 4-arm chain over the keys of `MODES`, which is already a table, then rewritten again at `:95`.
- `tables/data.ts:57-63` the same 4-arm chain for column headers (`gap`/`top`/`avg`/`time`).
- `screens/car.ts:119` `w[0] ? 'rear left orange…' : 'front left blue…'` — relies on `w[0]`
  being `0` for the front (falsy) to distinguish front from rear, and hardcodes the colours.

Fix: put the short label in the data (`MODES = { diff: ['Which lap is faster', 'Faster'], … }`,
`WHEELS = [{name, short, color}]`) and read it.

### 1.24 `L` — Ten modules still carry the extraction indent

`report/emit.ts:7-46`, `report/images.ts:9-81`, `report/docs.ts:32-301`, `report/layout.ts:12-194`,
`save/csv.ts:12-98`, `save/backup.ts:6-45`, `save/replay-page.ts:5-36`, `save/report-page.ts:6-48`,
`save/video.ts:8-112`, `save/blob.ts:6-92` all have a stray leading indent on the factory body
(`blob.ts:92` even closes with a `}` at column 2). Every entry point in these files is
therefore indented one level deeper than its surroundings — the visible trace of "body moved
verbatim, wrapper added later".

Why it matters: it hides that `emit.ts` has no top-level statements at all (nothing between the
destructure and the functions), and it makes the next real diff in these files twice as noisy.

Fix: reindent (whitespace only) — one commit, no behaviour change, so it does not pollute
anyone's `git blame`.

### 1.25 `L` — `h`/`h3` are named like elements and documented as elements

`contracts.ts:29-34` : `/** an h2 heading, with an optional standfirst under it */ h: (…) => any;`
then `/** an h2 with an optional standfirst */ h3: …`. Both return markup *strings*, and both
interpolate `title`/`sub` unescaped (`screens/shell.ts:53-54`) while their neighbours
(`opts`, `tiles`) do escape. `h3`'s doc is a copy-paste of `h`'s.

Fix: document what they return, note "caller must escape", rename `h` → `h2` (13 call sites, all
mechanical).

### 1.26 `L` — `msg` and `toast` are the same function under two names

`screens/shell.ts:32` `const msg = (t) => toast(t);` and `contracts.ts:61-66` declares both in
`Notice`. Two names for one thing means every reader has to check which is which; `toast` has a
second parameter (`undo`) that `msg` drops, so a caller that needs undo must remember to use the
other name.

Fix: keep `toast`, make `msg` the alias only inside `Notice` with a comment, or give `Notice` one
member.

---

## 2. Correctness suspects (separate from the quality findings)

Ordered by likelihood × impact. None of these is triggered by the dataset comparisons, so treat
them as "the next export/edge case", not "broken now".

- **C1 `M` — `library.rebuild` reduces over a possibly empty list.**
  `app/library.ts:100`: `sel.ALL.filter(r => r.d[r.n-1] >= 200).reduce((a,b) => …)` with no
  initial value. It is safe today only because `:99` returns when `ROUTES` is empty and `ROUTES`
  is built from the same `>= 200` filter (`routes.ts:244`) — i.e. the safety depends on two
  filters staying identical in two modules. Fix: give the reducer an initial value or hoist the
  filtered list into a variable and `if (!runs.length) return;`.

- **C2 `M` — `makeSeg` assumes both lateral-slip channels exist.**
  `routes.ts:89-91`: `avg(a, b)` returns `null` if `c[a]` is missing but immediately indexes
  `c[b][i]`; a take that carries `wheel_slip_lat_0` without `_1` throws inside `makeSeg`, which
  `loading.ts:82` reports as a raw `e.message`. Fix: `if (!c[a] || !c[b]) return null;`.

- **C3 `M` — `cornerSel` can become `NaN` and stay there.**
  `ui/actions.ts:284-289` computes `(cornerSel + n ± 1) % corners().length`; with zero corners that
  is `NaN`, and `NaN + anything % n` stays `NaN`. Today the buttons/hotkeys are only reachable when
  corners exist (`listeners.ts:508` checks `corners().length`), so it is latent; the one consumer
  (`emit.ts:8`, `screens/corners.ts:131`) happens to fall back with `|| list[0]`. Fix: guard
  `if (!n) return;` in both handlers.

- **C4 `L` — `unzipText` trusts the local header size.**
  `save/backup.ts:18-21` reads `size` from the local file header. Zips written with a data
  descriptor (bit 3 of the flags) carry `0` there and the body comes back empty; the message then
  says the file "is not a Blackbox backup" (from `fromBackup`) rather than "damaged". Our writer
  never sets bit 3, so this only bites a hand-made or re-zipped backup. Fix: reject when
  `h.getUint16(6, true) & 8`.

- **C5 `L` — duplicate-id suffix breaks the ordering key.**
  `loading.ts:184` `while (… q.id === r.id) r.id += 'b';` produces ids like `1700000000000-001b`,
  which sort after `…-002` as strings. Every "newest"/"latest 3"/bar-order comparison (finding 1.4)
  then disagrees with story order. Fix: `-002`, `-003` suffix via a numeric counter.

- **C6 `L` — `frame.render` can paint a stale finish.**
  `ui/frame.ts:134` `$('finish').value = (g.finish / 1000).toFixed(2)` reads the field written by
  `routes.ts:269` during the *last* `routeSegs` for that group. After deleting the last long run,
  `g.finish` still holds the old value until the route is rebuilt from scratch (finding 1.5).

- **C7 `L` — `PdfCtx.arc` ignores sweep angles** — see 1.20; the divergence is silent.

- **C8 `L` — `report/replay-page.ts:31` deletes rather than escapes.**
  The embedded page does `k.n.replace(/[&<>]/g,"")` on the lap label, so a name containing `&`
  renders as `Kart&Co` → `KartCo`. Not an injection (the JSON is `<`-escaped at `:25`), but a
  user-visible mangling of a name the analyzer shows intact everywhere else. Fix:
  `esc`-equivalent in the inline script (`&amp;` etc.).

- **C9 `L` — `report/report-page.ts:12` rewrites numbers by regex.**
  `text.replace(/-?\d+\.\d{5,}(e-?\d+)?/g, …toFixed(4))` is applied to the whole CSV text to save
  bytes. Fine for numeric columns, but it will also rewrite a long decimal inside a *string*
  column (`race_name`, `car_model`) if one ever carries 5+ decimals. No current column does.

---

## 3. Clean

- `format.ts` — pure, no state, no duplication. `pctl`/`med` are duplicated in intent only.
- `parse.ts` — one job, the `FIX 1` comment explains *why* rather than *what*; `record()` is the
  right size. (Its `parse`/`readColumns` split is honest about the retry.)
- `routes.ts` — apart from the stale header comment (1.7) and the `g.finish` write (1.5), the
  geometry functions are self-contained, settings-as-arguments, and each `FIX n` comment carries a
  measurement. `groupRoutes` is pure and returns its result.
- `stats.ts` — memoisation (`s.ev`, `s.st`) is documented at the top and used consistently;
  `corners()` is long but every branch has a measured `FIX` note. The only smell is the `dir`
  convention (1.18).
- `groups.ts`, `tables.ts`, `screens/nav.ts` — small and genuinely pure.
- `pdf/num.ts`, `pdf/afm.ts`, `pdf/winansi.ts` — data + one function each. Exemplary.
- `pdf/doc.ts` — the only real duplication is the UTF-16BE hex encoder written twice
  (`:112-114` inline for OCG names, `:164-165` as `ustr`); `const hex = ustr(name)` fixes it. The
  object/xref assembly is linear and readable.
- `report/route.ts`, `report/parts.ts` — 15/69 lines, no state, no duplication (except the
  `spdSeries` pattern that lives in the deps).
- `screens/overview.ts`, `screens/laps.ts`, `screens/driving.ts`, `screens/setups.ts` — one
  `view()` each, no hidden state; the only issue is the stale header comment in two of them.
- `save/report-page.ts`, `save/backup.ts` — small, single purpose. `backup.ts`'s `fromBackup` is
  the only function in the module that mutates shared state, and it says so.

## 4. Readability

Beyond the stale-comment and naming findings above (1.7, 1.18, 1.25, 1.26):

- **The thunk-cast idiom is the loudest noise in `app/index.ts`.** `(x as any)(...a)` appears ~20
  times for `render`, `refresh`, `showTab`, `stop`, `moments`, `isTorn`, `nosBursts`,
  `watchBtn`, `lead`, `shareCard`, `split`, plus `pal: () => PAL` in `createDraw` for a `const`
  that is never reassigned. Every one of these exists for TDZ. A single helper
  `const later = (fn) => (...a) => fn(...a)` (or `() => render` for the zero-arg ones) would
  remove the `as any` casts and, more importantly, make clear that the thunk is about *timing*,
  not about types. Similarly `refState: () => refState()` is already a function — wrap only where
  the target is a `let`/`const` declared lower.
- **`createScreens` is a 50-key flat bag** (`screens/index.ts:21-92`) fanned out by hand into 14
  factories (`:96-372`), each re-listing the keys it takes. That is ~300 lines of pure forwarding
  and it is where a typo hides (the refactor doc records exactly that failure mode twice). Passing
  the few *structs* (`sel`, `viewState`) plus one `H` helpers object would cut it by half; the
  factories already declare their own deps types.
- **`report/docs.ts` `fullDoc` is 140 lines of straight-line calls.** It reads well as a script,
  but it is the one function where the local `spdSeries` (`:70`) should be the module-level helper
  that `summaryDoc` and `cornerDoc` also use (1.3) — currently the reader has to notice that the
  three inline `.map` chains are the same thing.
- **`ui/listeners.ts` mixes three levels of abstraction** in one 574-line function: dataset
  dispatch (`:118-218`), per-control `getElementById` wiring (`:385-489`), and the drag/resize
  plumbing (`:522-555`). Splitting the `data-*` dispatcher out of the per-control assignments
  would make both readable and would give the teardown fix (1.15) an obvious home.
- **`draw.ts` `drawMap`** repeats `ref()` seven times (`:181,192,194,197,219,221,256,258`) where
  `const R = ref()` would do, and `A === ref()` (`:194`) is an identity comparison against a live
  accessor — hoisting makes both the performance and the intent obvious.
- **Two parallel id/data conventions** now coexist: `data-act`/`data-set`/`data-gkey` (dispatched)
  and `attr` strings (regex-parsed, 1.11). Pick one and say so in `tables.ts`.
- **The `TD()` bag** (`app/index.ts:459-491`, 30 keys, rebuilt per call) is the right shape for the
  refactor's constraints, but it is typed only by `d: any` in `tables/data.ts`. Since every
  producer already takes `(d, …)`, one `type TD = { SEGS: Seg[]; S: Settings; sort: …; … }` at the
  top of `tables/data.ts` would type ~20 functions at once — the single best `any` win available
  in this tree (and it does not touch `compat-in.ts`).
- **`any` inventory that is cheap to remove**: `contracts.ts:15-22` (`Settings`, `Seg`, `Run`,
  `RouteGroup` are all `any` — `Seg`/`Run` are built in exactly one place each, `parse.ts:44-81`
  and `routes.ts:69-94`, so they can be interfaces with 15 fields), `report/layout.ts:15`
  `anchors: any`. The rest of the `any`s are deps bags and not worth
  churn.

## 5. Suggested order of work

1. Theme/target restoration in `emit.ts`, `video.ts`, `busy.ts` (1.1) — 10 lines, removes the only
   user-visible corruption class.
2. `askName` in `csv.ts` (1.2), `orderKey` in `stats.ts` (1.4), `CHANNELS` (1.3) — three
   mechanical dedupes that pay for themselves the next time a channel or a column is added.
3. Stale comments + dead code (1.7, 1.8) — delete-only, no risk.
4. `g.finish`/`g.cache` ownership (1.5) and `V` ownership (1.6) — the two contracts that are only
   in someone's head today.
5. `TD` type (readability) — one type, ~20 functions typed.
6. Everything else opportunistically.
