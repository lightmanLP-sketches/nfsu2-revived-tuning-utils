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
} from '../common/telemetry/compat';

const fileInput = document.getElementById('file') as HTMLInputElement;
const drop = document.getElementById('drop') as HTMLElement;
const target = document.getElementById('target') as HTMLSelectElement;
const convertButton = document.getElementById('convert') as HTMLButtonElement;
const resetButton = document.getElementById('reset') as HTMLButtonElement;
const status = document.getElementById('status') as HTMLElement;
const download = document.getElementById('download') as HTMLElement;

let loaded: { name: string; take: CanonicalTake; sourceId: string } | null = null;

function setStatus(text: string, error = false): void {
  status.textContent = text;
  status.classList.toggle('error', error);
}

function baseName(name: string): string {
  return name.replace(/\.(csv|jsonl|json|zip)$/i, '');
}

async function readAny(name: string, buffer: ArrayBuffer): Promise<{ take: CanonicalTake; sourceId: string }> {
  if (isZip(buffer)) {
    return { take: await readZip(buffer), sourceId: 'compressed (ZIP + Parquet)' };
  }
  const text = new TextDecoder().decode(buffer);
  const adapter = detectAdapter(text) ?? (jsonlHeader(text) ? siteJsonlAdapter : siteCsvAdapter);
  const take = adapter.read(text, name);
  return { take, sourceId: adapter.id };
}

async function loadFile(file: File): Promise<void> {
  try {
    setStatus('Reading ' + file.name + '…');
    const buffer = await file.arrayBuffer();
    const result = await readAny(file.name, buffer);
    loaded = { name: file.name, ...result };
    convertButton.disabled = false;
    download.hidden = true;
    download.textContent = '';
    setStatus('Loaded ' + file.name + ' as ' + result.sourceId + ': ' + result.take.n + ' samples, ' + Object.keys(result.take.columns).length + ' columns.');
  } catch (error) {
    loaded = null;
    convertButton.disabled = true;
    setStatus(error instanceof Error ? error.message : String(error), true);
  }
}

function convert(): void {
  if (!loaded) return;
  try {
    const kind = target.value;
    const take = loaded.take;
    let data: string | Uint8Array;
    let mime = 'text/plain';
    let ext = '.txt';
    const writers: Record<string, { adapter: typeof siteCsvAdapter; encoding: 'csv' | 'jsonl' }> = {
      'site-csv': { adapter: siteCsvAdapter, encoding: 'csv' },
      'site-jsonl': { adapter: siteJsonlAdapter, encoding: 'jsonl' },
      'v1-csv': { adapter: v1BlackboxAdapter, encoding: 'csv' },
      'v1-jsonl': { adapter: v1BlackboxAdapter, encoding: 'jsonl' },
      'v2-csv': { adapter: v2BlackboxAdapter, encoding: 'csv' },
      'v2-jsonl': { adapter: v2BlackboxAdapter, encoding: 'jsonl' },
      'v3-csv': { adapter: v3BlackboxAdapter, encoding: 'csv' },
      'v3-jsonl': { adapter: v3BlackboxAdapter, encoding: 'jsonl' },
    };
    const spec = writers[kind];
    if (spec) {
      data = spec.adapter.write(take, spec.encoding);
      mime = spec.encoding === 'csv' ? 'text/csv' : 'application/x-ndjson';
      ext = spec.encoding === 'csv' ? '.csv' : '.jsonl';
    } else if (kind === 'zip') {
      data = writeZip(take);
      mime = 'application/zip';
      ext = '.zip';
    } else {
      throw new Error('unknown target format: ' + kind);
    }
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const blob = new Blob([bytes as any], { type: mime });
    const url = URL.createObjectURL(blob);
    const name = baseName(loaded.name) + ext;
    download.hidden = false;
    download.textContent = '';
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.textContent = 'Download ' + name;
    download.appendChild(link);
    setStatus('Converted to ' + kind + ' (' + (bytes.byteLength / 1024).toFixed(1) + ' kB).');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), true);
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void loadFile(file);
});

for (const event of ['dragenter', 'dragover']) {
  drop.addEventListener(event, (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
}
for (const event of ['dragleave', 'drop']) {
  drop.addEventListener(event, (e) => {
    e.preventDefault();
    drop.classList.remove('over');
  });
}
drop.addEventListener('drop', (e) => {
  const file = (e as DragEvent).dataTransfer?.files?.[0];
  if (file) void loadFile(file);
});

convertButton.addEventListener('click', convert);
resetButton.addEventListener('click', () => {
  fileInput.value = '';
  loaded = null;
  convertButton.disabled = true;
  download.hidden = true;
  download.textContent = '';
  setStatus('No file loaded.');
});
