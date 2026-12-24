// Canonical car-info columns: site snake_case under the `info_` prefix.
// Legacy versions wrote the same facts as dotted `info.<camelKey>` names;
// compat normalizes those on read, while current writers emit only snake_case.
const METADATA: Record<string, string> = {
  recordedAt: 'recorded_at',
  recorded_at: 'recorded_at',
  bestLap: 'best_lap',
  best_lap: 'best_lap',
};

/** One feed/car-info name segment in site snake_case. */
export function snakeCaseSegment(segment: string): string {
  return segment
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

/**
 * The canonical column for a car-info key such as `power`, `gearRatios.0`,
 * `dyno.sliders.frontSprings`, `upgrades.uniques.0` or `route.points`.
 * `recordedAt`/`bestLap` are the two take-metadata columns without `info_`.
 */
export function infoColumnName(infoKey: string): string {
  const metadata = METADATA[infoKey];
  if (metadata) return metadata;
  const parts = infoKey.split('.').filter((part) => part !== '');
  if (parts[0] === 'info') parts.shift();
  if (parts.length === 1 && METADATA[parts[0]]) return METADATA[parts[0]];
  return 'info_' + parts.map(snakeCaseSegment).join('_');
}

/**
 * Canonicalize a recorded/feed dynamic car-info column name. Accepts the
 * current `info_*` spelling and the legacy dotted `info.*` spelling; other
 * columns return null.
 */
export function canonicalInfoColumn(name: string): string | null {
  if (name.startsWith('info_')) {
    const parts = name.slice('info_'.length).split('_').filter(Boolean);
    return parts.length ? 'info_' + parts.map(snakeCaseSegment).join('_') : null;
  }
  if (name.startsWith('info.')) {
    const key = name.slice('info.'.length);
    if (!key) return null;
    if (key in METADATA) return METADATA[key];
    return infoColumnName(key);
  }
  return null;
}

export function isInfoColumn(name: string): boolean {
  return canonicalInfoColumn(name) !== null;
}
