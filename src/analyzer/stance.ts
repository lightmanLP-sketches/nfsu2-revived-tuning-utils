// The stance a take from BLACKBOX 4.x to 5.1 carries (`info.stance.*`). The recorder of this
// repository leaves it out on purpose: it only changes how the car looks. Where an older
// recording has it, it is shown as a label and never counts as a change of tune.
import type { RunColumns } from './model';

export interface Stance {
  isOn: boolean;
  /** degrees, front and rear */
  camber: [number, number];
  /** millimetres */
  height: [number, number];
  offset: [number, number];
  /** percent */
  trackWidth: number;
}

const PREFIX = 'info.stance.';

export function stanceAtRow(c: RunColumns, row: number): Stance | null {
  const cell = (name: string) => c[PREFIX + name]?.[row] ?? '';
  if (cell('on') === '') return null;
  const number = (name: string): number => Number(cell(name)) || 0;
  return {
    isOn: ['true', '1'].includes(String(cell('on')).toLowerCase()),
    camber: [number('frontCamber'), number('rearCamber')],
    height: [number('frontHeight'), number('rearHeight')],
    offset: [number('frontOffset'), number('rearOffset')],
    trackWidth: number('trackWidth'),
  };
}

export function stanceText(stance: Stance): string {
  if (!stance.isOn) return 'off';
  const pair = ([front, rear]: [number, number], digits: number): string => front.toFixed(digits) + ' / ' + rear.toFixed(digits);
  return `camber ${pair(stance.camber, 1)}°, height ${pair(stance.height, 0)} mm, offset ${pair(stance.offset, 0)} mm, track ${stance.trackWidth.toFixed(0)}%`;
}
