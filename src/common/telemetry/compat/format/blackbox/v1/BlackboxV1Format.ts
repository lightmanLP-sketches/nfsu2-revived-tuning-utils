// Blackbox v1: legacy feed field names only.
import { defineDualFormat } from '../../FormatFactory';
import { BLACKBOX_SOURCE } from './BlackboxV1SourceTable';
import { sourceTableToJsonFields } from '../../FieldMapping';

const fields = sourceTableToJsonFields(BLACKBOX_SOURCE);
export const blackboxV1Format = defineDualFormat(
  { id: 'v1-blackbox', format: 'v1-blackbox', version: 1, label: 'Blackbox v1 (legacy feed names)', syntax: 'v1-blackbox' },
  { sourceTable: BLACKBOX_SOURCE, writeSource: BLACKBOX_SOURCE, csvSignature: ['time', 'pos.0'], prefer: {} },
  { fields, writeFields: fields, jsonVersion: 1 },
);
