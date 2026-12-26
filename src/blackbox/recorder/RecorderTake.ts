// A completed take: its feed rows live in the column store, and the sparse
// car-info snapshots plus first-row metadata stay ready for CSV, JSONL and ZIP
// export without reserializing the recording.
import type { SoaTableBuilder, TelemetryTable } from '@nfsu2/common/telemetry/soa/TelemetryTable';

export interface RecorderTake {
  rows: SoaTableBuilder;
  infoSnapshots: Array<Record<string, string> | null>;
  recordedAt: string;
  /** First-row facts: outline, driver and extra info merged at stop time. */
  extra: Record<string, string>;
  /** Cached finalized feed columns; dense numeric columns are zero-copy views. */
  feedTable?: TelemetryTable;
}
