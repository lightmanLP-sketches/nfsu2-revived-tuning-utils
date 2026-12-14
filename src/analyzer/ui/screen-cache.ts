// What each tab built the last time it was shown, kept so going back to it is
// instant: the nodes stay in memory (canvas pixels included) instead of being
// thrown away and rebuilt.
//
// The rule is deliberately blunt, because a cached screen must never be a stale
// one:
//
//   - the cache only survives a **tab switch**, which is the one action that
//     cannot change what any screen contains;
//   - everything else drops it: a settings change, a new recording, a rebuild, a
//     sort, a zoom, a jump in the replay, a control that redraws - all of those
//     end up in render(), and render() forgets the cache unless showTab asked
//     for the switch;
//   - refresh() forgets it as well, so new data and new settings are always
//     drawn from scratch;
//   - tabs whose content is live state (the replay) are never kept.
//
// The elements keep their own event handlers, which were bound to the state that
// built them, and the little a screen registers on the app while it is built (the
// linked charts, for the cursor) is kept beside the nodes and put back with them.
import type { View } from '../contracts';

interface KeptScreen {
  /** the tab's nodes, in the order they were drawn */
  nodes: Node[];
  /** the linked charts the screen registered (viewState.linked) */
  linked: any[];
  /** the cursor hook it registered (viewState.onCursor) */
  onCursor: any;
}

export interface ScreenCache {
  /** keep what the tab just built */
  keep(tab: string, view: Element, viewState: View): void;
  /** put that back in place of what is showing; false when there is nothing kept */
  reuse(tab: string, view: Element, viewState: View): boolean;
  /** drop everything kept */
  forget(): void;
}

/** Tabs whose content is live state rather than a rendered report. */
const LIVE = new Set(['replay']);

/** How many tabs are worth keeping: enough for jumping back and forth, small
 *  enough that a few big canvases are the whole cost. */
const MAX = 3;

export function createScreenCache(): ScreenCache {
  const kept = new Map<string, KeptScreen>();

  return {
    keep(tab, view, viewState) {
      if (LIVE.has(tab)) return;
      // re-set so the map order is "least recently built first"
      kept.delete(tab);
      kept.set(tab, {
        nodes: [...view.childNodes],
        linked: viewState.linked,
        onCursor: viewState.onCursor,
      });
      while (kept.size > MAX) kept.delete(kept.keys().next().value as string);
    },
    reuse(tab, view, viewState) {
      const screen = kept.get(tab);
      if (!screen || LIVE.has(tab)) return false;
      // the nodes that were showing belong to their own tab's entry, so they are
      // only detached here; replaceChildren moves the kept ones in in one go
      view.replaceChildren(...screen.nodes);
      viewState.linked = screen.linked;
      viewState.onCursor = screen.onCursor;
      return true;
    },
    forget() {
      kept.clear();
    },
  };
}
