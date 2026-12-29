// Once a day, a minute after the page loads: checks whether saved delta times are
// getting big. Above 500 MB it offers to clear them (or not to check again).
import { pageTranslator } from '@nfsu2/common/i18n/PageTranslator';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import type { SettingsContext } from './contracts';
import { sizeText } from './util';

const SIZE_KEY = 'nfsu2-blackbox-sizecheck';

export class SizeCheckScheduler {
  constructor(private readonly ctx: SettingsContext) {}

  install(): void {
    let dev: { limit?: number; wait?: number } = {};
    try { dev = JSON.parse(settingsStorage.getItem('nfsu2-blackbox-sizecheck-dev') || '{}') || {}; } catch (_) { /* none */ }
    const limit = dev.limit !== undefined && dev.limit >= 0 ? dev.limit : 500 * 1048576;
    setTimeout(() => this.check(limit), dev.wait !== undefined && dev.wait >= 0 ? dev.wait : 60000);
  }

  private check(limit: number): void {
    const { ctx } = this;
    const delta = ctx.delta();
    if (!delta || ctx.store.sizeCheck === false) return;
    const today = new Date().toISOString().slice(0, 10);
    let last = '';
    try { last = settingsStorage.getItem(SIZE_KEY) || ''; } catch (_) { /* fine */ }
    if (last === today) return;
    try { settingsStorage.setItemAtRest(SIZE_KEY, today); } catch (_) { /* fine */ }
    Promise.resolve(delta.bytes()).then((total) => {
      if (total > limit) this.askToClear(total);
    });
  }

  private askToClear(bytes: number): void {
    const { ctx } = this;
    const prompt = document.createElement('div');
    prompt.id = 'nfsu2-blackbox-dprompt';
    prompt.innerHTML = `<div class="bxp-title">Saved delta times: ${sizeText(bytes)}</div><div class="bxp-text">They are getting big. Clear them all, or manage them in ⚙ → Delta times.</div><div class="bxp-row"><button type="button" class="bxp-save">Clear all</button><button type="button" class="bxp-no">Keep</button></div><label class="bxp-text"><input type="checkbox" class="bxp-off"> Don't check again</label>`;
    (ctx.panel.parentElement || document.body).appendChild(prompt);
    pageTranslator.watch(prompt);
    if (ctx.panel.hasAttribute('popover')) {
      prompt.setAttribute('popover', 'manual');
      try { (prompt as HTMLElement).showPopover?.(); } catch (_) { prompt.removeAttribute('popover'); }
    }
    const done = (): void => {
      if ((prompt.querySelector('.bxp-off') as HTMLInputElement).checked) ctx.store.sizeCheck = false;
      prompt.remove();
      ctx.changed();
    };
    prompt.querySelector('.bxp-save')!.addEventListener('click', () => { ctx.delta()?.clear(); done(); });
    prompt.querySelector('.bxp-no')!.addEventListener('click', done);
  }
}
