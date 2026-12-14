// Extension target: panel + drag/minimize/fullscreen.
import { startAccel } from '../../ui/start';
import { startPanelDrag } from '../../ui/panel-drag';

const parts = startAccel();
if (parts) startPanelDrag(parts.panel);
