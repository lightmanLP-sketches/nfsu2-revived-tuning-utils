// One message after an update, for people who already have recordings here: what this
// version brings. Change the text with each release that has something to say.
import { BLACKBOX_VERSION } from '../../blackbox/version';
import type { Sel } from '../contracts';

const NEWS =
  'the ideal line works on every recording of a track whose road is known, S-bends and esses are found again, pictures and the share card follow your theme, ' +
  'videos with their options, clickable pins on the maps, and a Dyno card that shows only what is certain plus the values you type. Help & guide has the tour.';
const AFTER_THE_FIRST_VIEW_MS = 1200;

export function tellWhatsNew(sel: Sel, keep: () => void, toast: (text: string) => void): void {
  if (sel.S.seen === BLACKBOX_VERSION) return;
  const isUpdate = sel.ALL.length > 0;
  sel.S.seen = BLACKBOX_VERSION;
  keep();
  if (isUpdate) setTimeout(() => toast('BLACKBOX ' + BLACKBOX_VERSION + ': ' + NEWS), AFTER_THE_FIRST_VIEW_MS);
}
