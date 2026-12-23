// Site signed race sheet JSON v1 read: JSON document container + v1 format.
import { RaceSheetPipeline } from '../../../../RaceSheetPipeline';
import { jsonDocumentContainer } from '../../../../../container/json/JsonDocumentContainer';
import { siteRaceSheetJsonV1Format } from '../../../../../format/site/race-sheet/json/v1/SiteRaceSheetJsonV1Format';
import { cleanRaceSheet, type RaceSheet } from '../../../../../format/site/race-sheet/schema/RaceSheetSchema';

export class SiteRaceSheetJsonV1Pipeline extends RaceSheetPipeline {
  readonly descriptor = {
    id: 'site-race-sheet-json-v1',
    format: siteRaceSheetJsonV1Format.format,
    version: siteRaceSheetJsonV1Format.version,
    container: jsonDocumentContainer.id,
    syntax: siteRaceSheetJsonV1Format.syntax,
    label: siteRaceSheetJsonV1Format.label,
    binary: false,
  };

  detect(input: string): boolean {
    if (!/^\uFEFF?\s*\{/.test(input)) return false;
    try {
      return siteRaceSheetJsonV1Format.accepts(jsonDocumentContainer.parse(input));
    } catch {
      return false;
    }
  }

  read(input: string): RaceSheet[] {
    const document = jsonDocumentContainer.parse(input);
    if (!siteRaceSheetJsonV1Format.accepts(document)) throw new Error('not a site race sheet JSON v1');
    return [cleanRaceSheet(document)];
  }
}

export const siteRaceSheetJsonV1Pipeline = new SiteRaceSheetJsonV1Pipeline();
