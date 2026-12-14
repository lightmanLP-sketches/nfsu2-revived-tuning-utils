// Extension target: panel, drag/minimize, iframe analyzer viewer.
import { startBlackbox } from '../../ui/start';
import { installBlackboxPanelDrag } from '../../ui/panel-drag';
import { createExtensionViewer } from './viewer';

function downloadCsv(text: string, fileName: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  (document.body || document.documentElement).appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

let viewer: ReturnType<typeof createExtensionViewer> | null = null;

const ui = startBlackbox({
  downloadCsv,
  askFileName: (suggested) => window.prompt('Enter a file name for the CSV:', suggested),
  openAnalyzer: () => viewer?.open(),
});

if (ui) {
  installBlackboxPanelDrag(ui.panel);
  viewer = createExtensionViewer(ui.panel, () => ({
    csv: ui.recorder.state.csv,
    name: ui.recorder.outputFileName(),
  }));
}
