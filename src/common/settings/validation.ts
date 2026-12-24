// Shared validation primitives for settings arriving from old releases, files
// or other tabs. Tool-specific schemas stay with their owners.
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const isNumberInRange = (value: unknown, minimum: number, maximum: number): value is number =>
  isFiniteNumber(value) && value >= minimum && value <= maximum;

/** Plain text accepted from analyzer share files and settings imports. */
export const SAFE_SETTING_TEXT = /^[\w .#:,%-]{0,64}$/;
