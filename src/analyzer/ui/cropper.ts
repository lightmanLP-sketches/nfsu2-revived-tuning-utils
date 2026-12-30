// The Start & finish dialog: moves the timed stretch to the metre, on the map, on the speed
// line, with the sliders, by steps, or until the time is exactly what the game showed. It
// shows the resulting time of every lap or run; Apply writes it to the route's recordings.
import type { Action, CanvasFit, CanvasText, ElementLookup, EscapeHtml, KmText, LabelText, NumberText, Projector, Sel, SpeedText, UnitText } from '../contracts';
import type { RouteGroup, Run, Segment, ThemePalette } from '../model';
import { sprintSeg } from '../routes';
import { LOST } from '../analysis/lost-ground';
import { type CropEnd, type CropPoints, gameTimeOf, lengthOf, moved, pointsOn, preciseTime, readTime, solve, speedAt, timeBetween } from './crop-solver';

type CropperDeps = {
  sel: Sel;
  $: ElementLookup;
  esc: EscapeHtml;
  routeSegs: (route: RouteGroup, crop: boolean, applyTrim?: boolean) => Segment[];
  curRoute: () => RouteGroup;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  refresh: () => void;
  render: Action;
  resetMaps: Action;
  toast: (text: string) => void;
  label: LabelText;
  circuit: () => boolean;
  km: KmText;
  unit: UnitText;
  num: NumberText;
  spd: SpeedText;
  fit: CanvasFit;
  text: CanvasText;
  projector: (...args: Parameters<Projector>) => ReturnType<Projector>;
  theme: () => ThemePalette;
  viewHeight: () => number;
};

const ENDS: [CropEnd, string][] = [['from', 'Start'], ['to', 'Finish']];
const STEPS_M = [-10, -1, -0.1, 0.1, 1, 10];
const STEPS_S = [-0.1, -0.01, 0.01, 0.1];
const END_COLOURS: Record<CropEnd, string> = { from: '#2fd584', to: '#ff5d5d' };
const SPEED_HEIGHT = 80;
const SPEED_EDGE = 8;
/** how far from the drawn line a click still counts (px) */
const CLICK_REACH = 30;
/** where the road crosses itself, the end being set decides: pixels of handicap per metre from it */
const CROSSING_BIAS = 0.01;
const FEW_ITEMS = 6;

const signed = (step: number): string => (step > 0 ? '+' : '−') + Math.abs(step);

export class Cropper {
  private items: Segment[] = [];
  private item!: Segment;
  private points: CropPoints = { from: 0, to: 0 };
  /** the end a click on the map or the speed line moves */
  private active: CropEnd = 'to';
  private place: ReturnType<Projector> = (x, y) => [x, y];

  constructor(private readonly deps: CropperDeps) {}

  /** Sprints are timed to a finish, set by hand or found; laps and uncropped runs have their ends trimmed. */
  private get hasFinish(): boolean {
    return !this.deps.circuit() && this.deps.sel.S.crop;
  }

  open(): void {
    const { sel, $, routeSegs, curRoute, toast } = this.deps;
    const route = curRoute();
    if (!route) return toast('Load a recording first.');
    const timed = routeSegs(route, sel.S.crop, false).filter((item) => item.n > 2);
    // a run is offered whole, so its finish can be moved past the one found
    this.items = this.hasFinish ? timed.map((item) => sprintSeg(item.run, Infinity, true)) : timed;
    if (!this.items.length) return toast('No laps or runs to trim.');
    this.item = this.items.find((item) => item.key === sel.REF?.key) ?? this.items[0];
    const trim = route.runs.find((run) => run.trim)?.trim;
    this.points = { from: trim?.from || 0, to: trim?.to || (this.hasFinish ? route.finish ?? 0 : 0) };
    this.active = 'to';
    const body = $('cropbody');
    body.innerHTML = this.html();
    this.listen(body);
    ($('cropper') as unknown as HTMLDialogElement).showModal();
    this.draw();
  }

  private close(): void {
    (this.deps.$('cropper') as unknown as HTMLDialogElement).close();
  }

