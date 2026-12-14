// The analyzer's PDF backend. It is deliberately small and dependency-free:
// the report layout draws through a canvas-shaped context, so the same code
// paints the screen, a PNG and a PDF.
export { PdfCtx } from './canvas';
export { createPdf } from './doc';
export { n2 } from './num';
