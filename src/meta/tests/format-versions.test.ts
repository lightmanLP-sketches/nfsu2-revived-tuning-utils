// Format versions are locked: every format version has a manifest under
// context/formats with its field set and, for added fields, why/meaning/
// what-for/necessity. A field addition without a new version fails here.
// REG-0042: fields were added straight into v3.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import {
  BLACKBOX_EXTRAS_V3,
  BLACKBOX_SOURCE,
  COMPRESSED_VERSION,
  EXTRA_SOURCE_V2,
  TELEMETRY_RECORDER_JSONL_V7,
  TELEMETRY_RECORDER_JSONL_V8,
  TELEMETRY_RECORDER_JSONL_V9,
  TELEMETRY_RECORDER_JSONL_V10,
  TELEMETRY_RECORDER_JSONL_V11,
  RACE_SHEET_CSV_V1_COLUMNS,
  RACE_SHEET_JSON_V1_FIELDS,
  LAP_RECORDER_CSV_V1_SOURCE,
  TELEMETRY_RECORDER_CSV_V1_SOURCE,
  TELEMETRY_COLUMNS,
  V2_BLACKBOX_SOURCE,
  V3_BLACKBOX_SOURCE,
  V4_BLACKBOX_SOURCE,
  V4_JSONL_WRITE_FIELDS,
  sourceTableToJsonFields,
} from '@nfsu2/common/telemetry/compat/index';
import {
  EXTRA_FIELDS_V3,
  EXTRA_FIELDS_V4,
  RECORDER_FORMAT,
  V3_COLUMN,
  V4_COLUMN,
  v4Column,
} from '@nfsu2/blackbox/recorder/RecorderFields';

interface Manifest {
  format: string;
  version: number;
  status: string;
  text: string;
}

function manifest(name: string): Manifest {
  const text = readFileSync(`context/formats/${name}.md`, 'utf8').replace(/\r\n/g, '\n');
  const format = text.match(/- Format: `([^`]+)`/)?.[1];
  const version = Number(text.match(/- Version: (\d+)/)?.[1]);
  const status = text.match(/- Status: (\w+)/)?.[1];
  assert.ok(format, `${name}.md: missing Format`);
  assert.ok(Number.isFinite(version), `${name}.md: missing Version`);
  assert.ok(status, `${name}.md: missing Status`);
  return { format, version, status, text };
}

function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  assert.ok(start >= 0, `missing section: ${heading}`);
  const rest = text.slice(start + `## ${heading}\n`.length);
  const end = rest.search(/\n## /);
  return end < 0 ? rest : rest.slice(0, end);
}

function fencedTokens(body: string): string[] {
  const block = body.match(/```text\n([\s\S]*?)```/);
  assert.ok(block, 'missing fenced field list');
  return block[1].trim().split(/\r?\n/).filter(Boolean);
}

function tableRows(body: string): string[][] {
  return body
    .split(/\r?\n/)
    .filter((line) => line.startsWith('|') && !/^\|\s*-+/.test(line))
    .slice(1)
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
}


function sourceTree(): { text: string; paths: Set<string> } {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name.endsWith('.ts') ? [path] : [];
  });
  const localPaths = walk('src');
  const paths = new Set(localPaths.map((path) => path.replace(/\\/g, '/')));
  const text = localPaths.map((path) => readFileSync(path, 'utf8')).join('\n');
  try {
    const prFiles = execFileSync('git', ['ls-tree', '-r', '--name-only', 'pr/blackbox-5.2', '--', 'src'], { encoding: 'utf8' })
      .split(/\r?\n/).filter((path) => path.endsWith('.ts'));
    for (const path of prFiles) paths.add(path);
  } catch {
    // PR branch is optional; the working tree always supplies its own code.
  }
  return { text, paths };
}

