// Panel behaviour: buttons, the 500 ms status line and the file-name step. The
// host decides how a take is delivered and how the analyzer is opened.
import { createPanel } from './panel';
import { createRecorder, type AutoStart, type RecorderState } from '../core/recorder';

export interface BlackboxActions {
  downloadCsv(text: string, fileName: string): void;
  askFileName(suggested: string): string | null;
  openAnalyzer(csv: string, fileName: string): void;
}

export interface BlackboxUi {
  panel: HTMLElement;
  elements: ReturnType<typeof createPanel>['elements'];
  recorder: ReturnType<typeof createRecorder>;
  updatePanel(): void;
  mount(): void;
}

export function createBlackboxUi(recorder: ReturnType<typeof createRecorder>, actions: BlackboxActions, autoStart: AutoStart): BlackboxUi {
  const { panel, elements } = createPanel();
  const state: RecorderState = recorder.state;

  function updatePanel(): void {
    elements.autoCheckbox.checked = autoStart.checked;
    elements.recordButton.textContent = state.recording ? 'Stop' : 'Record';
    elements.downloadButton.disabled = !state.csv;
    elements.viewButton.disabled = !state.csv;

    // While a new take records, CSV (and View) hold the previous one: say so on
    // the button, not only in the file name.
    const holdsPreviousTake = state.recording && Boolean(state.csv);
    elements.downloadButton.textContent = holdsPreviousTake ? 'CSV (last)' : 'CSV';
    elements.downloadButton.title = holdsPreviousTake
      ? 'The previous take, recorded before this one - Stop to finish this run'
      : state.csv
        ? 'Download the take'
        : 'Record a take first';
    elements.viewButton.title = holdsPreviousTake
      ? 'View the previous take'
      : 'Open the take in the analyzer';

    panel.classList.toggle('bx-prev', holdsPreviousTake);
    panel.classList.toggle('bx-live', state.recording);

    const rowCount = state.recording ? state.rows.length : state.lastRowCount;
    const durationMs = state.recording
      ? performance.now() - state.startedAt
      : state.lastDurationMs;
    const durationSeconds = durationMs / 1000;
    const rate = durationSeconds > 0.5 ? Math.round(rowCount / durationSeconds) : 0;

    elements.stats.textContent = state.feedReady
      ? rowCount.toLocaleString() +
        ' rows · ' +
        durationSeconds.toFixed(1) +
        ' s' +
        (rate ? ' · ' + rate + ' Hz' : '') +
        (!state.recording && state.csv ? ' · CSV ready' : '')
      : 'no feed';

    const message = state.latestMessage;
    elements.car.textContent =
      message && message.car
        ? message.carModel +
          ' · gear ' +
          message.gear +
          ' · ' +
          Math.round(message.rpm) +
          ' rpm · ' +
          Math.round(message.speed * 3.6) +
          ' km/h'
        : '';
  }

  elements.autoCheckbox.addEventListener('change', () => {
    autoStart.checked = elements.autoCheckbox.checked;
  });

  elements.recordButton.addEventListener('click', () => {
    if (state.recording) recorder.stop();
    else recorder.start();
    updatePanel();
  });

  elements.downloadButton.addEventListener('click', () => {
    if (!state.csv) return;
    const suggested = recorder.outputFileName().replace(/\.csv$/i, '');
    const entered = actions.askFileName(suggested);
    if (entered === null) return;
    const safeName = entered.trim()
      .replace(/\.csv$/i, '')
      .replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-')
      .replace(/[. ]+$/g, '')
      .trim();
    if (!safeName) {
      window.alert('Please enter a valid file name.');
      return;
    }
    actions.downloadCsv(state.csv, safeName + '.csv');
  });

  // The userscript and widget builds cannot load the extension's analyzer page
  // (CSP rules out the iframe, and a widget has no iframes at all), so they
  // render the analyzer themselves and hand the take over here.
  elements.viewButton.addEventListener('click', () => {
    if (state.csv) actions.openAnalyzer(state.csv, recorder.outputFileName());
  });

  recorder.onChange.push(updatePanel);

  function mount(): void {
    (document.body || document.documentElement).appendChild(panel);
    setInterval(updatePanel, 500);
    updatePanel();
  }

  return { panel, elements, recorder, updatePanel, mount };
}
