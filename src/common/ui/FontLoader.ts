// Loads the shared condensed typeface from bytes. A FontFace built from an
// ArrayBuffer is not blocked by the game page's content security policy, where
// an @font-face URL would be. Also applies the per-language font rule to the panels.
import '../i18n/typography';
export type FontBytes = ArrayBuffer | Uint8Array;
export type FontWeight = '500' | '800';

const WEIGHT_RANGES: Array<[FontWeight, string]> = [['500', '100 650'], ['800', '651 900']];
export const FONT_FAMILY = 'BBXG';
/** the analyzer's name for the same typeface, for hosts that draw it in the game's page */
export const ANALYZER_FONT_FAMILY = 'BBX';

export class FontLoader {
  load(get: (weight: FontWeight) => Promise<FontBytes> | FontBytes, families: string[] = [FONT_FAMILY]): void {
    const fonts = (document as any).fonts;
    if (typeof (window as any).FontFace !== 'function' || !fonts) return;
    for (const [weight, range] of WEIGHT_RANGES) {
      Promise.resolve()
        .then(() => get(weight))
        .then((bytes) => Promise.all(families.map((family) => new FontFace(family, bytes as ArrayBuffer, { weight: range }).load())))
        .then((faces) => faces.forEach((face) => fonts.add(face)))
        .catch(() => { /* A system font is used instead. */ });
    }
  }
}

export const fontLoader = new FontLoader();
