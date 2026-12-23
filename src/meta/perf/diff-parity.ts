// Compare two parity fingerprints (numbers, lengths, keys and other values).
// Run from the repo root:
//   npm run perf -- diff-parity <a.json> <b.json>
import { readFileSync } from 'node:fs';

const [fileA, fileB] = process.argv.slice(2);
if (!fileA || !fileB) {
  console.error('usage: npm run perf -- diff-parity <a.json> <b.json>');
  process.exit(1);
}
const a = JSON.parse(readFileSync(fileA, 'utf8'));
const b = JSON.parse(readFileSync(fileB, 'utf8'));
let worst = 0;
let where = '';
const structural: string[] = [];
let numbers = 0;
const walk = (p: string, x: any, y: any) => {
  if (typeof x === 'number' && typeof y === 'number') {
    numbers++;
    const d = Math.abs(x - y);
    if (d > worst) {
      worst = d;
      where = p + ' ' + x + ' vs ' + y;
    }
    return;
  }
  if (Array.isArray(x) || Array.isArray(y)) {
    if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) {
      structural.push(p + ' length');
      return;
    }
    x.forEach((v, i) => walk(p + '[' + i + ']', v, y[i]));
    return;
  }
  if (x && y && typeof x === 'object') {
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    if (JSON.stringify(kx) !== JSON.stringify(ky)) structural.push(p + ' keys ' + kx.length + ' vs ' + ky.length);
    for (const k of new Set([...kx, ...ky])) walk(p + '.' + k, x[k], y[k]);
    return;
  }
  if (String(x) !== String(y)) structural.push(p + ': ' + JSON.stringify(x) + ' vs ' + JSON.stringify(y));
};
walk('', a, b);
console.log('numbers compared:', numbers);
console.log('max abs diff:', worst, worst ? '(' + where + ')' : '');
console.log('structural diffs:', structural.length ? structural.slice(0, 20) : 'none');
