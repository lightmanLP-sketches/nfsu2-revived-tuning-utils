// Registry and facade for external result sheet readers.
import type { RaceSheet } from '../../../format/site/race-sheet/schema/RaceSheetSchema';
import { RaceSheetPipeline } from '../../RaceSheetPipeline';
import { siteRaceSheetJsonV1Pipeline } from './json/v1/SiteRaceSheetJsonV1Pipeline';
import { siteRaceSheetCsvV1Pipeline } from './csv/v1/SiteRaceSheetCsvV1Pipeline';

export class RaceSheetPipelineRegistry {
  constructor(readonly pipelines: RaceSheetPipeline[]) {}

  detect(input: string): RaceSheetPipeline | null {
    const text = String(input ?? '');
    for (const pipeline of this.pipelines) {
      if (pipeline.detect(text)) return pipeline;
    }
    return null;
  }

  read(input: string, sourceName?: string): RaceSheet[] {
    const pipeline = this.detect(input);
    if (!pipeline) throw new Error((sourceName || 'file') + ' is not a supported race sheet');
    return pipeline.read(input, sourceName);
  }
}

export const raceSheetPipelines = new RaceSheetPipelineRegistry([
  siteRaceSheetJsonV1Pipeline,
  siteRaceSheetCsvV1Pipeline,
]);

export function isRaceSheet(input: string): boolean {
  return raceSheetPipelines.detect(input) !== null;
}

export function readRaceSheets(input: string): RaceSheet[] {
  return raceSheetPipelines.read(input);
}

export { siteRaceSheetJsonV1Pipeline, siteRaceSheetCsvV1Pipeline };
