// Builds the recorder's CSV from its feed rows and the latest sparse car-info
// snapshots. Kept apart from capture so CSV assembly and its sentinel rules
// have one owner.
import { makeCsv } from '../../lib/csv';
import { infoColumnName } from '../../common/telemetry/compat/format/blackbox/InfoColumns';
import { outlineFacts } from './TrackData';
import type { RecorderState } from './RecorderTypes';

export function buildRecorderCsv(state: RecorderState, extraInfo?: () => Record<string, string>): string {
  const columns = (state.columns || []).slice();
  const rows = state.rows;
  if (!rows.length) return makeCsv(columns, []);

  const extra: Record<string, string> = {
    ...(state.routeDriven ? outlineFacts(state.routeDriven, undefined) : outlineFacts(state.route, state.latestMessage?.track)),
    ...(state.driver ? { driver: state.driver } : {}),
    ...(extraInfo ? extraInfo() || {} : {}),
  };
  const extraEntries = Object.keys(extra).map((source) => ({ name: infoColumnName(source), source }));
  const snapshotColumns: string[] = [];
  state.infoSnapshots.forEach((snapshot) => {
    if (!snapshot) return;
    Object.keys(snapshot).forEach((name) => {
      if (name !== 'recorded_at' && !snapshotColumns.includes(name)) snapshotColumns.push(name);
    });
  });
  const extraOnly = extraEntries.filter((entry) => entry.name !== 'recorded_at' && !snapshotColumns.includes(entry.name));
  const infoColumns = [
    'recorded_at',
    ...snapshotColumns,
    ...extraOnly
      .filter((entry, index, list) => list.findIndex((other) => other.name === entry.name) === index)
      .map((entry) => entry.name),
  ];
  const header = columns.concat(infoColumns).join(',');
  const emptySuffix = ','.repeat(infoColumns.length);
  const suffixCache = new Map<object, string>();
  const suffixOf = (snapshot: Record<string, string> | null, isFirstRow: boolean): string => {
    if (!snapshot && !isFirstRow) return emptySuffix;
    if (!snapshot) {
      const values = ['', ...snapshotColumns.map(() => ''), ...extraOnly.map((entry) => String(extra[entry.source] ?? ''))];
      values[0] = state.recordedAt;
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
      state.recordedAt,
      ...snapshotColumns.map((name) => (snapshot[name] != null ? snapshot[name] : '')),
      ...extraOnly.map((entry) => String(extra[entry.source] ?? '')),
    ];
    return ',' + values.join(',');
  };

  const lines = new Array<string>(rows.length + 1);
  lines[0] = header;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    lines[rowIndex + 1] = rows[rowIndex] + suffixOf(state.infoSnapshots[rowIndex], rowIndex === 0);
  }
  return lines.join('\r\n') + '\r\n';
}
