// One versioned migration of saved recorder options. The saved options carry the
// last applied version (`v`), so each step runs once and in version order.
export type SavedRecorderOptions = Record<string, unknown>;

export interface RecorderOptionsMigration {
  readonly version: number;
  readonly name: string;
  /** Rewrites the saved options in place; true when the step changed anything. */
  apply(options: SavedRecorderOptions): boolean;
}
