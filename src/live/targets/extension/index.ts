// Separate extension target for live telemetry. It attaches to the recorder panel's Live
// button when Blackbox is present, or creates its own host and settings button when absent.
import { messageFiles } from '@nfsu2/common/i18n/files';
import { loadFonts } from '@nfsu2/common/ui/fonts';
import { installLive } from '../../index';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';

loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((response) => response.arrayBuffer())
);

installLive(extensionHostBackend(), messageFiles((path) => chrome.runtime.getURL(path)));
