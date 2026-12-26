// REG-0056: the spreadsheets are the pictures' tables, which come as [title, table].
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCsv } from '@nfsu2/analyzer/export/csv';

test('a table is saved as a spreadsheet (REG-0056)', async () => {
  let saved = '';
  const board = { cols: ['Lap', { t: 'Time' }], rows: [{ cells: ['L1, "best"', { t: '2:39.46' }] }] };
  const { saveCsv } = createCsv({
    imageTables: () => ({ board: () => ['Leaderboard', board] }),
    askFileName: (name: string) => name,
    stampName: (kind: string) => `blackbox-${kind}.csv`,
    saveFile: async (_name: string, file: Blob) => { saved = await file.text(); },
  });
  await saveCsv('board');
  assert.equal(saved.replace('\ufeff', ''), 'Lap,Time\n"L1, ""best""",2:39.46');
});

test('every spreadsheet button has its table', () => {
  const buttons = [...readFileSync('src/analyzer/ui/actions.ts', 'utf8').matchAll(/saveCsv\('(\w+)'\)/g)].map(([, kind]) => kind);
  const images = readFileSync('src/analyzer/report/images.ts', 'utf8');
  assert.ok(buttons.length > 4);
  for (const kind of buttons) assert.ok(kind === 'corners' || new RegExp(`\\b${kind}: \\(\\) =>`).test(images), kind);
});
