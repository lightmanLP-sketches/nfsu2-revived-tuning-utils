// REG-0057: the summary and full reports could not be made as a PDF, and the picture of a
// corner was always the first corner.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PdfCtx } from '@nfsu2/analyzer/pdf/canvas';
import { createEmit } from '@nfsu2/analyzer/report/emit';

test('the PDF surface draws everything the maps and cars use (REG-0057)', () => {
  const page = new PdfCtx({} as never);
  page.save();
  page.translate(12, 34);
  page.rotate(Math.PI / 2);
  page.scale(2, 2);
  page.roundRect(1, 2, 3, 4);
  page.closePath();
  assert.deepEqual(page.ops, ['q', '1 0 0 1 12 34 cm', '0 1 -1 0 0 0 cm', '2 0 0 2 0 0 cm']);
  assert.deepEqual(page.path, ['1 2 3 4 re', 'h']);
});

test('the weight and size of an italic font are read', () => {
  const page = new PdfCtx({} as never);
  page.font = 'italic 700 20px BBX';
  assert.deepEqual(page.fontInfo(), { bold: true, size: 20 });
});

test('the picture of a corner is the corner on the screen (REG-0057)', async () => {
  const saved: string[] = [];
  const corners = [{ n: 0 }, { n: 1 }, { n: 2 }];
  const { saveCornerPicture } = createEmit({
    corners: () => corners,
    cornerSel: () => 2,
    cornerDoc: (_kind: string, [corner]: { n: number }[]) => ({ pages: ['page ' + corner.n] }),
    toBlob: async (page: string) => page,
    stampName: (name: string, ext: string) => `${name}.${ext}`,
    saveFile: async (name: string, page: string) => { saved.push(name, page); },
  });
  await saveCornerPicture();
  assert.deepEqual(saved, ['corner-T3.png', 'page 2']);
});
