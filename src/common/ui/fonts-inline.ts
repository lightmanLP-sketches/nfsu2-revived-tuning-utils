// The userscript and the widget have no files to fetch, so both weights travel
// inside the bundle (about 36 kB).
import weight500 from '../../../resources/blackbox/fonts/saira-semi-condensed-latin-500-normal.woff2';
import weight800 from '../../../resources/blackbox/fonts/saira-semi-condensed-latin-800-normal.woff2';
import { loadFonts } from './fonts';

export function loadInlineFonts(): void {
  loadFonts((weight) => (weight === '800' ? weight800 : weight500));
}
