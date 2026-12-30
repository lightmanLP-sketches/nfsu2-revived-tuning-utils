// Widget target for live telemetry. The build generates one full widget and one
// widget per individual part from this same entry; the split is a build/target
// concern, not a runtime one.
import PACKED_LOCALES from 'virtual:locales';
import { packedMessages } from '@nfsu2/common/i18n/packed';
import { followSiteLanguage } from '@nfsu2/common/i18n/widget-language';
import { widgetApi } from '@nfsu2/common/widget-api';
import { loadInlineFonts } from '@nfsu2/common/ui/fonts-inline';
import { installLiveWidget } from './host';

loadInlineFonts();
const language = followSiteLanguage(widgetApi(), packedMessages(PACKED_LOCALES));
installLiveWidget(language);
