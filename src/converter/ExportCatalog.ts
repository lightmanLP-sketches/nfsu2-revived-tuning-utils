// Catalog for the converter's two independent output selectors: the container
// (CSV, JSONL, ZIP, ...) and the format version available in that container.
// It is built from the registered telemetry pipelines so new formats show up
// without editing the page.
import type { TelemetryPipeline } from '@nfsu2/common/telemetry/compat/index';

export const CONTAINER_LABELS: Record<string, string> = {
  csv: 'CSV',
  jsonl: 'JSONL',
  json: 'JSON',
  zip: 'Compressed ZIP',
};

const CONTAINER_ORDER = ['csv', 'jsonl', 'json', 'zip'];

export interface FormatOption {
  /** Stable across containers: the same format version can be picked in each. */
  key: string;
  pipeline: TelemetryPipeline;
  label: string;
}

export function formatKey(pipeline: TelemetryPipeline): string {
  const { format, version } = pipeline.descriptor;
  return format + '@' + version;
}

export class ExportCatalog {
  private readonly pipelines: readonly TelemetryPipeline[];

  constructor(pipelines: readonly TelemetryPipeline[]) {
    this.pipelines = pipelines;
  }

  containers(): string[] {
    const found = new Set(this.pipelines.map((pipeline) => pipeline.descriptor.container));
    const known = CONTAINER_ORDER.filter((container) => found.has(container));
    const extra = [...found].filter((container) => !CONTAINER_ORDER.includes(container)).sort();
    return [...known, ...extra];
  }

  containerLabel(container: string): string {
    return CONTAINER_LABELS[container] ?? container;
  }

  formatOptions(container: string): FormatOption[] {
    const options: FormatOption[] = [];
    for (const pipeline of this.pipelines) {
      if (pipeline.descriptor.container !== container) continue;
      options.push({
        key: formatKey(pipeline),
        pipeline,
        label: pipeline.descriptor.label,
      });
    }
    return options.sort((left, right) => left.label.localeCompare(right.label));
  }

  find(container: string, key: string): TelemetryPipeline | undefined {
    return this.pipelines.find(
      (pipeline) => pipeline.descriptor.container === container && formatKey(pipeline) === key,
    );
  }
}
