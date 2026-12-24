// Compat facade: every supported telemetry shape, each version as its own
// adapter, with the universal read/write path into the canonical type.
import type { FormatAdapter } from './adapter';
import { v1BlackboxAdapter } from './v1-legacy-adapter';
import { v2BlackboxAdapter } from './v2-blackbox';
import { siteCsvAdapter } from './site-csv-adapter';
import { siteJsonlAdapter } from './site-jsonl-adapter';
import { v3BlackboxAdapter } from './v3-blackbox';

export * from './canonical';
export * from './adapter';
export * from '../../async/CooperativeWork';
export { v1BlackboxAdapter, v2BlackboxAdapter, v3BlackboxAdapter, siteCsvAdapter, siteJsonlAdapter };
export { V1BlackboxAdapter } from './v1-legacy-adapter';
export { V2BlackboxAdapter, EXTRA_SOURCE_V2, V2_BLACKBOX_SOURCE } from './v2-blackbox';
export { SiteCsvAdapter } from './site-csv-adapter';
export { SiteJsonlAdapter } from './site-jsonl-adapter';
export { V3BlackboxAdapter, BLACKBOX_EXTRAS_V3, V3_BLACKBOX_SOURCE } from './v3-blackbox';
export { SITE_CSV_SOURCE } from './site-csv';
export { JSONL_FIELDS } from './site-jsonl';
export { BLACKBOX_SOURCE } from './v1-blackbox';
export * from './compressed';

/** Adapters in preference order for format detection. */
export const ADAPTERS: FormatAdapter[] = [
  siteJsonlAdapter,
  siteCsvAdapter,
  v3BlackboxAdapter,
  v2BlackboxAdapter,
  v1BlackboxAdapter,
];

/** Find the adapter that recognizes the text. */
export function detectAdapter(text: string): FormatAdapter | null {
  for (const adapter of ADAPTERS) {
    if (adapter.id === 'v2-blackbox' || adapter.id === 'v1-blackbox' || adapter.id === 'v3-blackbox') continue;
    if (adapter.detect(text)) return adapter;
  }
  for (const adapter of ADAPTERS) {
    if (adapter.detect(text)) return adapter;
  }
  return null;
}

/** Convert any supported text to the site's canonical CSV export. */
export function convertText(text: string, sourceName?: string): string {
  const adapter = detectAdapter(text) ?? siteCsvAdapter;
  const take = adapter.read(text, sourceName);
  return siteCsvAdapter.write(take, 'csv');
}
