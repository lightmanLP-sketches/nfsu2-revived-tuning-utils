// History records are numbered HIST-NNNN in date order, unique and listed once in
// context/history/INDEX.md; every file/directory under context/history is indexed.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

interface HistoryRow {
  id: string;
  number: number;
  link: string;
  text: string;
  date: string;
}

function historyRows(): HistoryRow[] {
  const text = readFileSync('context/history/INDEX.md', 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n').filter((line) => line.startsWith('| [HIST-'));
  return lines.map((line) => {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    assert.equal(cells.length, 4, `unexpected history row shape: ${line}`);
    const idMatch = cells[0].match(/^\[(HIST-(\d{4}))\]\(([^)]+)\)$/);
    assert.ok(idMatch, `invalid history ID cell: ${cells[0]}`);
    const docMatch = cells[1].match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    assert.ok(docMatch, `invalid history document cell: ${cells[1]}`);
    assert.equal(idMatch[3], docMatch[2], `${idMatch[1]}: ID and document links differ`);
    return {
      id: idMatch[1],
      number: Number(idMatch[2]),
      link: docMatch[2],
      text: docMatch[1],
      date: cells[2],
    };
  });
}

test('history numbers are unique, sequential and in ascending date order', () => {
  const rows = historyRows();
  assert.ok(rows.length > 0, 'history index has no numbered rows');
  const seenIds = new Set<string>();
  const seenLinks = new Set<string>();
  const seenDocs = new Set<string>();
  let previousDate = '';
  rows.forEach((row, index) => {
    assert.equal(row.number, index + 1, `${row.id}: history numbers must be sequential without gaps or duplicates`);
    assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/, `${row.id}: history row needs an ISO date`);
    const prefix = `${String(row.number).padStart(4, '0')}-`;
    assert.ok(
      row.link.startsWith(prefix),
      `${row.id}: history file ${row.link} must start with ${prefix}`,
    );
    assert.ok(row.date >= previousDate, `${row.id}: history rows must be sorted by ascending date`);
    previousDate = row.date;
    assert.ok(!seenIds.has(row.id), `duplicate history ID: ${row.id}`);
    assert.ok(!seenLinks.has(row.link), `duplicate history link: ${row.link}`);
    assert.ok(!seenDocs.has(row.text), `duplicate history document row: ${row.text}`);
    seenIds.add(row.id);
    seenLinks.add(row.link);
    seenDocs.add(row.text);
  });
});

test('every entry in context/history is indexed exactly once and links resolve', () => {
  const rows = historyRows();
  const indexed = new Set(rows.map((row) => row.link));
  for (const row of rows) {
    assert.ok(statSync(join('context/history', row.link)).isFile(), `${row.id}: missing history file ${row.link}`);
  }
  const entries = readdirSync('context/history').filter((name) => name !== 'INDEX.md');
  for (const entry of entries) {
    const path = join('context/history', entry);
    const target = statSync(path).isDirectory() ? `${entry}/README.md` : entry;
    assert.match(entry, /^\d{4}-[^/]+$/, `${entry}: history entry filename must start with its HIST number`);
    assert.ok(
      indexed.has(target),
      `${entry}: history entry is not listed in context/history/INDEX.md (HIST numbering)`,
    );
  }
});
