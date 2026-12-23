// One message after an update, for people who already have recordings here: what this
// version brings. Change the text with each release that has something to say.
import { BLACKBOX_VERSION } from '../../blackbox/version';
import type { Sel } from '../contracts';

const NEWS =
  "race sheets and the race story, the game's own sectors and road, a zoom on every map, tires and brakes for all four wheels, " +
  'the Dyno card and setup advice on Tuning (experimental), more options in the Corners player and Declutter in Settings. Help & guide has the tour.';
const AFTER_THE_FIRST_VIEW_MS = 1200;

export function tellWhatsNew(sel: Sel, keep: () => void, toast: (text: string) => void): void {
  if (sel.S.seen === BLACKBOX_VERSION) return;
  const isUpdate = sel.ALL.length > 0;
  sel.S.seen = BLACKBOX_VERSION;
  keep();
  if (isUpdate) setTimeout(() => toast('BLACKBOX ' + BLACKBOX_VERSION + ': ' + NEWS), AFTER_THE_FIRST_VIEW_MS);
}
