// Standalone telemetry converter page: all reads and writes go through the
// container/format/pipeline registry; no ad-hoc parsing in the page.
import {
  compressedV3BlackboxZipPipeline,
  compressedV4BlackboxZipPipeline,
  isZip,
  telemetryRecorderCsvV1Pipeline,
  telemetryPipelines,
  type TelemetryPipeline,
  type TelemetryTake,
} from '@nfsu2/common/telemetry/compat/index';
import { translatePage } from '@nfsu2/common/i18n/web-page';
import { ExportCatalog, type FormatOption } from './ExportCatalog';

interface LoadedTake {
  name: string;
  take: TelemetryTake;
  sourceId: string;
}

const MIME_BY_CONTAINER: Record<string, string> = {
  csv: 'text/csv',
  jsonl: 'application/x-ndjson',
  json: 'application/json',
  zip: 'application/zip',
};

const EXTENSION_BY_CONTAINER: Record<string, string> = {
  csv: '.csv',
  jsonl: '.jsonl',
  json: '.json',
  zip: '.zip',
};

class TelemetryConverterPage {
  private readonly fileInput = document.getElementById('file') as HTMLInputElement;
  private readonly dropZone = document.getElementById('drop') as HTMLElement;
  private readonly containerSelect = document.getElementById('container') as HTMLSelectElement;
  private readonly formatSelect = document.getElementById('format') as HTMLSelectElement;
  private readonly convertButton = document.getElementById('convert') as HTMLButtonElement;
  private readonly resetButton = document.getElementById('reset') as HTMLButtonElement;
  private readonly status = document.getElementById('status') as HTMLElement;
  private readonly download = document.getElementById('download') as HTMLElement;
  private readonly catalog = new ExportCatalog(telemetryPipelines.pipelines);
  private loaded: LoadedTake | null = null;

  install(): void {
    this.populateContainers();
    this.populateFormats('v3-blackbox@3');
    this.containerSelect.addEventListener('change', () => this.populateFormats());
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

  private populateContainers(): void {
    this.containerSelect.textContent = '';
    for (const container of this.catalog.containers()) {
      const option = document.createElement('option');
      option.value = container;
      option.textContent = this.catalog.containerLabel(container);
      this.containerSelect.appendChild(option);
    }
    this.containerSelect.value = this.catalog.containers().includes('csv')
      ? 'csv'
      : this.catalog.containers()[0] ?? '';
  }

  private populateFormats(preferredKey?: string): void {
    const container = this.containerSelect.value;
    const previousKey = preferredKey ?? this.formatSelect.value;
    const options = this.catalog.formatOptions(container);
    this.formatSelect.textContent = '';
    for (const item of options) this.formatSelect.appendChild(this.formatOption(item));
    const selected = options.some((item) => item.key === previousKey)
      ? previousKey
      : options[0]?.key ?? '';
    this.formatSelect.value = selected;
  }

  private formatOption(item: FormatOption): HTMLOptionElement {
    const option = document.createElement('option');
    option.value = item.key;
    option.textContent = item.label;
    return option;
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
    const pipeline = telemetryPipelines.detect(text) ?? telemetryRecorderCsvV1Pipeline;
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

  private selectedPipeline(): TelemetryPipeline {
    const container = this.containerSelect.value;
    const format = this.formatSelect.value;
    const pipeline = this.catalog.find(container, format);
    if (!pipeline) throw new Error('unknown target format: ' + container + ' / ' + format);
    return pipeline;
  }

  private async convert(): Promise<void> {
    if (!this.loaded) return;
    try {
      const pipeline = this.selectedPipeline();
      const data = await pipeline.write(this.loaded.take);
      const { container, label } = pipeline.descriptor;
      const mime = MIME_BY_CONTAINER[container] ?? 'application/octet-stream';
      const extension = EXTENSION_BY_CONTAINER[container] ?? '.' + container;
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
      this.setStatus(`Converted to ${label} (${(bytes.byteLength / 1024).toFixed(1)} kB).`);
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

translatePage();
new TelemetryConverterPage().install();
