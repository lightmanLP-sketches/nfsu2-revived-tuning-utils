// The accel panel: three cells, updated from the meter. No feed logic.
export const PANEL_ID = 'nfsu2-accel';

export function createAccelPanel() {
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.dataset.panel = 'accel';
  panel.title = 'accel vector (x forward, y left, z up), m/s²';

  function cell(label: string): string {
    return '<div class="na-cell"><span class="na-val na-' + label + '">--</span>' +
      '<span class="na-lbl">' + label + '</span></div>';
  }

  panel.innerHTML =
    '<div class="na-head" data-panel-head>accel · m/s²</div>' +
    '<div class="na-row">' + cell('x') + cell('y') + cell('z') + '</div>';

  return {
    panel,
    xEl: panel.querySelector('.na-x') as HTMLElement,
    yEl: panel.querySelector('.na-y') as HTMLElement,
    zEl: panel.querySelector('.na-z') as HTMLElement,
  };
}

function fmt(v: number): string {
  return (v >= 0 ? '+' : '') + v.toFixed(1);
}

export function renderAccel(
  panel: HTMLElement,
  meter: ReturnType<typeof import('../core/meter').createMeter>,
  elements: { xEl: HTMLElement; yEl: HTMLElement; zEl: HTMLElement }
): void {
  const { show, idle, values } = meter.read();
  if (show) {
    elements.xEl.textContent = fmt(values[0]);
    elements.yEl.textContent = fmt(values[1]);
    elements.zEl.textContent = fmt(values[2]);
  } else {
    elements.xEl.textContent = '--';
    elements.yEl.textContent = '--';
    elements.zEl.textContent = '--';
  }
  panel.classList.toggle('na-idle', !show || idle);
}
