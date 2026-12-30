# Regressions index

One file per regression. The ID is stable; add a new `NNNN-slug.md` file and append a row here.

| ID | Regression | Status | Area |
|---|---|---|---|
| [REG-0001](0001-csv-comma-sanitising-hot-path.md) | Comma sanitising regex ran on every CSV cell | fixed | recorder / CSV hot path |
| [REG-0002](0002-unapproved-pr1-fields-recorded.md) | Unapproved PR1 fields were written to the CSV | fixed | recorder / CSV schema |
| [REG-0003](0003-csv-on-change-compression.md) | CSV blanked unchanged cells with a ~ sentinel | fixed | recorder / CSV format |
| [REG-0004](0004-missing-yaw-channel-corners-g.md) | Corners and lateral G read only ang_vel_z | fixed | analyzer / telemetry channels |
| [REG-0005](0005-absent-channel-as-zero.md) | A channel absent from the file was reported as measured zero | fixed | analyzer / telemetry channels |
| [REG-0006](0006-mid-launch-standing-start.md) | A recording starting mid-launch was scored as a standing start | fixed | analyzer / reference selection |
| [REG-0007](0007-corner-merge-fused-corners.md) | The corner merge rule fused four corners into one blob | fixed | analyzer / corners |
| [REG-0008](0008-impact-dv-latched.md) | impactDv was latched and matched hundreds of frames | fixed | analyzer / impacts |
| [REG-0009](0009-single-run-theoretical-best-gain.md) | Theoretical best with one recording restated that lap as a gain | fixed | analyzer / theoretical best |
| [REG-0010](0010-unaligned-start-clocks.md) | Unaligned start clocks made one car appear to chase the other | fixed | analyzer / start alignment |
| [REG-0011](0011-reference-head-clamped-to-anchor.md) | The reference lap clamped the earlier head onto its first sample | fixed | analyzer / start alignment |
| [REG-0012](0012-distance-scale-owned-by-reference.md) | The reference lap owned the distance scale and route length | fixed | analyzer / reference selection |
| [REG-0013](0013-window-max-init-infinity.md) | A max accumulator initialised at Infinity hid the shared window | fixed | analyzer / clamp window |
| [REG-0014](0014-reads-outside-clamp-window.md) | Reads outside the clamp window returned a nearby sample instead of null | fixed | analyzer / measurements |
| [REG-0015](0015-corner-past-window-clamped.md) | A corner running past the window was clamped, not clipped | fixed | analyzer / corners |
| [REG-0016](0016-shorter-recording-tail-read.md) | A shorter recording appeared to cover the longer recording's tail | fixed | analyzer / measurements |
| [REG-0017](0017-race-span-stopped-at-first-end.md) | The race span stopped at the first recording's end | fixed | analyzer / replay span |
| [REG-0018](0018-race-span-used-declared-lap-end.md) | The race span used the declared lap end instead of the last sample | fixed | analyzer / replay span |
| [REG-0019](0019-start-setting-leaked-into-measurements.md) | The Start/End setting changed the measured numbers | fixed | analyzer / clamp window |
| [REG-0020](0020-frozen-sample-read-as-live.md) | A frozen sample was shown as a live speed and gap | fixed | analyzer / replay HUD |
| [REG-0021](0021-repeated-sync-double-cut.md) | Re-applying or switching the start setting could cut or shift twice | fixed | analyzer / start alignment |
| [REG-0022](0022-theme-swap-returned-object.md) | createThemeSwap returned an object instead of the function callers invoked | fixed | analyzer / exports |
| [REG-0023](0023-analyzer-shared-scope-concat.md) | Analyzer parts are concatenated into one shared-scope script | fixed | architecture / build |
| [REG-0024](0024-sections-not-cut-to-window.md) | Sections were cut to the route instead of the shared window | fixed | analyzer / sections |
| [REG-0025](0025-collapsed-menu-section-tall.md) | Collapsed menu sections kept full heading spacing | fixed | blackbox / menus layout |
| [REG-0026](0026-buttons-preset-hid-title.md) | Buttons preset hid the panel title and was wider without Live | fixed | blackbox / recorder presets |
| [REG-0027](0027-menu-fold-arrow-and-gaps.md) | Fold arrows sat off-centre and menu sections had extra gaps | fixed | blackbox / menus layout |
| [REG-0028](0028-saved-bare-preset-and-arrow-centre.md) | Saved Buttons preset kept bare layout; arrows sat low in Chrome | fixed | blackbox / presets and fold arrows |
| [REG-0029](0029-userscript-output-folder-fixed.md) | Built userscripts live under build/<tool>/script, not a flat build/scripts | fixed | build / userscript output layout |
| [REG-0030](0030-landing-build-folder.md) | Landing build output spilled into the build root | fixed | build / Pages landing output |
| [REG-0031](0031-build-channels-and-site-layout.md) | Build channels and Pages site layout are fixed | fixed | build / channel and release layout |
| [REG-0032](0032-panel-resize-on-move.md) | Dragged panel resized; bare stats widened the three-button row | fixed | blackbox / panel layout and movement |
| [REG-0033](0033-folded-labels-sit-high.md) | Folded menu labels sat slightly above the row centre | fixed | blackbox / menus layout |
| [REG-0034](0034-buttons-layout-four-buttons-title.md) | Buttons layout hides the title on four buttons (PR layout) and keeps it on three | fixed | blackbox / recorder panel layout |
| [REG-0035](0035-csv-last-resizes-panel.md) | The CSV (last) state resized the Blackbox panel | fixed | blackbox / recorder panel layout |
| [REG-0036](0036-bare-live-icons-gap.md) | Fixed gap between Live settings icons crowded the bare three-button row | fixed | blackbox / recorder panel layout |
| [REG-0037](0037-replay-tick-lost-this.md) | Replay stopped after one frame because the tick callback lost its controller receiver | fixed | analyzer / replay clock |
| [REG-0038](0038-replay-rate-raw-log-value.md) | Dragging replay speed left past 1× played the replay backwards | fixed | analyzer / replay speed slider |
| [REG-0039](0039-firefox-userscript-delete-teardown-proxy.md) | Closing the analyzer in Firefox userscripts threw on window delete | fixed | blackbox / userscript analyzer viewer |
| [REG-0040](0040-live-widget-drift-profile-top-left.md) | Live overlay widgets piled up in the top-left corner in an unconfigured drift profile | fixed | live telemetry / widget target placement |
| [REG-0041](0041-blackbox-widget-eager-analyzer.md) | Blackbox widget parsed the whole analyzer on first paint | fixed | blackbox / widget target startup bundle |
| [REG-0042](0042-format-fields-added-without-version.md) | Telemetry format fields were added without a new version | fixed | telemetry format / recorder |
| [REG-0058](0058-race-sheet-readers-bypassed-compat.md) | Race sheet JSON/CSV readers bypassed versioned compat formats | fixed | analyzer / external formats |
| [REG-0059](0059-compat-renamed-site-fields.md) | Compat renamed site race sheet fields to analyzer names | fixed | analyzer / external formats |
| [REG-0060](0060-shared-storage-split.md) | Settings and recordings were split across tools and origins | fixed | storage / settings / recordings |
| [REG-0061](0061-removed-nonphysics-fields-shaped-into-analysis.md) | Removed/non-physics fields were shown as analyzer analysis | fixed | analyzer / non-physics labels and metrics |
| [REG-0062](0062-analyzer-owned-feed-column-aliases.md) | Analyzer owned feed-column aliases outside versioned compat | fixed | analyzer / recording column compatibility |
| [REG-0063](0063-dotted-info-columns.md) | Car-info columns kept legacy dotted names | fixed | blackbox / recorder, telemetry compat, analyzer |
| [REG-0064](0064-tuning-sections-never-called.md) | Setup advice and What each change did were missing from Tuning | fixed | analyzer / Tuning screen |
| [REG-0065](0065-line-left-the-road-when-zoomed.md) | A driven line poked out of the grey road at some zooms | fixed | analyzer / Corners, Replay, track maps |
| [REG-0066](0066-road-band-reduce-index-as-width.md) | The road became tens of thousands of metres wide and the page froze | fixed | analyzer / road band |
| [REG-0067](0067-sector-flash-without-time.md) | The delta flashed a sector split of 0.00 | fixed | live / delta |
| [REG-0068](0068-dyno-values-read-as-in-game.md) | The Dyno card presented slider numbers as if they were the in-game Dyno values | fixed | analyzer / Dyno card, tune facts, Ask Claude |
| [REG-0069](0069-declutter-left-folded-notes.md) | Declutter left the long, folded notes in the menus | fixed | blackbox, live / menus |
| [REG-0070](0070-open-menus-never-redrawn.md) | Settings menus were never redrawn after they were built | fixed | blackbox, live / settings menus |
| [REG-0071](0071-settings-and-windows-on-the-page.md) | Settings and windows were left on the game's page | fixed | blackbox, live / settings, windows |
| [REG-0050](0050-takes-without-the-games-road.md) | Takes lost the game's road, so the ideal line could not be ticked | fixed | analyzer, recorder / track outline |
| [REG-0072](0072-takes-without-the-games-road.md) | Takes lost the game's road, so the ideal line could not be ticked | fixed | analyzer, recorder / track outline |
| [REG-0051](0051-delta-times-in-two-menus.md) | Delta times were in two settings menus | fixed | blackbox, live / settings menus |
| [REG-0073](0073-compat-not-legacy-and-versioned.md) | Compat was treated as legacy and parsed ad hoc inside a core service | fixed | architecture / compat, storage, formats |
| [REG-0077](0077-blackbox-widget-still-self-pinned.md) | Blackbox widget stayed pinned top-right after removing its own corner CSS | fixed | blackbox / widget target placement |
| [REG-0078](0078-blackbox-widget-arrange-inset-drift.md) | Blackbox widget panel sat 16px up-left of the Arrange top-left box | fixed | blackbox / widget target placement |
| [REG-90000](90000-delta-times-in-two-menus.md) | Delta times were in two settings menus | fixed | blackbox, live / settings menus |
| [REG-90001](90001-live-parts-not-oop.md) | Live overlay parts were loose shared-context callbacks; replaced by typed overlay widgets (REG-0075) | fixed | architecture / live widgets, delta ownership |
| [REG-90002](90002-s-bends-dropped.md) | S-bends, chicanes and esses were not found | fixed | analyzer / corners |
| [REG-90003](90003-converter-v4-takes.md) | Converter could not open v4 takes and dropped v4 race facts on JSONL export | fixed | converter / telemetry compat / v4-blackbox |
| [REG-90004](90004-standalone-analyzer-old-settings.md) | Standalone analyzer ignored old page settings after the shared storage move | fixed | analyzer / settings / shared storage |
| [REG-90005](90005-analyzer-game-source-gaps.md) | Analyzer calculations disagreed with the feed surface enum and hid small tune/sector changes | fixed | analyzer / surfaces, tune identity, sectors, dyno-card |
| [REG-90006](90006-guesses-drawn-as-the-games-own.md) | Guessed road width, brake torque and rpm labels were shown as the game's own | fixed | analyzer / road, brakes, Dyno card, setup advice |
| [REG-90007](90007-old-panels-kept-csv.md) | Panels from before 5.3 kept saving CSV, and one car became two tunes | fixed | blackbox / recorder options, analyzer / tune identity |
| [REG-90008](90008-widget-frame-smaller-than-panel.md) | Arrange overlays drew a frame smaller than the Blackbox panel | to confirm on the site | blackbox / widget target |
| [REG-90009](90009-save-asked-twice.md) | Saving a take asked for its name twice | fixed | blackbox / recorder save |
| [REG-90010](90010-line-difference-made-the-road-fat.md) | Line difference made the whole road two or four times as wide | fixed | analyzer / Corners |
| [REG-90011](90011-ecu-columns-moved-alone.md) | A moved ECU or turbo column left the other columns where they were | fixed | analyzer / Tuning |
| [REG-90012](90012-save-stays-whole.md) | A changed save must keep its checksums and fingerprints right | guard | analyzer / game saves |
| [REG-90013](90013-full-screen-cut-the-colour-keys.md) | Full screen cut off the last lines under the replay | fixed | analyzer / Replay |
| [REG-0052](0052-analyzer-features-lost-in-the-port.md) | The port to this tree kept simpler versions of 5.1 analyzer features | fixed | analyzer / export, maps, video, start and finish |
| [REG-0054](0054-video-camera-lost-its-owner.md) | No video could be made | fixed | analyzer / video |
| [REG-0055](0055-saved-report-never-opened.md) | A saved interactive report never opened | fixed | analyzer / export |
| [REG-0056](0056-spreadsheets-never-saved.md) | No table could be saved as a spreadsheet | fixed | analyzer / export |
| [REG-0057](0057-pdf-reports-stopped.md) | The summary and full PDF reports could not be made | fixed | analyzer / PDF, corner picture |
| [REG-0074](0074-part-parts-ignore-patterns.md) | `.gitignore` `parts/` rule hid live source and broke CI | fixed | build / CI / gitignore |
| [REG-0075](0075-live-overlay-fake-oop-parts.md) | Live `parts` tree was fake OOP; burned and rebuilt under `src/live/overlay` | fixed | architecture / live overlay, add-ons |
| [REG-0076](0076-telemetry-save-blocked-game.md) | Telemetry saves blocked the game main thread | fixed | blackbox / recorder save, telemetry compat export |
| [REG-90014](90014-issue-history-rewritten.md) | Issue history was rewritten instead of appended | fixed | context / issues history |
| [REG-90016](90016-workspace-metadata-and-dependency-drift.md) | Package versions, dependencies and author credits drifted across manifests, docs and UI | fixed | architecture / workspace packages, metadata, build |
| [REG-90017](90017-tampermonkey-linter-noise.md) | Tampermonkey editor showed ESLint noise for minified userscripts | fixed | build / userscript, editor lint |
| [REG-90018](90018-build-flag-left-in-output.md) | Every tool stopped on start: a build flag was left in the outputs | fixed | build / userscripts, extensions, widgets, analyzer |
| [REG-90019](90019-falls-and-resets-in-the-track.md) | A fall and a reset were drawn as road | fixed | analyzer / track map, road band, distance along the lap |
| [REG-90020](90020-race-sheet-check-read-whole-recording.md) | Telling a race sheet from a recording read the whole recording at once | fixed | analyzer / loading, responsiveness |
| [REG-90021](90021-free-layout-waited-for-the-graphics-card.md) | Measuring a floating part made the page wait for the graphics card | fixed | live telemetry / free layout, game input |
| [REG-90022](90022-userscript-storage-rewritten-while-driving.md) | One saved time made the userscript manager write everything again, while driving | fixed | delta times / storage, game input |
| [REG-90023](90023-pop-ups-of-the-analyzer-in-the-game.md) | In the userscript's analyzer window messages scrolled away and the (?) showed nothing | fixed | blackbox / analyzer window in the game, help |
| [REG-90024](90024-analyzer-library-under-a-former-name.md) | The standalone analyzer opened empty: its database had a new name | fixed | analyzer / standalone page, storage |
| [REG-90025](90025-ideal-lap-never-used-with-a-route-key.md) | "Your ideal lap" was made but never raced against | fixed | delta times / ideal lap |
| [REG-90026](90026-replay-zoom-not-to-cursor.md) | Replay wheel zoom moved the view to the centre instead of the cursor | fixed | analyzer / replay, track camera |
| [REG-90027](90027-corners-wheel-zoom-not-to-cursor.md) | Corners close-up wheel zoom moved the view around the centre instead of the cursor | fixed | analyzer / Corners, close-up stage |
| [REG-90030](90030-sprint-auto-finish-used-late-impact.md) | Auto sprint finish used a late impact instead of the common finish | fixed | analyzer / routes, sprint finish |
| [REG-90031](90031-widget-feed-relay-missing.md) | Live widget missed the car feed in the widget target | fixed | widgets / live telemetry, feed relay |
| [REG-90032](90032-default-route-ignored-dropped-batch.md) | Default route ignored the dropped batch | fixed | analyzer / routes, loading |
| [REG-90033](90033-clear-hidden-while-records-load.md) | Clear was unavailable while saved recordings were loading | fixed | analyzer / clear, loading |
| [REG-0079](0079-live-free-parity.md) | Free layout parts missed the stacked resize corner and See-through alpha | fixed | live telemetry / free layout, widget parity |
| [REG-0080](0080-widget-idle-and-off-parts.md) | Widget target stayed visible in menus and full widget showed all parts when all were off | fixed | live telemetry / widget target visibility, turned-off parts |
| [REG-0081](0081-ci-not-centralized.md) | CI was not centralized and master failed building experimental with master node_modules | fixed | build / CI / centralized rebuild, worktree dependencies |
| [REG-0082](0082-live-visibility-parity.md) | Blackbox panel ignored gameplay visibility, idle hid the live menu, and stacked/free backgrounds and grips differed | fixed | live telemetry / visibility, menu, background, resize grip |
| [REG-0083](0083-free-layout-stacked-width.md) | Free layout pieces inherited the stacked window width | fixed | live telemetry / free layout sizing |
| [REG-0084](0084-free-piece-double-frame.md) | Free pieces showed a double frame and clipped the canvas by a border | fixed | live telemetry / free layout frame, backing |
| [REG-0085](0085-stacked-grip-anchor.md) | Stacked resize grip could appear at the top-right | fixed | live telemetry / stacked overlay resize grip |
| [REG-0086](0086-panel-visible-outside-world.md) | Recorder panel stayed visible in the game menu | fixed | live telemetry, Blackbox recorder / gameplay visibility |
| [REG-0087](0087-free-theme-frames-borderless.md) | Free theme frames, backing and borderless diverged from stacked | fixed | live telemetry / free layout, themes, frames, backing, borderless |
| [REG-0088](0088-site-canvas-absolute.md) | Site canvas rules collapsed the live overlay and hid the free cursor | fixed | live telemetry / stacked overlay, free layout, page CSS integration |
| [REG-0089](0089-best-lap-save-blocked-input.md) | Best-lap capture blocked the game input and always saved CSV | fixed | blackbox / best-lap offer, recorder save, delta times |
| [REG-0090](0090-localized-track-names.md) | Localized track names leaked into labels, file names and route identity | fixed | blackbox / place names, analyzer naming, delta times |
| [REG-0091](0091-delta-userscript-fallback-lag.md) | Delta lap storage split extension/userscript and blocked input in userscript | fixed | delta times / storage, userscript fallback |
| [REG-0092](0092-roam-sync-write-blocked-input.md) | Free roam delta stretched writes ran synchronously on the finish path | fixed | delta times / free roam storage, game input |
| [REG-90028](90028-guide-card-covered-dock-menus.md) | Guide card covered dock menus | fixed | analyzer / guides, dock menus |
| [REG-90029](90029-guide-frame-covered-dock-menus.md) | Guide highlight frame covered dock menus | fixed | analyzer / guides, highlight frame |
