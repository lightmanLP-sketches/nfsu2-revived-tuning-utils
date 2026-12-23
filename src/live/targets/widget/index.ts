// Widget target for live telemetry. The build generates one full widget and one
// widget per individual part from this same entry; the split is a build/target
// concern, not a runtime one.
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { installLiveWidget } from './host';

loadInlineFonts();
installLiveWidget();
