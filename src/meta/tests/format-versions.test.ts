// Format versions are locked: every version has a manifest under context/formats
// with its field set and, for added fields, why/meaning/what-for/necessity.
// A field addition without a new version (or temporary accumulation) fails here.
// REG-0042: fields were added straight into the stable v3 recorder format.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BLACKBOX_EXTRAS_V3,
  BLACKBOX_SOURCE,
  CANONICAL_COLUMNS,
  COMPRESSED_VERSION,
  EXTRA_SOURCE_V2,
  JSONL_FIELDS,
  SITE_CSV_SOURCE,
  V2_BLACKBOX_SOURCE,
  V3_BLACKBOX_SOURCE,
} from '../../common/telemetry/compat';
import {
  EXTRA_FIELDS_V3,
  EXTRA_FIELDS_V4_TEMPORARY,
  RECORDER_FORMAT,
  v3Column,
} from '../../blackbox/recorder/RecorderFields';

interface Manifest {
  format: string;
  version: number;
  status: string;
  text: string;
}

function manifest(name: string): Manifest {
  const text = readFileSync(`context/formats/${name}.md`, 'utf8');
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

function sameSet(actual: string[], expected: string[], message: string): void {
  const actualSet = [...new Set(actual)].sort();
  const expectedSet = [...new Set(expected)].sort();
  assert.deepEqual(actualSet, expectedSet, message);
}

test('every format version has a locked manifest file', () => {
  const expected = [
    'v1-blackbox', 'v2-blackbox', 'v3-blackbox', 'v4-blackbox',
    'site-csv', 'site-jsonl', 'nfsu2-telemetry',
  ];
  const files = readdirSync('context/formats')
    .filter((file) => file.endsWith('.md') && !['README.md', 'CHANGES.md'].includes(file))
    .map((file) => file.replace(/\.md$/, ''));
  sameSet(files, expected, 'context/formats files');
});

test('stable adapter field sets match their locked manifests', () => {
  const stable: Array<{ name: string; version: number; csv: string[]; jsonl: string[] }> = [
    {
      name: 'v1-blackbox', version: 1,
      csv: Object.keys(BLACKBOX_SOURCE),
      jsonl: JSONL_FIELDS.map((field) => field.key),
    },
    {
      name: 'v2-blackbox', version: 2,
      csv: Object.keys(V2_BLACKBOX_SOURCE),
      jsonl: [...JSONL_FIELDS.map((field) => field.key), ...Object.keys(EXTRA_SOURCE_V2)],
    },
    {
      name: 'v3-blackbox', version: 3,
      csv: Object.keys(V3_BLACKBOX_SOURCE),
      jsonl: [
        ...JSONL_FIELDS.map((field) => field.key),
        ...Object.values(BLACKBOX_EXTRAS_V3).map(([name]) => name),
      ],
    },
    {
      name: 'site-csv', version: 7,
      csv: Object.keys(SITE_CSV_SOURCE),
      jsonl: JSONL_FIELDS.map((field) => field.key),
    },
    {
      name: 'site-jsonl', version: 7,
      csv: Object.keys(SITE_CSV_SOURCE),
      jsonl: JSONL_FIELDS.map((field) => field.key),
    },
  ];
  for (const item of stable) {
    const m = manifest(item.name);
    assert.equal(m.format, item.name);
    assert.equal(m.version, item.version);
    assert.equal(m.status, 'stable', `${item.name} must stay stable`);
    sameSet(fencedTokens(section(m.text, 'Locked CSV fields')), item.csv, `${item.name} CSV fields`);
    sameSet(fencedTokens(section(m.text, 'Locked JSONL fields')), item.jsonl, `${item.name} JSONL fields`);
    assert.equal(tableRows(section(m.text, 'Added fields')).length, 0, `${item.name} must not add fields after lock`);
  }
  const compressed = manifest('nfsu2-telemetry');
  assert.equal(compressed.format, 'nfsu2-telemetry');
  assert.equal(compressed.version, COMPRESSED_VERSION);
  assert.equal(compressed.status, 'stable');
  sameSet(fencedTokens(section(compressed.text, 'Locked canonical fields')), [...CANONICAL_COLUMNS], 'canonical fields');
});

test('v3 recorder extras are locked and v4 is a temporary version with justified additions', () => {
  const v3 = manifest('v3-blackbox');
  sameSet(
    fencedTokens(section(v3.text, 'Locked recorder extras')),
    [...EXTRA_FIELDS_V3],
    'v3 recorder extras',
  );

  const v4 = manifest('v4-blackbox');
  assert.equal(v4.format, RECORDER_FORMAT.id);
  assert.equal(v4.version, RECORDER_FORMAT.version);
  assert.equal(v4.status, 'temporary');
  assert.equal(RECORDER_FORMAT.status, 'temporary');
  const rows = tableRows(section(v4.text, 'Added fields'));
  assert.equal(rows.length, EXTRA_FIELDS_V4_TEMPORARY.length, 'one row per added v4 field');
  for (const [index, row] of rows.entries()) {
    assert.equal(row.length, 6, `row ${index}: Feed field, Column, Meaning, Why added, What it is for, Why we cannot do without it`);
    const [feedField, column, meaning, why, whatFor, unavoidable] = row;
    const bareField = feedField.replace(/^`|`$/g, '');
    assert.equal(bareField, EXTRA_FIELDS_V4_TEMPORARY[index]);
    assert.equal(column.replace(/^`|`$/g, ''), v3Column(bareField));
    for (const [label, value] of [['Meaning', meaning], ['Why added', why], ['What it is for', whatFor], ['Why we cannot do without it', unavoidable]]) {
      assert.ok(value.length > 10, `${bareField}: ${label} is empty or too short`);
    }
  }
});
