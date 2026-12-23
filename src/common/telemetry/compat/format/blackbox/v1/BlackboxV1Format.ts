// Blackbox v1: legacy feed field names only.
import { FormatDescriptor } from '../../FormatDescriptor';
import { BLACKBOX_SOURCE } from './BlackboxV1SourceTable';
import type { SourceTable, JsonField, PreferTable } from '../../schema/TelemetrySchema';

export class BlackboxV1Format extends FormatDescriptor {
  readonly id = 'v1-blackbox';
  readonly format = 'v1-blackbox';
  readonly version = 1;
  readonly label = 'Blackbox v1 (legacy feed names)';
  readonly syntax = 'v1-blackbox';
  readonly sourceTable: SourceTable = BLACKBOX_SOURCE;
  readonly writeSource: SourceTable = BLACKBOX_SOURCE;
  readonly csvSignature = ['time', 'pos.0'];
  readonly prefer: PreferTable = {};
  readonly jsonVersion = 1;
  readonly fields: JsonField[] = Object.entries(BLACKBOX_SOURCE).map(([key, [name, scale]]) => ({ key, name, scale }));
  readonly writeFields: JsonField[] = this.fields;
}

export const blackboxV1Format = new BlackboxV1Format();
