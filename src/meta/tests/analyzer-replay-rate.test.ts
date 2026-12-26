// REG: replay speed slider must not feed its log10 value straight into the
// playback rate; only the replay controls convert it (negative log = slow motion).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bindRateSlider, rateSliderHtml } from '@nfsu2/analyzer/ui/rate-slider';

test('replay speed slider is converted only by the replay control, never used as a raw rate', () => {
  const listeners = readFileSync('src/analyzer/ui/listeners.ts', 'utf8');
  assert.doesNotMatch(listeners, /t\.id === 'rate'/);
  assert.doesNotMatch(listeners, /clock\.rate\s*=\s*\+v/);
  assert.match(rateSliderHtml('rate', 1, 'Replay'), /min="-1" max="0\.903"[^>]* value="0"/);
  // dragging the slider gives the control a rate, never the slider's own value
  const slider = { value: '0' } as HTMLInputElement;
  const shown = { textContent: '' } as HTMLElement;
  const page = { querySelector: (selector: string) => (selector === '#rate' ? slider : shown) } as unknown as ParentNode;
  const rates: number[] = [];
  bindRateSlider(page, 'rate', (rate) => rates.push(rate));
  for (const position of ['-1', '-0.602', '0.02', '0.301', '0.903']) {
    slider.value = position;
    slider.oninput?.({ stopPropagation: () => {} } as Event);
  }
  assert.deepEqual(rates, [0.1, 0.25, 1, 2, 8]);
  assert.equal(shown.textContent, '8×');
  slider.ondblclick?.({} as MouseEvent);
  assert.equal(rates.at(-1), 1);
  assert.equal(slider.value, '0');
});
