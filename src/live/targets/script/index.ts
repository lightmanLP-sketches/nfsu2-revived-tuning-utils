// Separate userscript target for live telemetry. It attaches to Blackbox's panel when
// present, or runs standalone with its own host and settings button.
import cssText from '../../../common/ui/panel.css';
import { installStyleShim } from '../../../common/ui/csp-style-shim';
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { installLive } from '../../index';

installStyleShim();
loadInlineFonts();

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM. Standalone live must
// carry its own panel styles because Blackbox is not there to inject them.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);

installLive();
