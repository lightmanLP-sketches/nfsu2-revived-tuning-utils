// Separate userscript target for live telemetry. It waits for Blackbox's panel and
// then attaches the overlay to the recorder's Live button.
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { hostBackend } from '../../../common/storage/backends';
import { LIVE_KEYS } from '../../../common/storage/keys';
import { settingsStorage } from '../../../common/storage/SettingsStorage';
import { installLive } from '../../index';

loadInlineFonts();
// Settings of older releases, kept on the page, come through the recorder (settings-exchange.ts).
void settingsStorage.open(LIVE_KEYS, hostBackend(), null).then(() => installLive());