  private row([end, name]: [CropEnd, string]): string {
    const metres = STEPS_M.map((step) => '<button type="button" data-nudge="' + end + ':' + step + '" title="Move by ' + Math.abs(step) + ' m">' + signed(step) + '</button>').join(' ');
    const seconds = STEPS_S.map((step) =>
      '<button type="button" data-tnudge="' + end + ':' + step + '" title="Make the time ' + (step > 0 ? 'longer' : 'shorter') + ' by ' + Math.abs(step) + ' s">' + signed(step) + ' s</button>').join(' ');
    return (
      '<div class="row"><label style="min-width:96px"><input type="radio" name="crw" value="' + end + '"' + (end === this.active ? ' checked' : '') + '> ' + name +
      '</label><input type="number" id="cr-' + end + '" step="0.1" min="0" style="width:96px" aria-label="' + name + ' in metres"> m <span>' + metres + '</span><span class="dim">time</span> ' + seconds +
      '<input type="range" id="crs-' + end + '" min="0" step="0.1" style="flex:1 1 100%" aria-label="' + name + '"></div>'
    );
  }

  private html(): string {
    const { esc, label, circuit } = this.deps;
    return (
      '<p class="sub">Move Start and Finish until the time matches what the game showed. Click the map or the speed line to move the selected point.' +
      (circuit() ? ' Every lap is trimmed by the same amounts.' : '') + '</p>' +
      '<div class="card croptime"><div><span class="dim">Timed</span><div class="bigtime" id="crtime" aria-live="polite"></div></div>' +
      '<label>Measured on <select id="critem">' +
      this.items.map((item) => '<option value="' + esc(item.key) + '"' + (item === this.item ? ' selected' : '') + '>' + esc(label(item)) + '</option>').join('') +
      '</select></label><div id="crgame"></div>' +
      '<label>Game showed <input type="text" id="crtarget" placeholder="1:23.45" style="width:96px" inputmode="decimal"></label>' +
      '<button type="button" data-cr="match" title="Move the finish so the time is exactly this">Set finish to match</button></div>' +
      '<canvas id="crmap" style="cursor:crosshair"></canvas><canvas id="crspd" style="cursor:crosshair"></canvas>' +
      ENDS.map((end) => this.row(end)).join('') +
      '<p id="crsum" class="dim" role="status"></p><div id="crall"></div>' +
      '<div class="row" style="justify-content:flex-end"><button type="button" data-act="guide-start-finish">Guide</button><button type="button" data-cr="auto">Back to automatic</button>' +
      '<button type="button" data-cr="cancel">Cancel</button><button type="button" data-cr="ok" class="primary">Apply</button></div>'
    );
  }

  private say(text: string): void {
    this.deps.$('crsum').textContent = text;
  }

  private move(end: CropEnd, metres: number): void {
    this.points = moved(this.item, this.points, end, metres);
    this.draw();
  }

  private match(seconds: number, end: CropEnd): void {
    const metres = solve(this.item, this.points, end, seconds);
    if (metres === null) return this.say('That time cannot be reached by moving the ' + (end === 'to' ? 'finish' : 'start') + ' on this ' + (this.deps.circuit() ? 'lap' : 'run') + '.');
    this.move(end, metres);
  }

  private pick(key: string): void {
    this.item = this.items.find((item) => item.key === key) ?? this.item;
    (this.deps.$('critem') as unknown as HTMLSelectElement).value = key;
    this.draw();
  }

  private onClick(button: HTMLElement): void {
    const { item: key, nudge, tnudge, gameat, cr } = button.dataset;
    if (key) return this.pick(key);
    if (nudge || tnudge) {
      const [end, step] = (nudge ?? tnudge ?? '').split(':') as [CropEnd, string];
      if (nudge) return this.move(end, pointsOn(this.item, this.points)[end] + Number(step));
      const now = timeBetween(this.item, this.points);
      return now === null ? undefined : this.match(Math.round((now + Number(step)) * 1000) / 1000, end);
    }
    if (gameat) return this.move('to', Number(gameat));
    if (cr === 'cancel') return this.close();
    if (cr === 'auto') return this.apply(null);
    if (cr === 'ok') return this.apply(this.points);
    if (cr !== 'match') return;
    const seconds = readTime((this.deps.$('crtarget') as unknown as HTMLInputElement).value);
    if (seconds === null) this.say('Type the time like 1:23.45 or 83.45.');
    else this.match(seconds, 'to');
  }

