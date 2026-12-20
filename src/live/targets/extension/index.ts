// Separate extension target for live telemetry. It installs the overlay into the
// recorder panel's Live button when the Blackbox extension is present nearby.
import { loadFonts } from '../../../common/ui/fonts';
import { installLive } from '../../index';

loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((response) => response.arrayBuffer())
);

installLive();
