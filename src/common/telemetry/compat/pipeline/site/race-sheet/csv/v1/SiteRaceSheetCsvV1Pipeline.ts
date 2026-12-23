// Site signed race sheet CSV v1 read: CSV container + v1 format.
import { RaceSheetPipeline } from '../../../../RaceSheetPipeline';
import { csvContainer } from '../../../../../container/csv/CsvContainer';
import { siteRaceSheetCsvV1Format } from '../../../../../format/site/race-sheet/csv/v1/SiteRaceSheetCsvV1Format';
import { cleanRaceSheet, type RaceSheet } from '../../../../../format/site/race-sheet/schema/RaceSheetSchema';

export class SiteRaceSheetCsvV1Pipeline extends RaceSheetPipeline {
  readonly descriptor = {
    id: 'site-race-sheet-csv-v1',
    format: siteRaceSheetCsvV1Format.format,
    version: siteRaceSheetCsvV1Format.version,
    container: csvContainer.id,
    syntax: siteRaceSheetCsvV1Format.syntax,
    label: siteRaceSheetCsvV1Format.label,
    binary: false,
  };

  detect(input: string): boolean {
    return siteRaceSheetCsvV1Format.accepts(csvContainer.parse(input).header);
  }

  read(input: string): RaceSheet[] {
    const table = csvContainer.parse(input);
    if (!siteRaceSheetCsvV1Format.accepts(table.header)) throw new Error('not a site race sheet CSV v1');
    const sheets = new Map<string, Record<string, unknown> & { results: unknown[] }>();
    for (const cells of table.rows) {
      const row: Record<string, string> = {};
      table.header.forEach((name, index) => { row[name] = cells[index] ?? ''; });
      const id = String(row.sheetId);
      if (!sheets.has(id)) sheets.set(id, { ...row, sig: null, results: [] });
      sheets.get(id)?.results.push(row);
    }
    return [...sheets.values()].map(cleanRaceSheet);
  }
}

export const siteRaceSheetCsvV1Pipeline = new SiteRaceSheetCsvV1Pipeline();
