// Builds the canonical telemetry table straight from a completed recorder
// take: feed columns come from the shared SoA store and sparse info snapshots
// are expanded into columns. No CSV reserialization or reparsing.
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import { profiler } from '@nfsu2/common/diag/Profiler';
import { resolveTelemetryColumns } from '@nfsu2/common/telemetry/compat/format/ColumnPlan';
import { cellFromText } from '@nfsu2/common/telemetry/compat/format/FieldMapping';
import { READ_PREFER } from '@nfsu2/common/telemetry/compat/format/ReadFieldSets';
import type { Column, TelemetryCell, TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import {
  compactColumn,
  TelemetryTable,
  type TelemetryColumn,
  type TelemetryColumnRecord,
} from '@nfsu2/common/telemetry/soa/TelemetryTable';
import { recorderTakeLayout, type RecorderTakeLayout } from './RecorderCsv';
import type { RecorderTake } from './RecorderTake';

type InfoSource = { kind: 'recordedAt' } | { kind: 'snapshot'; name: string } | { kind: 'extra'; source: string };

interface TakePlan {
  columns: Column[];
  layout: RecorderTakeLayout;
  infoSources: Map<number, InfoSource>;
  infoRows: number[];
  feed: TelemetryTable;
}

function planColumns(take: RecorderTake): Omit<TakePlan, 'feed'> & { layout: RecorderTakeLayout } {
  const layout = recorderTakeLayout(take);
  const resolved = resolveTelemetryColumns(layout.header, READ_PREFER);
  const infoSources = new Map<number, InfoSource>();
  const infoOffset = layout.feedColumns.length;
  for (let index = 0; index < layout.infoColumns.length; index++) {
    const name = layout.infoColumns[index];
    if (name === 'recorded_at') infoSources.set(infoOffset + index, { kind: 'recordedAt' });
    else if (layout.snapshotColumns.includes(name)) infoSources.set(infoOffset + index, { kind: 'snapshot', name });
    else {
      const entry = layout.extraOnly.find((candidate) => candidate.name === name);
      if (entry) infoSources.set(infoOffset + index, { kind: 'extra', source: entry.source });
    }
  }
  // Sparse car facts are only written on the first row and on snapshot rows;
  // filling every row of every info column was the expensive part of View.
  const infoRows: number[] = [];
  for (let row = 0; row < take.rows.length; row++) {
    if (row === 0 || take.infoSnapshots[row]) infoRows.push(row);
  }
  return { columns: resolved.columns, layout, infoSources, infoRows };
}

function planTake(take: RecorderTake): TakePlan {
  return { ...planColumns(take), feed: take.feedTable ?? (take.feedTable = take.rows.build()) };
}

async function planTakeAsync(take: RecorderTake, work: CooperativeWork): Promise<TakePlan> {
  if (take.feedTable) return { ...planColumns(take), feed: take.feedTable };
  const buildFeed = (): ReturnType<typeof take.rows.buildAsync> => take.rows.buildAsync(undefined, work);
  const feed = await (__PROFILE__ ? profiler.timeAsync('prepare.feed', buildFeed) : buildFeed());
  take.feedTable = feed;
  return { ...planColumns(take), feed };
}

function infoText(take: RecorderTake, source: InfoSource | undefined, row: number): string {
  if (!source) return '';
  if (source.kind === 'recordedAt') return row === 0 ? take.recordedAt : '';
  if (source.kind === 'extra') return row === 0 ? String(take.extra[source.source] ?? '') : '';
  const snapshot = take.infoSnapshots[row];
  if (!snapshot) return '';
  const value = snapshot[source.name];
  return value != null ? value : '';
}

function scaledFeedColumn(plan: TakePlan, column: Column): TelemetryColumn {
  const name = plan.layout.feedColumns[column.index];
  const source = plan.feed.column(name);
  if (!source) return [];
  if (column.scale === 1) return source;
  if (source instanceof Float64Array) {
    const scaled = new Float64Array(source.length);
    for (let row = 0; row < source.length; row++) {
      const value = source[row];
      scaled[row] = Number.isNaN(value) ? value : value * column.scale;
    }
    return scaled;
  }
  return source.map((cell) => (typeof cell === 'number' ? cell * column.scale : cell));
}

async function scaledFeedColumnAsync(plan: TakePlan, column: Column, work: CooperativeWork): Promise<TelemetryColumn> {
  const name = plan.layout.feedColumns[column.index];
  const source = plan.feed.column(name);
  if (!source) return [];
  if (column.scale === 1) return source;
  if (source instanceof Float64Array) {
    const scaled = new Float64Array(source.length);
    for (let row = 0; row < source.length; row++) {
      const value = source[row];
      scaled[row] = Number.isNaN(value) ? value : value * column.scale;
      if ((row & 0xFF) === 0) await work.checkpoint();
    }
    await work.checkpoint();
    return scaled;
  }
  const scaled: TelemetryCell[] = new Array(source.length);
  for (let row = 0; row < source.length; row++) {
    const cell = source[row];
    scaled[row] = typeof cell === 'number' ? cell * column.scale : cell;
    if ((row & 0xFF) === 0) await work.checkpoint();
  }
  await work.checkpoint();
  return scaled;
}

function fillInfoColumn(take: RecorderTake, plan: TakePlan, column: Column): TelemetryColumn {
  const source = plan.infoSources.get(column.index);
  const values = new Array<TelemetryCell>(take.rows.length).fill('');
  for (const row of plan.infoRows) {
    const text = infoText(take, source, row);
    if (text !== '') values[row] = cellFromText(text, column.scale);
  }
  return compactColumn(values);
}

function fillInfoColumnView(take: RecorderTake, plan: TakePlan, column: Column): TelemetryColumn {
  const source = plan.infoSources.get(column.index);
  // Holes stand for blank cells: the analyzer knows the snapshot rows and never
  // needs every info_* column materialized over the whole take. Metadata columns
  // that stay in the run (recorded_at, best_lap) keep their dense blank cells.
  const values = column.name.startsWith('info_')
    ? new Array<TelemetryCell>(take.rows.length)
    : new Array<TelemetryCell>(take.rows.length).fill('');
  for (const row of plan.infoRows) {
    const text = infoText(take, source, row);
    if (text !== '') values[row] = cellFromText(text, column.scale);
  }
  return values;
}

async function fillInfoColumnAsync(
  take: RecorderTake,
  plan: TakePlan,
  column: Column,
  work: CooperativeWork,
): Promise<TelemetryColumn> {
  const source = plan.infoSources.get(column.index);
  const values = new Array<TelemetryCell>(take.rows.length).fill('');
  for (const row of plan.infoRows) {
    const text = infoText(take, source, row);
    if (text !== '') values[row] = cellFromText(text, column.scale);
  }
  await work.checkpoint();
  return compactColumn(values);
}

export function buildRecorderTelemetryTake(take: RecorderTake, sourceName?: string): TelemetryTake {
  if (!take.rows.length) throw new Error((sourceName || 'take') + ' has no driving data');
  const plan = planTake(take);
  const columns: TelemetryColumnRecord = {};
  for (const column of plan.columns) {
    columns[column.name] = column.index < plan.layout.feedColumns.length
      ? scaledFeedColumn(plan, column)
      : fillInfoColumn(take, plan, column);
  }
  return new TelemetryTable(columns, take.rows.length, sourceName);
}

export async function buildRecorderTelemetryTakeAsync(
  take: RecorderTake,
  sourceName?: string,
  work: CooperativeWork = new CooperativeWork(),
): Promise<TelemetryTake> {
  if (!take.rows.length) throw new Error((sourceName || 'take') + ' has no driving data');
  const plan = await (__PROFILE__ ? profiler.timeAsync('prepare.plan', () => planTakeAsync(take, work)) : planTakeAsync(take, work));
  const columns: TelemetryColumnRecord = {};
  for (const column of plan.columns) {
    const buildColumn = (): Promise<TelemetryColumn> => (
      column.index < plan.layout.feedColumns.length
        ? scaledFeedColumnAsync(plan, column, work)
        : fillInfoColumnAsync(take, plan, column, work)
    );
    columns[column.name] = await (__PROFILE__ ? profiler.timeAsync('prepare.column', buildColumn) : buildColumn());
    await work.checkpoint();
  }
  await work.checkpoint(true);
  return new TelemetryTable(columns, take.rows.length, sourceName);
}

/** Zero-copy canonical view of a live take for the analyzer (nothing is serialized or copied). */
export async function buildRecorderTelemetryViewAsync(
  take: RecorderTake,
  sourceName?: string,
  work: CooperativeWork = new CooperativeWork(),
): Promise<TelemetryTake> {
  if (!take.rows.length) throw new Error((sourceName || 'take') + ' has no driving data');
  const plan = await (__PROFILE__ ? profiler.timeAsync('view.prepare.feed', () => planTakeAsync(take, work)) : planTakeAsync(take, work));
  const columns: TelemetryColumnRecord = {};
  for (const column of plan.columns) {
    const buildColumn = (): Promise<TelemetryColumn> => (
      column.index < plan.layout.feedColumns.length
        ? scaledFeedColumnAsync(plan, column, work)
        : Promise.resolve(fillInfoColumnView(take, plan, column))
    );
    columns[column.name] = await (__PROFILE__ ? profiler.timeAsync('view.prepare.column', buildColumn) : buildColumn());
    await work.checkpoint();
  }
  await work.checkpoint(true);
  return { columns, n: take.rows.length, sourceName, infoRows: plan.infoRows };
}
