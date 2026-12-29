// Controls live in the recorder's Live button (or standalone host): enable, settings, lock.
import type { CommonApi } from '@nfsu2/common/bridge/PageBridge';
import type { LiveHostControls } from './types';

export const LOCK_SVG = (locked: boolean): string =>
  `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/><path d="${locked ? 'M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7' : 'M5.2 7V5.2a2.8 2.8 0 0 1 5.5-.8'}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;

export function createLiveButton(button: HTMLElement, common: CommonApi | null, hasSettings: boolean): LiveHostControls {
  const group = document.createElement('div');
  group.className = 'bx-livegrp';
  button.replaceWith(group);
  group.appendChild(button);
  group.insertAdjacentHTML(
    'beforeend',
    `<span class="bx-liveicons">${hasSettings ? '<button type="button" class="bx-livemini" data-l="set" tabindex="-1" title="Settings">⚙</button>' : ''}<button type="button" class="bx-livemini" data-l="lock" tabindex="-1"></button></span>`,
  );
  const setBtn = group.querySelector<HTMLButtonElement>('[data-l="set"]');
  const lockBtn = group.querySelector<HTMLButtonElement>('[data-l="lock"]') as HTMLButtonElement;
  group.querySelectorAll<HTMLButtonElement>('.bx-livemini').forEach((element) => {
    element.addEventListener('mousedown', (event) => event.preventDefault());
  });
  const tint = (): void => {
    const color = getComputedStyle(button).color;
    group.querySelectorAll<HTMLElement>('.bx-livemini:not(.on)').forEach((element) => {
      element.style.color = color;
    });
  };
  for (const type of ['pointerover', 'pointerout'] as const) {
    group.addEventListener(type, () => {
      requestAnimationFrame(tint);
      setTimeout(tint, 220);
    });
  }
  const lockKeyName = (): string => {
    const key = common?.get<string>('hotkey');
    return 'Shift+' + (key ? key.replace(/^Key|^Digit/, '') : 'L');
  };
  return { grp: group, setBtn, lockBtn, tint, lockKeyName };
}
