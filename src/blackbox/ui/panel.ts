// The Blackbox recorder panel: markup and a keyboard guard. No recording logic.
export interface PanelElements {
  recordButton: HTMLButtonElement;
  downloadButton: HTMLButtonElement;
  downloadLabel: HTMLSpanElement;
  viewButton: HTMLButtonElement;
  liveButton: HTMLButtonElement;
  autoRadios: HTMLInputElement[];
  stopCheckbox: HTMLInputElement;
  stopSeconds: HTMLInputElement;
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
      <button type="button" class="bx-dl" tabindex="-1" disabled><span class="bx-dl-text">Save</span><span class="bx-dl-reserve" aria-hidden="true">Save (last)</span></button>
      <button type="button" class="bx-view" tabindex="-1" disabled title="Open the take in the analyzer">View</button>
      <button type="button" class="bx-livebtn" tabindex="-1" title="Live telemetry overlay"><span translate="no">Live</span></button>
    </div>
    <div class="bx-auto" title="Start recording when the car moves off: once (the next drive only), or always">
      <span class="bx-auto-label">start<br>on move</span>
      <span class="bx-auto-opts" role="radiogroup" aria-label="Start when the car moves">
        <label class="bx-auto-opt"><input type="radio" class="bx-auto-radio" name="bx-auto-start" value="off" tabindex="-1" checked> off</label>
        <label class="bx-auto-opt"><input type="radio" class="bx-auto-radio" name="bx-auto-start" value="once" tabindex="-1"> once</label>
        <label class="bx-auto-opt"><input type="radio" class="bx-auto-radio" name="bx-auto-start" value="always" tabindex="-1"> always</label>
      </span>
    </div>
    <label class="bx-auto bx-stop-row" title="Ends the take after some seconds without throttle, then asks if you want to save it"><input type="checkbox" class="bx-stop-cb" tabindex="-1"> <span class="bx-stop-controls"><span class="bx-stop-text">stop after</span> <input type="number" class="bx-stop-sec" min="1" max="60" step="1" value="5" tabindex="-1" aria-label="Seconds off throttle"> <span class="bx-stop-unit">s off throttle</span></span></label>
    <div class="bx-stats bx-nofeed">no feed</div>
    <div class="bx-car"></div>
    <div class="bx-grip" title="Resize"></div>
  `;

    const elements: PanelElements = {
      recordButton: panel.querySelector('.bx-rec') as HTMLButtonElement,
      downloadButton: panel.querySelector('.bx-dl') as HTMLButtonElement,
      downloadLabel: panel.querySelector('.bx-dl-text') as HTMLSpanElement,
      viewButton: panel.querySelector('.bx-view') as HTMLButtonElement,
      liveButton: panel.querySelector('.bx-livebtn') as HTMLButtonElement,
      autoRadios: Array.from(panel.querySelectorAll<HTMLInputElement>('.bx-auto-radio')),
      stopCheckbox: panel.querySelector('.bx-stop-cb') as HTMLInputElement,
      stopSeconds: panel.querySelector('.bx-stop-sec') as HTMLInputElement,
      stats: panel.querySelector('.bx-stats') as HTMLElement,
      car: panel.querySelector('.bx-car') as HTMLElement,
    };

    // The panel must not take keyboard focus: the game listens on the page, so a
    // focused button would swallow Space / arrows and break driving.
    [elements.recordButton, elements.downloadButton, elements.viewButton, elements.liveButton, elements.stopCheckbox, elements.stopSeconds, ...elements.autoRadios]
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
