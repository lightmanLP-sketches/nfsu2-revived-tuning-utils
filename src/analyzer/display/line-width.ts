// How thick the driven lines are drawn in Corners, Replay and the track maps.
import type { Settings } from '../model';

const WIDTHS: Record<string, [name: string, factor: number]> = {
  thin: ['Thin lines', 0.65],
  normal: ['Normal lines', 1],
  thick: ['Thick lines', 1.6],
};

export const lineScale = (settings: Pick<Settings, 'lineWidth'>): number => (WIDTHS[settings.lineWidth] ?? WIDTHS.normal)[1];

/** The picker; every one on a page carries data-line-width. */
export const lineWidthSelect = (settings: Pick<Settings, 'lineWidth'>): string =>
  '<select class="linewidth" data-line-width aria-label="Line width" title="How thick the driven lines are drawn on the maps, in Corners and in Replay">' +
  Object.entries(WIDTHS).map(([width, [name]]) => '<option value="' + width + '"' + (settings.lineWidth === width ? ' selected' : '') + '>' + name + '</option>').join('') +
  '</select>';
