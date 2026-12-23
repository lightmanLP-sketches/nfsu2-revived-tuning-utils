// The little box that opens when a key moment's pin on a map is pressed: what happened
// there, with its buttons (watch it, open the corner).
import { esc } from '../format';
import type { ReplayMoment } from '../model';

const EDGE = 4;

const heading = (moment: ReplayMoment): string => '<b>' + moment.n + '. ' + esc(moment.title) + '</b><div class="dim">' + esc(moment.text) + '</div>';
const CLOSE = '<button data-popx>Close</button>';

function popupHtml(moments: ReplayMoment[]): string {
  const [first] = moments;
  if (moments.length === 1) return heading(first) + '<div class="row">' + (first.btn ?? '') + CLOSE + '</div>';
  return (
    '<b>' + moments.length + ' key moments here</b>' +
    moments.map((moment) => '<div class="mpitem">' + heading(moment) + '<div class="row">' + (moment.btn ?? '') + '</div></div>').join('') +
    '<div class="row">' + CLOSE + '</div>'
  );
}

/** Opens the box under a pin, or only closes the open one when no pin was pressed. */
export function openMomentPopup(card: HTMLElement, canvas: HTMLCanvasElement, pin: { x: number; y: number; moments: ReplayMoment[] } | undefined): void {
  card.querySelector('.mpop')?.remove();
  if (!pin) return;
  const box = card.ownerDocument.createElement('div');
  box.className = 'mpop';
  box.innerHTML = popupHtml(pin.moments);
  card.style.position = 'relative';
  card.appendChild(box);
  const stage = canvas.offsetParent instanceof HTMLElement && canvas.offsetParent !== card ? canvas.offsetParent : null;
  const [left, top] = [canvas.offsetLeft + (stage?.offsetLeft ?? 0), canvas.offsetTop + (stage?.offsetTop ?? 0)];
  box.style.left = Math.max(EDGE, Math.min(card.clientWidth - box.offsetWidth - EDGE, left + pin.x - box.offsetWidth / 2)) + 'px';
  box.style.top = top + pin.y + 12 + 'px';
  box.querySelector<HTMLElement>('[data-popx]')?.addEventListener('click', (event) => {
    event.stopPropagation();
    box.remove();
  });
}
