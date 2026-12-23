// Separate extension target for live telemetry. It installs the overlay into the
// recorder panel's Live button when the Blackbox extension is present nearby.
import { loadFonts } from '../../../common/ui/fonts';
import { hostBackend } from '../../../common/storage/backends';
import { LIVE_KEYS } from '../../../common/storage/keys';
import { settingsStorage } from '../../../common/storage/SettingsStorage';
import { installLive } from '../../index';

loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((response) => response.arrayBuffer())
);

// Settings of older releases, kept on the page, come through the recorder (settings-exchange.ts).
void settingsStorage.open(LIVE_KEYS, hostBackend(), null).then(() => installLive());
