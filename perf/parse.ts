// Where the parse time goes: the same CSV read in stages, plus the conversion.
// Run from the repo root:
//   npm run perf -- parse <file.csv>
import { readFileSync } from 'node:fs';
import { compatText } from '../src/analyzer/parse';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run perf -- parse <file.csv>');
  process.exit(1);
}
const text = readFileSync(file, 'utf8');
const mb = (n: number) => (n / 1e6).toFixed(1) + ' MB';
const t = (k: string, fn: () => any) => {
  const a = performance.now();
  const v = fn();
  console.log(k.padEnd(34), (performance.now() - a).toFixed(1).padStart(8), 'ms', typeof v === 'string' ? mb(v.length) : '');
  return v;
};

console.log(file, mb(text.length));

const rows = t('split lines + filter', () => text.split(/\r?\n/).filter((l) => l));
const head = rows[0].split(',');
console.log('rows', rows.length, 'cols', head.length);

t('split every row into cells', () => rows.map((r) => r.split(',')));

const cells = rows.map((r) => r.split(','));
t('rows.length check + push', () => {
  const cols: number[][] = head.map(() => []);
  for (let i = 1; i < cells.length; i++) {
    const v = cells[i];
    if (v.length !== head.length) continue;
    for (let j = 0; j < head.length; j++) cols[j].push(+v[j]);
  }
  return String(cols.length);
});
t('same, with isNaN/true/false test', () => {
  const cols: any[][] = head.map(() => []);
  for (let i = 1; i < cells.length; i++) {
    const v = cells[i];
    if (v.length !== head.length) continue;
    for (let j = 0; j < head.length; j++) {
      const s = v[j];
      cols[j].push(s === 'true' ? 1 : s === 'false' ? 0 : s !== '' && !isNaN(+s) ? +s : s);
    }
  }
  return String(cols.length);
});
t('same, Number(s) + finite test', () => {
  const cols: any[][] = head.map(() => []);
  for (let i = 1; i < cells.length; i++) {
    const v = cells[i];
    if (v.length !== head.length) continue;
    for (let j = 0; j < head.length; j++) {
      const s = v[j];
      const n = s === '' ? NaN : Number(s);
      cols[j].push(n === n ? n : s === 'true' ? 1 : s === 'false' ? 0 : s);
    }
  }
  return String(cols.length);
});

t('compatText (what a feed take pays now)', () => compatText(text));
