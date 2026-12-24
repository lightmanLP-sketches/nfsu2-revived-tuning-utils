// The corner player's Display panel: what it draws, how the lines grow, and which car
// the camera follows. The choices are remembered in the settings.
import type { CornerPlayerOptions, Segment, Settings } from '../model';
import { DEF } from '../settings/defaults';
import { esc } from '../format';

type Switch = { [K in keyof CornerPlayerOptions]: CornerPlayerOptions[K] extends boolean ? K : never }[keyof CornerPlayerOptions];

const SWITCHES: [option: Switch, name: string, tip: string][] = [
  ['carTags', 'Car tags', 'A tag by each car: its speed, gear, and BRK or NOS'],
  ['offRoadLabels', 'Off road pop-ups', 'By a car that leaves the road: OFF ROAD with all 4 wheels off, a smaller label with 2 or 3, and what they are on. Kerbs count as road'],
  ['cornerPanels', 'Inputs boxes', "Top left: each car's speed, pedals and what it is doing"],
  ['rivalDash', 'Dashboard', 'Bottom right: revs, gear, speed and pedals of the highlighted (or followed) car'],
  ['brakeMarks', 'Brake points', '■ where each lap started braking'],
  ['slowestPoint', 'Slowest points', "● each lap's slowest point, with its speed"],
  ['throttleMarks', 'Full throttle points', '▲ where each lap was back on full throttle'],
  ['tightestPoints', 'Tightest point', '◆ where the road bends most: one per bend (an S-bend or esses has one for each)'],
  ['sectorLines', 'Sector lines', "The game's sector lines, where one falls in the corner"],
  ['directionArrow', 'Direction arrow', 'Which way the cars come'],
  ['slowMotion', 'Slow motion at the apex', 'Slows down while the highlighted (or followed, or first) car is near its slowest point'],
];
const MARKER_KEYS: [option: Switch, text: string][] = [
  ['brakeMarks', '■ brake pressed'],
  ['slowestPoint', '● slowest point'],
  ['throttleMarks', '▲ back to full throttle'],
  ['tightestPoints', '◆ tightest point'],
];
const SLOW_RATES = [0.15, 0.25, 0.35, 0.5];

/** The options with the defaults for anything an older setting does not have. */
export const playerOptions = (settings: Settings): CornerPlayerOptions => ({ ...DEF.cornerPlayer, ...settings.cornerPlayer });

export function playerOptionsHtml(settings: Settings, laps: Segment[], followed: string | null): string {
  const options = playerOptions(settings);
  const lineButton = (mode: string, name: string, tip: string): string =>
    '<button data-lines-drawn="' + mode + '"' + (options.linesDrawn === mode ? ' class="on"' : '') + ' title="' + tip + '">' + name + '</button>';
  const slow = options.slowMotion
    ? '<label>Slow to <select data-slow-rate>' + SLOW_RATES.map((rate) => '<option value="' + rate + '"' + (rate === settings.slowrate ? ' selected' : '') + '>' + rate + '×</option>').join('') + '</select></label>'
    : '';
  return (
    '<details class="cpopts"' + (settings.cornerPlayerOpen ? ' open' : '') + '><summary>Display</summary><div class="row"><span class="seg"><span class="dim">Lines</span>' +
    lineButton('whole', 'Whole lines', "Each lap's whole line through the corner") + lineButton('driven', 'So far', 'Each line grows behind its car, as in Replay') +
    '</span><label>Camera <select data-follow><option value="">Free (drag to move)</option>' +
    laps.map((lap) => '<option value="' + esc(lap.key) + '"' + (lap.key === followed ? ' selected' : '') + '>Follow ' + esc(lap.name || lap.run?.name + ' · L' + lap.lap) + '</option>').join('') +
    '</select></label>' + slow + '</div><div class="row">' +
    SWITCHES.map(([option, name, tip]) => '<label title="' + tip + '"><input type="checkbox" data-player-option="' + option + '"' + (options[option] ? ' checked' : '') + '> ' + name + '</label>').join('') +
    '</div></details>'
  );
}

export const markerKeyHtml = (): string =>
  MARKER_KEYS.map(([option, text]) => '<span data-marker-key="' + option + '">' + text + '</span>').join('');

type OptionHandlers = {
  settings: () => Settings;
  keep: () => void;
  /** redraw the canvas */
  draw: () => void;
  /** build the whole screen again */
  render: () => void;
  follow: (key: string | null) => void;
};

/** Wires the panel made by playerOptionsHtml inside a stage. */
export function bindPlayerOptions(box: HTMLElement, { settings, keep, draw, render, follow }: OptionHandlers): void {
  const change = (update: Partial<CornerPlayerOptions>): void => {
    settings().cornerPlayer = { ...playerOptions(settings()), ...update };
    keep();
  };
  const showMarkerKeys = (): void => {
    const options = playerOptions(settings());
    box.querySelectorAll<HTMLElement>('[data-marker-key]').forEach((key) => (key.hidden = !options[key.dataset.markerKey as Switch]));
  };
  const panel = box.querySelector<HTMLDetailsElement>('.cpopts');
  if (panel)
    panel.ontoggle = () => {
      settings().cornerPlayerOpen = panel.open;
      keep();
    };
  box.querySelectorAll<HTMLInputElement>('[data-player-option]').forEach((tick) => {
    tick.onchange = (event) => {
      event.stopPropagation();
      const option = tick.dataset.playerOption as Switch;
      change({ [option]: tick.checked });
      // slow motion brings its own speed picker
      if (option === 'slowMotion') render();
      else {
        showMarkerKeys();
        draw();
      }
    };
  });
  box.querySelectorAll<HTMLButtonElement>('[data-lines-drawn]').forEach((button) => {
    button.onclick = (event) => {
      event.stopPropagation();
      change({ linesDrawn: button.dataset.linesDrawn as string });
      box.querySelectorAll('[data-lines-drawn]').forEach((other) => other.classList.toggle('on', other === button));
      draw();
    };
  });
  const camera = box.querySelector<HTMLSelectElement>('[data-follow]');
  if (camera)
    camera.onchange = (event) => {
      event.stopPropagation();
      follow(camera.value || null);
      draw();
    };
  const slowRate = box.querySelector<HTMLSelectElement>('[data-slow-rate]');
  if (slowRate)
    slowRate.onchange = (event) => {
      event.stopPropagation();
      settings().slowrate = Number(slowRate.value);
      keep();
    };
  showMarkerKeys();
}
