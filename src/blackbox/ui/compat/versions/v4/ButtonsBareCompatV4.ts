import type { RecorderOptionsMigration, SavedRecorderOptions } from '../../RecorderOptionsMigration';
import { hasButtonsShowCompat } from '../ButtonsShowCompat';

/**
 * Version 3's Buttons preset forced bare true unconditionally. The preset now
 * owns the automatic 3-vs-4 button rule via autoBare; old preset saves move to
 * that rule, while an explicit manual bare stays manual.
 */
export class ButtonsBareCompatV4 implements RecorderOptionsMigration {
  readonly version = 4;
  readonly name = 'Buttons preset bare layout';

  apply(options: SavedRecorderOptions): boolean {
    if (options.bare !== true || !hasButtonsShowCompat(options)) return false;
    options.bare = false;
    options.autoBare = true;
    return true;
  }
}

export const buttonsBareCompatV4 = new ButtonsBareCompatV4();
