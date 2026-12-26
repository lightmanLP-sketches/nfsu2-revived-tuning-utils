// One CSV-header-to-canonical-column plan shared by CSV readers and the
// recorder's direct SoA export, so both select exactly the same columns.
import { canonicalInfoColumn } from './blackbox/InfoColumns';
import { resolveCsvColumns } from './FieldMapping';
import { READ_CSV_SOURCE, READ_PREFER } from './ReadFieldSets';
import type { Column, PreferTable, ResolvedColumns } from './schema/TelemetrySchema';

export function resolveTelemetryColumns(
  header: string[],
  prefer: PreferTable = READ_PREFER,
  sourceTable = READ_CSV_SOURCE,
): ResolvedColumns & { columns: Column[] } {
  const resolved = resolveCsvColumns(header, sourceTable, prefer);
  const columns = [...resolved.columns];
  for (let index = 0; index < header.length; index++) {
    const canonical = canonicalInfoColumn(header[index]);
    if (!canonical || columns.some((column) => column.name === canonical)) continue;
    columns.push({ name: canonical, index, scale: 1 });
    resolved.source[canonical] = header[index];
  }
  resolved.columns = columns;
  return resolved as ResolvedColumns & { columns: Column[] };
}
