// The Blackbox recorder panel: markup and a keyboard guard. No recording logic.
export interface PanelElements {
  recordButton: HTMLButtonElement;
  downloadButton: HTMLButtonElement;
  viewButton: HTMLButtonElement;
  liveButton: HTMLButtonElement;
  autoSelect: HTMLSelectElement;
  stopCheckbox: HTMLInputElement;
  stats: HTMLElement;
  car: HTMLElement;
}

export class BlackboxPanel {
  readonly panel: HTMLElement;
  readonly elements: PanelElements;

  constructor() {
    const panel = document.createElement('div');
    panel.id = 'nfsu2-blackbox';
    panel.innerHTML = `
    <div class="bx-head">
      <span class="bx-dot"></span>
      <span class="bx-title">BLACKBOX</span>
    </div>
    <div class="bx-row">
      <button type="button" class="bx-rec" tabindex="-1">Record</button>
      <button type="button" class="bx-dl" tabindex="-1" disabled>CSV</button>
      <button type="button" class="bx-view" tabindex="-1" disabled title="Open the take in the analyzer">View</button>
      <button type="button" class="bx-livebtn" tabindex="-1" title="Live telemetry overlay">Live</button>
    </div>
    <label class="bx-auto" title="Start recording when the car moves off: once (the next drive only), or every time">start when the car moves <select class="bx-auto-sel" tabindex="-1"><option value="off">off</option><option value="once">once</option><option value="always">every time</option></select></label>
    <label class="bx-auto" title="Ends the take after some seconds without throttle, then asks if you want to save it"><input type="checkbox" class="bx-stop-cb" tabindex="-1"> <span class="bx-stop-text">stop after 5 s off throttle</span></label>
    <div class="bx-stats">no feed</div>
    <div class="bx-car"></div>
  `;

    const elements: PanelElements = {
      recordButton: panel.querySelector('.bx-rec') as HTMLButtonElement,
      downloadButton: panel.querySelector('.bx-dl') as HTMLButtonElement,
      viewButton: panel.querySelector('.bx-view') as HTMLButtonElement,
      liveButton: panel.querySelector('.bx-livebtn') as HTMLButtonElement,
      autoSelect: panel.querySelector('.bx-auto-sel') as HTMLSelectElement,
      stopCheckbox: panel.querySelector('.bx-stop-cb') as HTMLInputElement,
      stats: panel.querySelector('.bx-stats') as HTMLElement,
      car: panel.querySelector('.bx-car') as HTMLElement,
    };

    // The panel must not take keyboard focus: the game listens on the page, so a
    // focused button would swallow Space / arrows and break driving.
    [elements.recordButton, elements.downloadButton, elements.viewButton, elements.liveButton, elements.stopCheckbox]
      .forEach((element) => this.keepKeyboardOnGame(element));

    this.panel = panel;
    this.elements = elements;
  }

  private keepKeyboardOnGame(element: HTMLElement): void {
    element.tabIndex = -1;
    element.addEventListener('focus', () => element.blur());
    element.addEventListener('click', () => element.blur());
  }
}

export function createPanel(): BlackboxPanel {
  return new BlackboxPanel();
}