  private listen(body: HTMLElement): void {
    const { $ } = this.deps;
    body.onclick = (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('button,tr[data-item]');
      if (button) this.onClick(button);
    };
    body.oninput = (event) => {
      event.stopPropagation();
      const { id, value } = event.target as HTMLInputElement;
      if (id.startsWith('crs-')) this.move(id.slice(4) as CropEnd, Number(value));
    };
    body.onchange = (event) => {
      event.stopPropagation();
      const { id, name, value } = event.target as HTMLInputElement;
      if (name === 'crw') this.active = value as CropEnd;
      else if (id === 'critem') this.pick(value);
      else if (id.startsWith('cr-')) this.move(id.slice(3) as CropEnd, Number(value) || 0);
    };
    body.onkeydown = (event) => {
      if (event.key !== 'Enter' || (event.target as HTMLElement).id !== 'crtarget') return;
      event.preventDefault();
      body.querySelector<HTMLElement>('[data-cr="match"]')?.click();
    };
    const map = $('crmap');
    map.onclick = (event) => {
      const metres = this.metresAt(event.offsetX, event.offsetY);
      if (metres !== null) this.move(this.active, metres);
    };
    const speed = $('crspd');
    speed.onclick = (event) => this.move(this.active, (lengthOf(this.item) * (event.offsetX - SPEED_EDGE)) / (speed.clientWidth - 2 * SPEED_EDGE));
  }

  /** The place on the road nearest to a click on the map. */
  private metresAt(x: number, y: number): number | null {
    const { item } = this;
    let least = Infinity;
    let metres: number | null = null;
    for (let i = 0; i < item.n; i += 2) {
      const [u, v] = this.place(item.c.pos_x[i], item.c.pos_y[i]);
      const distance = (u - x) ** 2 + (v - y) ** 2;
      const handicap = CROSSING_BIAS * (this.active === 'to' ? lengthOf(item) - item.d[i] : item.d[i]);
      if (distance >= CLICK_REACH ** 2 || distance + handicap >= least) continue;
      least = distance + handicap;
      metres = item.d[i];
    }
    return metres;
  }

  private draw(): void {
    const { $, unit, num, spd, circuit } = this.deps;
    const { item } = this;
    const { from, to } = pointsOn(item, this.points);
    for (const [end, metres] of [['from', from], ['to', to]] as const)
      for (const id of ['cr-' + end, 'crs-' + end]) {
        const field = $(id) as unknown as HTMLInputElement;
        field.max = lengthOf(item).toFixed(1);
        field.value = metres.toFixed(1);
      }
    this.drawMap(from, to);
    this.drawSpeed(from, to);
    $('crtime').textContent = preciseTime(timeBetween(item, this.points));
    const game = gameTimeOf(item, circuit());
    $('crgame').innerHTML =
      (game.time ? '<span class="dim">Game recorded</span> <b>' + preciseTime(game.time) + '</b> ' : '') +
      (game.finishAt ? '<button type="button" data-gameat="' + game.finishAt.toFixed(2) + '">Use the game\'s finish</button>' : '');
    this.say('Timed distance: ' + ((to - from) / 1000).toFixed(3) + ' km. Speed at start ' + num(spd(speedAt(item, from)), 0) + ' ' + unit() +
      ', at finish ' + num(spd(speedAt(item, to)), 0) + ' ' + unit() + '.');
    $('crall').innerHTML = this.allTimes();
  }

  private allTimes(): string {
    const { esc, label, circuit } = this.deps;
    if (this.items.length < 2) return '';
    const rows = this.items.map((item) => {
      const time = timeBetween(item, this.points);
      return '<tr data-item="' + esc(item.key) + '" style="cursor:pointer"><td>' + esc(label(item)) + '</td><td' + (item === this.item ? ' class="best"' : '') + '>' +
        (time === null ? 'does not get that far' : preciseTime(time)) + '</td></tr>';
    });
    return '<details' + (this.items.length < FEW_ITEMS ? ' open' : '') + '><summary>Times of all ' + this.items.length + ' ' + (circuit() ? 'laps' : 'runs') +
      ' with these points</summary><div class="tw"><table><tr><th>' + (circuit() ? 'Lap' : 'Run') + '</th><th>Time</th></tr>' + rows.join('') + '</table></div></details>';
  }

