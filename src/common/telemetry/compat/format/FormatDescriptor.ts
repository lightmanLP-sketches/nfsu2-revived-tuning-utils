// Format descriptors: one class per external format version. A descriptor
// carries identity, native write tables and detection signature, not the I/O
// pipeline itself.
import type { SourceTable, PreferTable, JsonField } from './schema/TelemetrySchema';

export abstract class FormatDescriptor {
  abstract readonly id: string;
  abstract readonly format: string;
  abstract readonly version: number;
  abstract readonly label: string;
  abstract readonly syntax: string;
}

export abstract class CsvFormatDescriptor extends FormatDescriptor {
  abstract readonly sourceTable: SourceTable;
  abstract readonly writeSource: SourceTable;
  abstract readonly csvSignature: string[];
  readonly prefer: PreferTable = {};
}

export abstract class JsonlFormatDescriptor extends FormatDescriptor {
  abstract readonly fields: JsonField[];
  abstract readonly writeFields: JsonField[];
  abstract readonly jsonVersion: number;
}
