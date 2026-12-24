// Separate userscript target for live telemetry. It attaches to Blackbox's panel when
// present, or runs standalone with its own host and settings button.
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { installLive } from '../../index';

loadInlineFonts();
installLive();
