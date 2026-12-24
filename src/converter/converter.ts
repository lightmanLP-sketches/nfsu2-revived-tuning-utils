// Standalone telemetry converter page: all reads and writes go through the
// container/format/pipeline registry; no ad-hoc parsing in the page.
import {
  blackboxV1CsvPipeline,
  blackboxV1JsonlPipeline,
  blackboxV2CsvPipeline,
  blackboxV2JsonlPipeline,
  blackboxV3CsvPipeline,
  blackboxV3JsonlPipeline,
  compressedV3BlackboxZipPipeline,
  compressedV4BlackboxZipPipeline,
  isZip,
  siteTelemetryCsvV1Pipeline,
  siteTelemetryJsonlV7Pipeline,
  telemetryPipelines,
  type TelemetryPipeline,
  type TelemetryTake,
} from '../common/telemetry/compat';

interface LoadedTake {
  name: string;
  take: TelemetryTake;
  sourceId: string;
}

const WRITERS: Record<string, TelemetryPipeline> = {
  'site-csv': siteTelemetryCsvV1Pipeline,
  'site-jsonl': siteTelemetryJsonlV7Pipeline,
  'v1-csv': blackboxV1CsvPipeline,
  'v1-jsonl': blackboxV1JsonlPipeline,
  'v2-csv': blackboxV2CsvPipeline,
  'v2-jsonl': blackboxV2JsonlPipeline,
  'v3-csv': blackboxV3CsvPipeline,
  'v3-jsonl': blackboxV3JsonlPipeline,
  'zip': compressedV3BlackboxZipPipeline,
};

class TelemetryConverterPage {
  private readonly fileInput = document.getElementById('file') as HTMLInputElement;
  private readonly dropZone = document.getElementById('drop') as HTMLElement;
  private readonly target = document.getElementById('target') as HTMLSelectElement;
  private readonly convertButton = document.getElementById('convert') as HTMLButtonElement;
  private readonly resetButton = document.getElementById('reset') as HTMLButtonElement;
  private readonly status = document.getElementById('status') as HTMLElement;
  private readonly download = document.getElementById('download') as HTMLElement;
  private loaded: LoadedTake | null = null;

  install(): void {
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (file) void this.loadFile(file);
    });
    for (const eventName of ['dragenter', 'dragover']) {
      this.dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        this.dropZone.classList.add('over');
      });
    }
    for (const eventName of ['dragleave', 'drop']) {
      this.dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        this.dropZone.classList.remove('over');
      });
    }
    this.dropZone.addEventListener('drop', (event) => {
      const file = (event as DragEvent).dataTransfer?.files?.[0];
      if (file) void this.loadFile(file);
    });
    this.convertButton.addEventListener('click', () => {
      void this.convert();
    });
    this.resetButton.addEventListener('click', () => this.reset());
  }

  private setStatus(text: string, error = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }

  private baseName(name: string): string {
    return name.replace(/\.(csv|jsonl|json|zip)$/i, '');
  }

  private async readAny(name: string, buffer: ArrayBuffer): Promise<{ take: TelemetryTake; sourceId: string }> {
    if (isZip(buffer)) {
      const v4 = compressedV4BlackboxZipPipeline.detect(buffer);
      const pipeline = v4 ? compressedV4BlackboxZipPipeline : compressedV3BlackboxZipPipeline;
      return { take: await pipeline.read(buffer, name), sourceId: v4 ? 'compressed v4 ZIP + Parquet' : 'compressed v3 ZIP + Parquet' };
    }
    const text = new TextDecoder().decode(buffer);
    const pipeline = telemetryPipelines.detect(text) ?? siteTelemetryCsvV1Pipeline;
    return { take: await pipeline.read(text, name), sourceId: pipeline.descriptor.id };
  }

  private async loadFile(file: File): Promise<void> {
    try {
      this.setStatus('Reading ' + file.name + '…');
      const buffer = await file.arrayBuffer();
      const result = await this.readAny(file.name, buffer);
      this.loaded = { name: file.name, ...result };
      this.convertButton.disabled = false;
      this.download.hidden = true;
      this.download.textContent = '';
      const columnCount = Object.keys(result.take.columns).length;
      this.setStatus(`Loaded ${file.name} as ${result.sourceId}: ${result.take.n} samples, ${columnCount} columns.`);
    } catch (error) {
      this.loaded = null;
      this.convertButton.disabled = true;
      this.setStatus(error instanceof Error ? error.message : String(error), true);
    }
  }

  private async convert(): Promise<void> {
    if (!this.loaded) return;
    try {
      const kind = this.target.value;
      const pipeline = WRITERS[kind];
      if (!pipeline) throw new Error('unknown target format: ' + kind);
      const data = await pipeline.write(this.loaded.take);
      const { container } = pipeline.descriptor;
      const mime = container === 'csv' ? 'text/csv'
        : container === 'jsonl' ? 'application/x-ndjson'
          : 'application/zip';
      const extension = container === 'csv' ? '.csv'
        : container === 'jsonl' ? '.jsonl'
          : '.zip';
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
      const blob = new Blob([bytes as BlobPart], { type: mime });
      const url = URL.createObjectURL(blob);
      const name = this.baseName(this.loaded.name) + extension;
      this.download.hidden = false;
      this.download.textContent = '';
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.textContent = 'Download ' + name;
      this.download.appendChild(link);
      this.setStatus(`Converted to ${kind} (${(bytes.byteLength / 1024).toFixed(1)} kB).`);
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : String(error), true);
    }
  }

  private reset(): void {
    this.fileInput.value = '';
    this.loaded = null;
    this.convertButton.disabled = true;
    this.download.hidden = true;
    this.download.textContent = '';
    this.setStatus('No file loaded.');
  }
}

new TelemetryConverterPage().install();
