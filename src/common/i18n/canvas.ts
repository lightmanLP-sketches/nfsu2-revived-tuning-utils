// A drawing surface that writes in the reader's language, and measures what it will write.
import { translator } from './Translator';

type TextSurface = Pick<CanvasRenderingContext2D, 'fillText' | 'strokeText' | 'measureText'>;

const speakers = new WeakSet<object>();

export function speaking<Surface extends TextSurface>(surface: Surface): Surface {
  // a canvas gives the same context every time
  if (speakers.has(surface)) return surface;
  speakers.add(surface);
  const { fillText, strokeText, measureText } = surface;
  surface.fillText = (text, x, y, widest?) => (widest === undefined
    ? fillText.call(surface, translator.text(String(text)), x, y)
    : fillText.call(surface, translator.text(String(text)), x, y, widest));
  if (strokeText) {
    surface.strokeText = (text, x, y, widest?) => (widest === undefined
      ? strokeText.call(surface, translator.text(String(text)), x, y)
      : strokeText.call(surface, translator.text(String(text)), x, y, widest));
  }
  surface.measureText = (text) => measureText.call(surface, translator.text(String(text)));
  return surface;
}
