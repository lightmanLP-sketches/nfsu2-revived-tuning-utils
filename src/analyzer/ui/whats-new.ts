// One message after an update, for people who already have recordings here: what this
// version brings. Change the text with each release that has something to say.
import { ANALYZER_VERSION } from '../version';
import type { Sel } from '../contracts';

const NEWS =
  'in free roam, laps of any loop and canyon runs are timed and can be raced; one settings window for the recorder and live telemetry; ' +
  'the city streets in the replay fade out in the colour of the road.';
const AFTER_THE_FIRST_VIEW_MS = 1200;

export function tellWhatsNew(sel: Sel, keep: () => void, toast: (text: string) => void): void {
  if (sel.S.seen === ANALYZER_VERSION) return;
  const isUpdate = sel.ALL.length > 0;
  // nothing seen and nothing here: someone new, who is asked once there is something to show
  if (!sel.S.seen && !isUpdate && !sel.S.tour) sel.S.tour = 'new';
  sel.S.seen = ANALYZER_VERSION;
  keep();
  if (isUpdate) setTimeout(() => toast('BLACKBOX ' + ANALYZER_VERSION + ': ' + NEWS), AFTER_THE_FIRST_VIEW_MS);
}
