// Blackbox v3: site snake_case names plus our extras in the same style.
import { FormatDescriptor } from '../../FormatDescriptor';
import { V3_BLACKBOX_SOURCE } from './BlackboxV3SourceTable';
import type { SourceTable, JsonField, PreferTable } from '../../schema/TelemetrySchema';
import { sourceTableToJsonFields } from '../../FieldMapping';

export class BlackboxV3Format extends FormatDescriptor {
  readonly id = 'v3-blackbox';
  readonly format = 'v3-blackbox';
  readonly version = 3;
  readonly label = 'Blackbox v3 (site snake names + extras)';
  readonly syntax = 'v3-blackbox';
  readonly sourceTable: SourceTable = V3_BLACKBOX_SOURCE;
  readonly writeSource: SourceTable = V3_BLACKBOX_SOURCE;
  readonly csvSignature = ['time_s', 'speed_mps', 'pos_x'];
  readonly prefer: PreferTable = {
    speed_mps: ['speed_mps', 'speed'],
    time_s: ['time_s', 'time'],
  };
  readonly jsonVersion = 3;
  readonly fields: JsonField[] = sourceTableToJsonFields(V3_BLACKBOX_SOURCE);
  readonly writeFields: JsonField[] = this.fields;
}

export const blackboxV3Format = new BlackboxV3Format();
