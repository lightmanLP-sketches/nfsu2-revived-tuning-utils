// One message after an update, for people who already have recordings here: what this
// version brings. Change the text with each release that has something to say.
import { ANALYZER_VERSION } from '../version';
import type { Sel } from '../contracts';

const NEWS =
  'the controls of the game stay free while you drive, Driving & car measures the power that reaches the road, ' +
  'and Help & guide has a guided tour.';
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
