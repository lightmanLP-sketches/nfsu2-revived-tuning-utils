// Separate userscript target for live telemetry. It attaches to Blackbox's panel when
// present, or runs standalone with its own host and settings button.
import PACKED_LOCALES from 'virtual:locales';
import { packedMessages } from '@nfsu2/common/i18n/packed';
import cssText from '@nfsu2/common/ui/panel.css';
import { installStyleShim } from '@nfsu2/common/ui/csp-style-shim';
import { loadInlineFonts } from '@nfsu2/common/ui/fonts-inline';
import { installProfiler } from '@nfsu2/common/diag/ProfilerMonitor';
import { installLive } from '../../index';
import { userscriptHostBackend } from '@nfsu2/common/storage/host/userscript';

installStyleShim();
loadInlineFonts();
if (__PROFILE__) installProfiler('live');

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM. Standalone live must
// carry its own panel styles because Blackbox is not there to inject them.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);

installLive(userscriptHostBackend(), packedMessages(PACKED_LOCALES));
