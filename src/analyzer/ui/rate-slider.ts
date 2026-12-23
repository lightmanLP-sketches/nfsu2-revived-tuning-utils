// The speed slider of Replay and of the corner player: 0.1× to 8× on a logarithmic
// scale. It snaps to 1×, and a double click goes back to it.
const SLOWEST_LOG = -1;
const FASTEST_LOG = 0.903;
const MARKS = [0.25, 0.5, 1, 2, 4];
const SNAP = 0.035;

const rateText = (rate: number): string => (rate >= 1 ? Math.round(rate * 10) / 10 : Math.round(rate * 100) / 100) + '×';
const rateAt = (position: number): number =>
  Math.abs(position) < SNAP ? 1 : Math.round(Math.pow(10, position) * 100) / 100;

/** The slider's HTML; `id` names it on the page and `what` says what it speeds up. */
export function rateSliderHtml(id: string, rate: number, what: string): string {
  const marks = MARKS.map((mark) => {
    const left = ((Math.log10(mark) - SLOWEST_LOG) / (FASTEST_LOG - SLOWEST_LOG)) * 100;
    return '<i style="left:' + left + '%"' + (mark === 1 ? ' class="one"' : '') + '></i>';
  });
  return (
    '<label class="rateset" title="' + what + ' speed: drag it; it snaps to 1×. Double-click for 1×.">Speed <span class="ratewrap"><input type="range" id="' + id +
    '" min="' + SLOWEST_LOG + '" max="' + FASTEST_LOG + '" step="0.005" value="' + Math.log10(rate || 1) + '" aria-label="' + what +
    ' speed"><span class="ratemarks">' + marks.join('') + '</span></span><b data-rate-of="' + id + '">' + rateText(rate || 1) + '</b></label>'
  );
}

/** Wires a slider made by rateSliderHtml inside `root`. */
export function bindRateSlider(root: ParentNode, id: string, onRate: (rate: number) => void): void {
  const slider = root.querySelector<HTMLInputElement>('#' + id);
  const shown = root.querySelector<HTMLElement>('[data-rate-of="' + id + '"]');
  if (!slider) return;
  const take = (rate: number): void => {
    if (rate === 1) slider.value = '0';
    if (shown) shown.textContent = rateText(rate);
    onRate(rate);
  };
  slider.oninput = (event) => {
    event.stopPropagation();
    take(rateAt(Number(slider.value)));
  };
  slider.ondblclick = () => take(1);
}
