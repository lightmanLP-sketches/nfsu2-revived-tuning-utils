// The Keys section of the recorder's menu: the record key and the save-best-lap
// key. Press a button, then any key; Backspace turns a key off.
import type { SettingsContext, MenuClassNames } from './contracts';
import { keyName, say } from './util';

export class KeysSection {
  private capture = '';

  constructor(private readonly ctx: SettingsContext) {}

  html(classes: MenuClassNames, noLive: boolean): string {
    const { store } = this.ctx;
    return `<details class="${classes.sec} bxc-keys" data-csec="keys"${store.sec.keys ? ' open' : ''}><summary class="${classes.sum}">Keys</summary>
        <div class="${classes.line} bxc-key">Record / stop <button type="button" data-ca="key-hotkey"></button></div>
        <div class="${classes.line} bxc-key">Save a new best lap <button type="button" data-ca="key-saveKey"></button></div>
        <div class="${classes.note}">Press a button, then any key; Backspace turns the key off. Shift + the record key locks and unlocks the recorder${noLive ? '' : ' and the live overlay'} (Shift+L when the record key is off). The save key saves the newest best lap waiting on the recorder as a CSV.</div></details>`;
  }

  refresh(element: HTMLElement): void {
    const recordButton = element.querySelector<HTMLButtonElement>('[data-ca="key-hotkey"]');
    if (recordButton) recordButton.textContent = this.capture === 'hotkey' ? 'press a key…' : keyName(this.ctx.store.hotkey);
    const saveButton = element.querySelector<HTMLButtonElement>('[data-ca="key-saveKey"]');
    if (saveButton) saveButton.textContent = this.capture === 'saveKey' ? 'press a key…' : keyName(this.ctx.store.saveKey);
  }

  installKeyboardCapture(): void {
    window.addEventListener('keydown', (event) => {
      if (!this.capture) return;
      if (/^(Shift|Control|Alt|Meta)/.test(event.code)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const other = this.capture === 'hotkey' ? 'saveKey' : 'hotkey';
      if (event.code === 'Backspace' || event.code === 'Delete') this.ctx.store[this.capture] = '';
      else if (event.code === this.ctx.store[other] && event.code) say('THAT KEY IS TAKEN');
      else if (event.code !== 'Escape') this.ctx.store[this.capture] = event.code;
      this.capture = '';
      this.ctx.changed();
    }, true);
  }

  /** Stop waiting for a key (Reload BLACKBOX). */
  reset(): void {
    this.capture = '';
  }

  /** 'changed' when the button was a key button, else ''. */
  click(button: HTMLButtonElement): string {
    const action = button.dataset.ca;
    if (action !== 'key-hotkey' && action !== 'key-saveKey') return '';
    const wanted = action.slice(4);
    this.capture = this.capture === wanted ? '' : wanted;
    return 'changed';
  }
}
