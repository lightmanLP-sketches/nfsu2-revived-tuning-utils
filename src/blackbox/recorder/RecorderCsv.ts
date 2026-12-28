// Builds the recorder's CSV from its column store and sparse car-info
// snapshots. Kept apart from capture so CSV assembly and its sentinel rules
// have one owner.
import { makeCsv } from '@nfsu2/lib/csv';
import { infoColumnName } from '@nfsu2/common/telemetry/compat/format/blackbox/InfoColumns';
import type { RecorderTake } from './RecorderTake';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';

export interface RecorderTakeLayout {
  feedColumns: string[];
  header: string[];
  infoColumns: string[];
  snapshotColumns: string[];
  extraOnly: Array<{ name: string; source: string }>;
}

export function recorderTakeLayout(take: RecorderTake): RecorderTakeLayout {
  const feedColumns = take.rows.columnNames();
  const extraEntries = Object.keys(take.extra).map((source) => ({ name: infoColumnName(source), source }));
  const snapshotColumns: string[] = [];
  for (const snapshot of take.infoSnapshots) {
    if (!snapshot) continue;
    for (const name of Object.keys(snapshot)) {
      if (name !== 'recorded_at' && !snapshotColumns.includes(name)) snapshotColumns.push(name);
    }
  }
  const extraOnly = extraEntries.filter((entry) => entry.name !== 'recorded_at' && !snapshotColumns.includes(entry.name));
  const infoColumns = [
    'recorded_at',
    ...snapshotColumns,
    ...extraOnly
      .filter((entry, index, list) => list.findIndex((other) => other.name === entry.name) === index)
      .map((entry) => entry.name),
  ];
  return {
    feedColumns,
    header: feedColumns.concat(infoColumns),
    infoColumns,
    snapshotColumns,
    extraOnly,
  };
}

interface CsvRenderPlan {
  header: string;
  suffixOf(snapshot: Record<string, string> | null, isFirstRow: boolean): string;
}

function csvRenderPlan(take: RecorderTake): CsvRenderPlan {
  const layout = recorderTakeLayout(take);
  const { infoColumns, snapshotColumns, extraOnly } = layout;
  const emptySuffix = ','.repeat(infoColumns.length);
  const suffixCache = new Map<object, string>();
  const suffixOf = (snapshot: Record<string, string> | null, isFirstRow: boolean): string => {
    if (!snapshot && !isFirstRow) return emptySuffix;
    if (!snapshot) {
      const values = ['', ...snapshotColumns.map(() => ''), ...extraOnly.map((entry) => String(take.extra[entry.source] ?? ''))];
      values[0] = take.recordedAt;
      return ',' + values.join(',');
    }
    if (!isFirstRow) {
      const cached = suffixCache.get(snapshot);
      if (cached !== undefined) return cached;
      const suffix = ',' + [
        '',
        ...snapshotColumns.map((name) => (snapshot[name] != null ? snapshot[name] : '')),
        ...extraOnly.map(() => ''),
      ].join(',');
      suffixCache.set(snapshot, suffix);
      return suffix;
    }
    const values = [
      take.recordedAt,
      ...snapshotColumns.map((name) => (snapshot[name] != null ? snapshot[name] : '')),
      ...extraOnly.map((entry) => String(take.extra[entry.source] ?? '')),
    ];
    return ',' + values.join(',');
  };
  return { header: layout.header.join(','), suffixOf };
}

export function buildRecorderCsv(take: RecorderTake): string {
  const rows = take.rows;
  if (!rows.length) return makeCsv(rows.columnNames(), []);
  const plan = csvRenderPlan(take);
  const lines = new Array<string>(rows.length + 1);
  lines[0] = plan.header;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    lines[rowIndex + 1] = rows.renderRow(rowIndex).join(',') + plan.suffixOf(take.infoSnapshots[rowIndex], rowIndex === 0);
  }
  return lines.join('\r\n') + '\r\n';
}

/** Cooperative CSV build: the same text as buildRecorderCsv, yielding while rows render. */
export async function buildRecorderCsvAsync(
  take: RecorderTake,
  work: CooperativeWork = new CooperativeWork(),
): Promise<string> {
  const rows = take.rows;
  if (!rows.length) return makeCsv(rows.columnNames(), []);
  const plan = csvRenderPlan(take);
  const lines = new Array<string>(rows.length + 1);
  lines[0] = plan.header;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    lines[rowIndex + 1] = rows.renderRow(rowIndex).join(',') + plan.suffixOf(take.infoSnapshots[rowIndex], rowIndex === 0);
    if ((rowIndex & 0x7F) === 0) await work.checkpoint();
  }
  await work.checkpoint(true);
  return lines.join('\r\n') + '\r\n';
}
