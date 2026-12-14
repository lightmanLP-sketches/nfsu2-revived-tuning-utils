// The Blackbox panel: markup and the small keyboard guard. No recording logic.
export function createPanel() {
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
    </div>
    <label class="bx-auto"><input type="checkbox" class="bx-auto-cb" tabindex="-1"> start when the car moves</label>
    <div class="bx-stats">no feed</div>
    <div class="bx-car"></div>
    <div class="bx-hint">car fields only, every message, nothing derived</div>
  `;

  const elements = {
    recordButton: panel.querySelector('.bx-rec') as HTMLButtonElement,
    downloadButton: panel.querySelector('.bx-dl') as HTMLButtonElement,
    viewButton: panel.querySelector('.bx-view') as HTMLButtonElement,
    autoCheckbox: panel.querySelector('.bx-auto-cb') as HTMLInputElement,
    stats: panel.querySelector('.bx-stats') as HTMLElement,
    car: panel.querySelector('.bx-car') as HTMLElement,
  };

  // The panel must not take keyboard focus: the game listens on the page, so a
  // focused button would swallow Space / arrows and break driving.
  function keepKeyboardOnGame(element: HTMLElement): void {
    element.tabIndex = -1;
    element.addEventListener('focus', () => element.blur());
    element.addEventListener('click', () => element.blur());
  }
  [
    elements.recordButton,
    elements.downloadButton,
    elements.viewButton,
    elements.autoCheckbox,
  ].forEach(keepKeyboardOnGame);

  return { panel, elements };
}
