// Blackbox v2: feed field names plus v2 extras.
import { FormatDescriptor } from '../../FormatDescriptor';
import { V2_BLACKBOX_SOURCE } from './BlackboxV2SourceTable';
import type { SourceTable, JsonField, PreferTable } from '../../schema/TelemetrySchema';
import { sourceTableToJsonFields } from '../../FieldMapping';

export class BlackboxV2Format extends FormatDescriptor {
  readonly id = 'v2-blackbox';
  readonly format = 'v2-blackbox';
  readonly version = 2;
  readonly label = 'Blackbox v2 (feed names + extras)';
  readonly syntax = 'v2-blackbox';
  readonly sourceTable: SourceTable = V2_BLACKBOX_SOURCE;
  readonly writeSource: SourceTable = V2_BLACKBOX_SOURCE;
  readonly csvSignature = ['time', 'pos.0', 'wheels.slipLong.2'];
  readonly prefer: PreferTable = {};
  readonly jsonVersion = 2;
  readonly fields: JsonField[] = sourceTableToJsonFields(V2_BLACKBOX_SOURCE);
  readonly writeFields: JsonField[] = this.fields;
}

export const blackboxV2Format = new BlackboxV2Format();
