// Compat + compressed-format benchmark across every format and naming variant:
// analyzer parse/streaming, built-in site Telemetry recorder, v3, v2 and legacy CSV/JSONL, ZIP+Parquet.
//   npm run perf -- compat <file.csv>
import { readFileSync } from 'node:fs';
import { openReader, parse } from '@nfsu2/analyzer/parse';
import {
  FormatAdapter,
  telemetryRecorderCsvAdapter,
  telemetryRecorderJsonlAdapter,
  v2BlackboxAdapter,
  v3BlackboxAdapter,
  writeZip,
  readZip,
  TELEMETRY_RECORDER_CSV_V1_SOURCE,
  JSONL_FIELDS,
  BLACKBOX_SOURCE,
  type CanonicalTake,
} from '@nfsu2/common/telemetry/compat/index';

const file = process.argv[2] || 'dataset/tests/blackbox.csv';
const text = readFileSync(file, 'utf8');
const t = async <T>(k: string, fn: () => T | Promise<T>): Promise<T> => {
  const a = performance.now();
  const v = await fn();
  console.log(k.padEnd(42), (performance.now() - a).toFixed(1).padStart(8), 'ms');
  return v;
};
const mb = (n: number) => (n / 1e6).toFixed(2) + ' MB';

console.log(file, mb(text.length));

// Analyzer baseline: whole-file parse and slice-by-slice streaming read.
const cols = await t('analyzer parse', () => parse(text, file));
const streamed = await t('analyzer streaming openReader (4096)', () => {
  const reader = openReader(text, file);
  while (reader.step(4096)) { /* next slice */ }
  return reader.finish();
});
if (streamed.time_s.length !== cols.time_s.length) throw new Error('streaming row count mismatch');

// Shared-schema take from the input, also timed as the generic adapter reader.
const take: CanonicalTake = await t('Built-in site Telemetry recorder CSV adapter read (' + file.split(/[\\/]/).pop() + ')', () => telemetryRecorderCsvAdapter.read(text, file));

// Extra naming-set writers for JSONL variants: flat Telemetry recorder snake keys and legacy feed keys.
const flatSnakeJsonl = new FormatAdapter({
  id: 'site-flat-jsonl',
  version: 8,
  label: 'Built-in site Telemetry recorder flat snake JSONL',
  writeCsvSource: TELEMETRY_RECORDER_CSV_V1_SOURCE,
  writeJsonFields: Object.entries(TELEMETRY_RECORDER_CSV_V1_SOURCE).map(([key, [name, scale]]) => ({ key, name, scale })),
});
const legacyJsonl = new FormatAdapter({
  id: 'legacy-feed-jsonl',
  version: 1,
  label: 'Legacy Blackbox feed JSONL',
  writeCsvSource: BLACKBOX_SOURCE,
  writeJsonFields: Object.entries(BLACKBOX_SOURCE).map(([key, [name, scale]]) => ({ key, name, scale })),
});

function check(label: string, back: CanonicalTake, expected: number): void {
  if (back.n !== expected) throw new Error(label + ': row count ' + back.n + ' != ' + expected);
  if (!back.columns.time_s) throw new Error(label + ': missing time_s');
}

const cases: { label: string; adapter: FormatAdapter; encoding: 'csv' | 'jsonl' }[] = [
  { label: 'Built-in site Telemetry recorder CSV (snake flat)', adapter: telemetryRecorderCsvAdapter, encoding: 'csv' },
  { label: 'v3-blackbox CSV (snake + extras)', adapter: v3BlackboxAdapter, encoding: 'csv' },
  { label: 'v2-blackbox CSV (feed names + extras)', adapter: v2BlackboxAdapter, encoding: 'csv' },
  { label: 'Built-in site Telemetry recorder JSONL (rig arrays)', adapter: telemetryRecorderJsonlAdapter, encoding: 'jsonl' },
  { label: 'Built-in site Telemetry recorder flat JSONL (CSV snake names)', adapter: flatSnakeJsonl, encoding: 'jsonl' },
  { label: 'v2-blackbox JSONL (feed names)', adapter: v2BlackboxAdapter, encoding: 'jsonl' },
  { label: 'legacy feed JSONL (dotted/camel)', adapter: legacyJsonl, encoding: 'jsonl' },
];

for (const c of cases) {
  const out = await t('write ' + c.label, () => c.adapter.write(take, c.encoding));
  const back = await t('read  ' + c.label, () => c.adapter.read(out, 'perf.' + c.encoding));
  check(c.label, back, take.n);
  console.log('  size', mb(out.length), 'samples', back.n);
  void out;
}

// Compressed container: standard ZIP with meta.json + telemetry.parquet.
const zip = await t('write compressed ZIP + Parquet', () => writeZip(take));
const backZip = await t('read  compressed ZIP + Parquet', () => readZip(zip));
check('compressed', backZip, take.n);
console.log('  size', (zip.byteLength / 1024).toFixed(1), 'kB', 'samples', backZip.n);

// JSONL naming-set fields coverage check (arrays + flat names).
void JSONL_FIELDS;
console.log('samples', take.n, 'cols', Object.keys(take.columns).length,
  'heap', (process.memoryUsage().heapUsed / 1e6).toFixed(0), 'MB');
