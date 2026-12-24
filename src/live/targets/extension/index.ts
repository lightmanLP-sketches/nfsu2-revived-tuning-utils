// Separate extension target for live telemetry. It attaches to the recorder panel's Live
// button when Blackbox is present, or creates its own host and settings button when absent.
import { loadFonts } from '../../../common/ui/fonts';
import { installLive } from '../../index';

loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((response) => response.arrayBuffer())
);

installLive();
