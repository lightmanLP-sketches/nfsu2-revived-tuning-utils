# HIST-0060 — One settings window

- **Date:** 2026-12-29
- **Area:** settings / blackbox / live telemetry
- **Issues:** [ISSUE-0020](../issues/0020-unified-settings-modal.md)
- **Replaces:** the recorder's menu, the overlay's menu, and Delta times moving between them (REG-90000)

## Decision

- `src/common/ui/settings-window.ts` is a frame that knows nothing about any option: a list of pages on the left, the page shown on the right, one search over all pages. A page is a `<details>` with a
  `data-page` name. A tool hands over its pages and keeps their element, so its listeners, controls and storage are what they were.
- **Whoever comes first makes the window**, the other finds it in the page. That is all that is needed for two separate extensions or userscripts, which share the page but not their code; the recorder no
  longer mounts anything into the overlay over the page bridge, so `mount` is gone from it.
- The overlay has a ⚙ of its own only where it made the window, that is, where no recorder is.
- The order of the pages is one list in the window. A page it does not know (an add-on's) goes to the overlay's.
- It is a window that can be moved, not a dialog that dims the game: what is set there is seen on the overlay behind it. A click on the recorder or the overlay leaves it open, so parts can be placed meanwhile;
  a click elsewhere, Escape or full screen closes it. In full screen it goes into the browser's top layer like the recorder.
- It stays in the page while closed and is not redrawn then: a lap that ends would otherwise build the list of saved laps again for nobody.
- Pages do not fold any more, so which section was open is no longer kept. The two `sec` settings are gone; in saved settings they are ignored.

It wears the recorder's theme. Widgets are as before: their settings are the site's.

## Found while driving it

- The time of a canyon run just finished did not show: in free roam the delta was hidden also for the seconds in which it tells the time.
- A best lap or run in free roam was offered under the district's name.
