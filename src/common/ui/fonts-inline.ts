// The userscript and the widget have no files to fetch, so both weights travel
// inside the bundle (about 36 kB).
import weight500 from '../../../resources/blackbox/fonts/saira-semi-condensed-latin-500-normal.woff2';
import weight800 from '../../../resources/blackbox/fonts/saira-semi-condensed-latin-800-normal.woff2';
import { ANALYZER_FONT_FAMILY, FONT_FAMILY, loadFonts } from './fonts';

export function loadInlineFonts(): void {
  loadFonts((weight) => (weight === '800' ? weight800 : weight500), [FONT_FAMILY, ANALYZER_FONT_FAMILY]);
}
