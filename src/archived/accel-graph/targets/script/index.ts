// Userscript target: panel + drag, CSP style adoption.
import cssText from '../../ui/panel.css';
import { installStyleShim } from '../../../../common/ui/csp-style-shim';
import { startAccel } from '../../ui/start';
import { startPanelDrag } from '../../ui/panel-drag';

installStyleShim();

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);

const parts = startAccel();
if (parts) startPanelDrag(parts.panel);