  private drawMap(from: number, to: number): void {
    const { $, fit, text, projector, theme, viewHeight } = this.deps;
    const { item } = this;
    const height = Math.max(190, Math.min(300, viewHeight() - 520));
    const [g, width] = fit($('crmap') as unknown as HTMLCanvasElement, height);
    const points = Array.from({ length: Math.ceil(item.n / 3) }, (_, i) => i * 3)
      .filter((i) => item.offTrack?.[i] !== LOST)
      .map((i): [number, number, number] => [item.c.pos_x[i], item.c.pos_y[i], item.d[i]]);
    const at = (this.place = projector(points, 0, 0, width, height, 24));
    g.lineJoin = g.lineCap = 'round';
    for (const isTimed of [false, true]) {
      g.strokeStyle = isTimed ? theme().accent : theme().dim;
      g.lineWidth = isTimed ? 5 : 2;
      g.setLineDash(isTimed ? [] : [3, 6]);
      for (let i = 1; i < points.length; i++) {
        if ((points[i][2] >= from && points[i][2] <= to) !== isTimed) continue;
        g.beginPath();
        g.moveTo(...at(points[i - 1][0], points[i - 1][1]));
        g.lineTo(...at(points[i][0], points[i][1]));
        g.stroke();
      }
    }
    g.setLineDash([]);
    for (const [[end, name], metres] of [[ENDS[0], from], [ENDS[1], to]] as const) {
      const sample = Math.max(0, item.d.findIndex((value) => value >= metres - 0.01));
      const [x, y] = at(item.c.pos_x[item.d[sample] >= metres - 0.01 ? sample : item.n - 1], item.c.pos_y[item.d[sample] >= metres - 0.01 ? sample : item.n - 1]);
      g.fillStyle = END_COLOURS[end];
      g.strokeStyle = theme().fg;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 7, 0, 7);
      g.fill();
      g.stroke();
      text(g, name, x + 11, y + (end === 'from' ? -6 : 14), 12, theme().fg, 700);
    }
  }

  private drawSpeed(from: number, to: number): void {
    const { $, fit, text, theme, circuit } = this.deps;
    const { item } = this;
    const [g, width] = fit($('crspd') as unknown as HTMLCanvasElement, SPEED_HEIGHT);
    const fastest = item.kmh.reduce((most, value) => Math.max(most, value), 1);
    const x = (metres: number): number => SPEED_EDGE + ((width - 2 * SPEED_EDGE) * metres) / lengthOf(item);
    g.strokeStyle = theme().dim;
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < item.n; i += Math.max(1, Math.floor(item.n / 900))) g[i ? 'lineTo' : 'moveTo'](x(item.d[i]), 72 - (64 * item.kmh[i]) / fastest);
    g.stroke();
    g.fillStyle = theme().bg;
    g.globalAlpha = 0.7;
    g.fillRect(SPEED_EDGE, 0, x(from) - SPEED_EDGE, SPEED_HEIGHT);
    g.fillRect(x(to), 0, width - SPEED_EDGE - x(to), SPEED_HEIGHT);
    g.globalAlpha = 1;
    for (const [end, metres] of [['from', from], ['to', to]] as const) {
      g.fillStyle = END_COLOURS[end];
      g.fillRect(x(metres) - 1, 0, 2, SPEED_HEIGHT);
    }
    text(g, 'speed along the ' + (circuit() ? 'lap' : 'run'), 10, 12, 11, theme().dim);
  }

  private apply(points: CropPoints | null): void {
    const { curRoute, saveRun, refresh, render, toast } = this.deps;
    const route = curRoute();
    const { from, to, isToEnd } = pointsOn(this.item, points ?? { from: 0, to: 0 });
    const wasFound = Math.abs(to - (route.finish ?? 0)) < 0.5 && !route.runs.some((run) => run.fin);
    for (const run of route.runs) {
      run.trim = !points || (!from && (this.hasFinish || isToEnd)) ? null : { from, ...(this.hasFinish || isToEnd ? {} : { to }) };
      if (!points) run.fin = null;
      else if (this.hasFinish && !wasFound) run.fin = to;
      saveRun(run);
    }
    this.close();
    this.deps.resetMaps();
    refresh();
    render();
    toast(points ? 'Start and finish set.' : 'Start and finish are back to automatic.');
  }
}
