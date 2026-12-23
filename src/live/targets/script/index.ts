// Separate userscript target for live telemetry. It waits for Blackbox's panel and
// then attaches the overlay to the recorder's Live button.
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { installLive } from '../../index';

loadInlineFonts();
installLive();
