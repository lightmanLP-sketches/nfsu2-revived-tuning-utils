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

export class CsvContainer extends TelemetryContainer<CsvTable, string> {
  readonly id = 'csv';

  parse(input: string): CsvTable {
    const lines = String(input).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (!lines.length) return { header: [], rows: [] };
    const header = splitCsvRow(lines[0]).map((name) => name.trim());
    const rows: string[][] = [];
    for (let i = 1; i < lines.length; i++) rows.push(splitCsvRow(lines[i]));
    return { header, rows };
  }

  serialize(payload: CsvTable): string {
    const lines = [payload.header.map(quoteCsvCell).join(',')];
    for (const row of payload.rows) lines.push(row.map(quoteCsvCell).join(','));
    return lines.join('\r\n') + '\r\n';
  }
}

export const csvContainer = new CsvContainer();
