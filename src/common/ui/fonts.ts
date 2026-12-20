import { fontLoader, FONT_FAMILY, type FontBytes } from './FontLoader';

export { FONT_FAMILY };
export type Bytes = FontBytes;

/** `get` returns the bytes of one weight ('500' or '800'). */
export function loadFonts(get: (weight: '500' | '800') => Promise<FontBytes> | FontBytes): void {
  fontLoader.load(get);
}
