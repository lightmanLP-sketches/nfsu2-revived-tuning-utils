// CSV container: RFC-4180 quote-aware row parsing and writing. It knows nothing
// about telemetry columns.
import { TelemetryContainer } from '../TelemetryContainer';

export interface CsvTable {
  header: string[];
  rows: string[][];
}

/** Quote-aware CSV split, so a name or text with a comma survives. */
export function splitCsvRow(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let charIndex = 0; charIndex < line.length; charIndex++) {
    const character = line[charIndex];
    if (quoted) {
      if (character === '"' && line[charIndex + 1] === '"') {
        cell += '"';
        charIndex++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      out.push(cell);
      cell = '';
    } else {
      cell += character;
    }
  }
  out.push(cell);
  return out;
}

export function quoteCsvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function numberText(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded === 0 ? 0 : rounded);
}

/** RFC-4180 table parsing: quoted cells may hold commas, doubled quotes and line breaks. */
export function parseCsvTable(input: string): CsvTable {
  const text = String(input).replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let rowStarted = false;
  const endRow = (): void => {
    row.push(cell);
    cell = '';
    rowStarted = false;
    if (row.some((value) => value.trim() !== '')) records.push(row);
    row = [];
  };
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
      rowStarted = true;
      continue;
    }
    if (character === '"') {
      quoted = true;
      rowStarted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
      rowStarted = true;
    } else if (character === '\r' || character === '\n') {
      if (character === '\r' && text[index + 1] === '\n') index++;
      if (rowStarted || cell !== '' || row.length) endRow();
    } else {
      cell += character;
      rowStarted = true;
    }
  }
  if (rowStarted || cell !== '' || row.length) endRow();
  if (!records.length) return { header: [], rows: [] };
  const header = records[0].map((name) => name.trim());
  return { header, rows: records.slice(1) };
}

export class CsvContainer extends TelemetryContainer<CsvTable, string> {
  readonly id = 'csv';

  parse(input: string): CsvTable {
    return parseCsvTable(input);
  }

  serialize(payload: CsvTable): string {
    const lines = [payload.header.map(quoteCsvCell).join(',')];
    for (const row of payload.rows) lines.push(row.map(quoteCsvCell).join(','));
    return lines.join('\r\n') + '\r\n';
  }
}

export const csvContainer = new CsvContainer();