function symbolInPrBranch(symbol: string): boolean {
  try {
    execFileSync('git', ['grep', '-q', '-F', symbol, 'pr/blackbox-5.2', '--', 'src'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function assertGroundedJustification(cell: string, label: string, allSource: string, sourcePaths: Set<string>): void {
  const refs = [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter(Boolean);
  assert.ok(refs.length > 0, `${label}: "Why we cannot do without it" must cite real code in backticks`);
  for (const ref of refs) {
    const isPath = /^src\/[^\s]+\.ts$/.test(ref);
    if (isPath) assert.ok(sourcePaths.has(ref) || existsSync(ref), `${label}: cited file does not exist: ${ref}`);
    else assert.ok(allSource.includes(ref) || symbolInPrBranch(ref), `${label}: cited symbol does not exist in src or current PR: ${ref}`);
  }
  assert.ok(cell.length > 40, `${label}: justification is too short to say what code does`);
  assert.ok(!/Without it|cannot round-trip|lose this exported fact/i.test(cell), `${label}: vague copy is forbidden`);
}

function sameSet(actual: string[], expected: string[], message: string): void {
  const actualSet = [...new Set(actual)].sort();
  const expectedSet = [...new Set(expected)].sort();
  assert.deepEqual(actualSet, expectedSet, message);
}

function jsonlKeys(fields: Array<{ key: string; name: string; scale: number; axis?: number }>): string[] {
  return [...new Set(fields.map((field) => field.key))];
}

test('every format version has a locked manifest file', () => {
  const expected = [
    'v1-blackbox', 'v2-blackbox', 'v3-blackbox', 'v4-blackbox',
    'nfsu2-telemetry',
    'site-telemetry-recorder-csv-v1', 'site-lap-recorder-csv-v1',
    'site-race-sheet-json-v1', 'site-race-sheet-csv-v1',
    'site-telemetry-recorder-jsonl-v7', 'site-telemetry-recorder-jsonl-v8',
    'site-telemetry-recorder-jsonl-v9', 'site-telemetry-recorder-jsonl-v10',
    'site-telemetry-recorder-jsonl-v11',
  ];
  const files = readdirSync('context/formats')
    .filter((file) => file.endsWith('.md') && !['README.md', 'CHANGES.md'].includes(file))
    .map((file) => file.replace(/\.md$/, ''));
  sameSet(files, expected, 'context/formats files');
});

test('stable format field sets match their locked manifests', () => {
  const { text: allSource, paths: sourcePaths } = sourceTree();
  const csvChecks: Array<{ name: string; format: string; version: number; csv: string[]; jsonl?: string[] }> = [
    {
      name: 'v1-blackbox', format: 'v1-blackbox', version: 1,
      csv: Object.keys(BLACKBOX_SOURCE),
      jsonl: sourceTableToJsonFields(BLACKBOX_SOURCE).map((field) => field.key),
    },
    {
      name: 'v2-blackbox', format: 'v2-blackbox', version: 2,
      csv: Object.keys(V2_BLACKBOX_SOURCE),
      jsonl: sourceTableToJsonFields(V2_BLACKBOX_SOURCE).map((field) => field.key),
    },
    {
      name: 'v3-blackbox', format: 'v3-blackbox', version: 3,
      csv: Object.keys(V3_BLACKBOX_SOURCE),
      jsonl: sourceTableToJsonFields(V3_BLACKBOX_SOURCE).map((field) => field.key),
    },
    {
      name: 'site-telemetry-recorder-csv-v1', format: 'site-telemetry-recorder-csv', version: 1,
      csv: Object.keys(TELEMETRY_RECORDER_CSV_V1_SOURCE),
    },
    {
      name: 'site-lap-recorder-csv-v1', format: 'site-lap-recorder-csv', version: 1,
      csv: Object.keys(LAP_RECORDER_CSV_V1_SOURCE),
    },
    {
      name: 'site-race-sheet-csv-v1', format: 'site-race-sheet-csv', version: 1,
      csv: [...RACE_SHEET_CSV_V1_COLUMNS],
    },
  ];
  for (const item of csvChecks) {
    const m = manifest(item.name);
    assert.equal(m.format, item.format);
    assert.equal(m.version, item.version);
    assert.equal(m.status, 'stable', `${item.name} must stay stable`);
    sameSet(fencedTokens(section(m.text, 'Locked CSV fields')), item.csv, `${item.name} CSV fields`);
    if (item.jsonl) {
      sameSet(fencedTokens(section(m.text, 'Locked JSONL fields')), item.jsonl, `${item.name} JSONL fields`);
    }
    assert.equal(tableRows(section(m.text, 'Added fields')).length, 0, `${item.name} must not add fields after lock`);
  }

  const siteJsonl: Array<{ version: number; fields: typeof TELEMETRY_RECORDER_JSONL_V7; additions: number }> = [
    { version: 7, fields: TELEMETRY_RECORDER_JSONL_V7, additions: 0 },
    { version: 8, fields: TELEMETRY_RECORDER_JSONL_V8, additions: 22 },
    { version: 9, fields: TELEMETRY_RECORDER_JSONL_V9, additions: 15 },
    { version: 10, fields: TELEMETRY_RECORDER_JSONL_V10, additions: 0 },
    { version: 11, fields: TELEMETRY_RECORDER_JSONL_V11, additions: 0 },
  ];
  for (const item of siteJsonl) {
    const name = `site-telemetry-recorder-jsonl-v${item.version}`;
    const m = manifest(name);
    assert.equal(m.format, 'site-telemetry-recorder-jsonl');
    assert.equal(m.version, item.version);
    assert.equal(m.status, 'stable');
    sameSet(fencedTokens(section(m.text, 'Locked JSONL fields')), jsonlKeys(item.fields), `${name} JSONL fields`);
    const rows = tableRows(section(m.text, 'Added fields'));
    assert.equal(rows.length, item.additions, `${name} added-field rows`);
    for (const row of rows) {
      assert.equal(row.length, 6, `${name}: Feed field, Column, Meaning, Why added, What it is for, Why we cannot do without it`);
      for (const value of row) assert.ok(value.replace(/`/g, '').length > 0, `${name}: empty added-field cell`);
      assertGroundedJustification(row[5], `${name} ${row[0]}`, allSource, sourcePaths);
    }
  }

  const raceSheetJson = manifest('site-race-sheet-json-v1');
  assert.equal(raceSheetJson.format, 'site-race-sheet-json');
  assert.equal(raceSheetJson.version, 1);
  assert.equal(raceSheetJson.status, 'stable');
  sameSet(fencedTokens(section(raceSheetJson.text, 'Locked JSON fields')), [...RACE_SHEET_JSON_V1_FIELDS], 'site-race-sheet-json-v1 JSON fields');
  assert.equal(tableRows(section(raceSheetJson.text, 'Added fields')).length, 0, 'site-race-sheet-json-v1 must not add fields after lock');

  const compressed = manifest('nfsu2-telemetry');
  assert.equal(compressed.format, 'nfsu2-telemetry');
  assert.equal(compressed.version, COMPRESSED_VERSION);
  assert.equal(compressed.status, 'stable');
  sameSet(fencedTokens(section(compressed.text, 'Locked canonical fields')), [...TELEMETRY_COLUMNS], 'telemetry columns');
});

test('v3 and v4 recorder extras are locked versions with justified additions', () => {
  const { text: allSource, paths: sourcePaths } = sourceTree();
  for (const feedField of EXTRA_FIELDS_V4) {
    assert.equal(V3_COLUMN[feedField], undefined, `v4 field leaked into V3_COLUMN: ${feedField}`);
    assert.ok(V4_COLUMN[feedField], `missing V4_COLUMN row: ${feedField}`);
  }
  sameSet(Object.keys(V4_COLUMN), [...EXTRA_FIELDS_V4], 'v4 columns');
  const v3 = manifest('v3-blackbox');
  sameSet(
    fencedTokens(section(v3.text, 'Locked recorder extras')),
    [...EXTRA_FIELDS_V3],
    'v3 recorder extras',
  );

  const v4 = manifest('v4-blackbox');
  assert.equal(v4.format, RECORDER_FORMAT.id);
  assert.equal(v4.version, RECORDER_FORMAT.version);
  assert.equal(v4.status, 'stable');
  assert.equal(RECORDER_FORMAT.status, 'stable');
  sameSet(fencedTokens(section(v4.text, 'Locked CSV fields')), Object.keys(V4_BLACKBOX_SOURCE), 'v4 CSV fields');
  sameSet(fencedTokens(section(v4.text, 'Locked JSONL fields')), [...new Set(V4_JSONL_WRITE_FIELDS.map((field) => field.key))], 'v4 JSONL fields');
  const rows = tableRows(section(v4.text, 'Added fields'));
  assert.equal(rows.length, EXTRA_FIELDS_V4.length, 'one row per added v4 field');
  for (const [index, row] of rows.entries()) {
    assert.equal(row.length, 6, `row ${index}: Feed field, Column, Meaning, Why added, What it is for, Why we cannot do without it`);
    const [feedField, column, meaning, why, whatFor, unavoidable] = row;
    const bareField = feedField.replace(/^`|`$/g, '');
    assert.equal(bareField, EXTRA_FIELDS_V4[index]);
    assert.equal(column.replace(/^`|`$/g, ''), v4Column(bareField));
    for (const [label, value] of [['Meaning', meaning], ['Why added', why], ['What it is for', whatFor], ['Why we cannot do without it', unavoidable]]) {
      assert.ok(value.length > 10, `${bareField}: ${label} is empty or too short`);
    }
    assertGroundedJustification(unavoidable, `v4-blackbox ${bareField}`, allSource, sourcePaths);
  }
});
