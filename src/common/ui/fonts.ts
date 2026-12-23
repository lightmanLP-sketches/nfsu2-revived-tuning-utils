import { fontLoader, ANALYZER_FONT_FAMILY, FONT_FAMILY, type FontBytes } from './FontLoader';

export { ANALYZER_FONT_FAMILY, FONT_FAMILY };
export type Bytes = FontBytes;

/** `get` returns the bytes of one weight ('500' or '800'). */
export function loadFonts(get: (weight: '500' | '800') => Promise<FontBytes> | FontBytes, families?: string[]): void {
  fontLoader.load(get, families);
}
