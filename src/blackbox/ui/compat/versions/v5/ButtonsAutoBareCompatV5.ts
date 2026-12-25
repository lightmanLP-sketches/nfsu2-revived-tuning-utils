import type { RecorderOptionsMigration, SavedRecorderOptions } from '../../RecorderOptionsMigration';
import { hasButtonsShowCompat } from '../ButtonsShowCompat';

/** Version 4's saved Buttons preset gains the automatic bare rule when it lacked it. */
export class ButtonsAutoBareCompatV5 implements RecorderOptionsMigration {
  readonly version = 5;
  readonly name = 'Buttons preset auto bare';

  apply(options: SavedRecorderOptions): boolean {
    if (options.bare !== false || typeof options.autoBare === 'boolean' || !hasButtonsShowCompat(options)) return false;
    options.autoBare = true;
    return true;
  }
}

export const buttonsAutoBareCompatV5 = new ButtonsAutoBareCompatV5();
