// Standalone telemetry converter page: read any supported compat format into
// the canonical take, then write any supported target format.
import {
  detectAdapter,
  isZip,
  jsonlHeader,
  readZip,
  siteCsvAdapter,
  siteJsonlAdapter,
  v1BlackboxAdapter,
  v2BlackboxAdapter,
  v3BlackboxAdapter,
  writeZip,
  type CanonicalTake,
  type FormatAdapter,
} from '../common/telemetry/compat';

interface LoadedTake {
  name: string;
  take: CanonicalTake;
  sourceId: string;
}

interface TargetSpec {
  adapter: FormatAdapter;
  encoding: 'csv' | 'jsonl';
}

const WRITERS: Record<string, TargetSpec> = {
  'site-csv': { adapter: siteCsvAdapter, encoding: 'csv' },
  'site-jsonl': { adapter: siteJsonlAdapter, encoding: 'jsonl' },
  'v1-csv': { adapter: v1BlackboxAdapter, encoding: 'csv' },
  'v1-jsonl': { adapter: v1BlackboxAdapter, encoding: 'jsonl' },
  'v2-csv': { adapter: v2BlackboxAdapter, encoding: 'csv' },
  'v2-jsonl': { adapter: v2BlackboxAdapter, encoding: 'jsonl' },
  'v3-csv': { adapter: v3BlackboxAdapter, encoding: 'csv' },
  'v3-jsonl': { adapter: v3BlackboxAdapter, encoding: 'jsonl' },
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
    this.convertButton.addEventListener('click', () => this.convert());
    this.resetButton.addEventListener('click', () => this.reset());
  }

  private setStatus(text: string, error = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }

  private baseName(name: string): string {
    return name.replace(/\.(csv|jsonl|json|zip)$/i, '');
  }

  private async readAny(name: string, buffer: ArrayBuffer): Promise<{ take: CanonicalTake; sourceId: string }> {
    if (isZip(buffer)) {
      return { take: await readZip(buffer), sourceId: 'compressed (ZIP + Parquet)' };
    }
    const text = new TextDecoder().decode(buffer);
    const adapter = detectAdapter(text) ?? (jsonlHeader(text) ? siteJsonlAdapter : siteCsvAdapter);
    return { take: adapter.read(text, name), sourceId: adapter.id };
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

  private convert(): void {
    if (!this.loaded) return;
    try {
      const kind = this.target.value;
      const take = this.loaded.take;
      let data: string | Uint8Array;
      let mime: string;
      let extension: string;
      const spec = WRITERS[kind];
      if (spec) {
        data = spec.adapter.write(take, spec.encoding);
        mime = spec.encoding === 'csv' ? 'text/csv' : 'application/x-ndjson';
        extension = spec.encoding === 'csv' ? '.csv' : '.jsonl';
      } else if (kind === 'zip') {
        data = writeZip(take);
        mime = 'application/zip';
        extension = '.zip';
      } else {
        throw new Error('unknown target format: ' + kind);
      }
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
