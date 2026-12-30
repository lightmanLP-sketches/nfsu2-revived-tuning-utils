// Widget-only live readout for lap times and delta. The main Blackbox and the
// live widgets do not show this view; only the Blackbox widget mounts it.
import { FEED_EVENT } from '../../recorder/RecorderFields';
import { lapClock } from '../../settings/util';

interface WidgetRace {
  kind?: string;
  name?: string;
  lap?: number;
  laps?: number;
  lapTime?: number;
  raceTime?: number;
}

interface WidgetCarMessage {
  nfsu2?: string;
  race?: WidgetRace;
}

interface WidgetDeltaFlash {
  time?: number;
  best?: number | null;
  isSprint?: boolean;
  note?: string;
}

interface WidgetDeltaState {
  disabled?: boolean;
  status?: 'idle' | 'learning' | 'ok' | 'off' | 'roam';
  delta?: number;
  best?: number | null;
  flash?: WidgetDeltaFlash | null;
}

interface DeltaReader {
  read?: () => WidgetDeltaState;
}

interface CommonSettings {
  get?: (key: string) => unknown;
}

function signed(value: number): string {
  return `${value <= 0 ? '−' : '+'}${Math.abs(value).toFixed(2)}`;
}

export interface LapDeltaView {
  refresh(): void;
}

class WidgetLapDeltaView implements LapDeltaView {
  private readonly root: HTMLElement;
  private readonly lapRow: HTMLElement;
  private readonly lapValue: HTMLElement;
  private readonly lapSub: HTMLElement;
  private readonly deltaRow: HTMLElement;
  private readonly deltaValue: HTMLElement;
  private readonly deltaSub: HTMLElement;
  private message: WidgetCarMessage | null = null;
  private signature = '';

  constructor(private readonly panel: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'bx-ld';
    root.hidden = true;
    root.innerHTML = `
      <div class="bx-ld-row bx-ld-lap" hidden><span class="bx-ld-key">LAP</span><b class="bx-ld-value"></b><span class="bx-ld-sub"></span></div>
      <div class="bx-ld-row bx-ld-delta" hidden><span class="bx-ld-key">DELTA</span><span class="bx-ld-sub"></span><b class="bx-ld-value"></b></div>`;
    const anchor = panel.querySelector('.bx-car') || panel.querySelector('.bx-stats');
    if (anchor) anchor.after(root);
    else panel.appendChild(root);
    this.root = root;
    this.lapRow = root.querySelector('.bx-ld-lap') as HTMLElement;
    this.lapValue = this.lapRow.querySelector('.bx-ld-value') as HTMLElement;
    this.lapSub = this.lapRow.querySelector('.bx-ld-sub') as HTMLElement;
    this.deltaRow = root.querySelector('.bx-ld-delta') as HTMLElement;
    this.deltaValue = this.deltaRow.querySelector('.bx-ld-value') as HTMLElement;
    this.deltaSub = this.deltaRow.querySelector('.bx-ld-sub') as HTMLElement;
    window.addEventListener(FEED_EVENT, (event) => {
      const message = (event as CustomEvent).detail as WidgetCarMessage | undefined;
      if (!message || message.nfsu2 !== 'car') return;
      this.message = message;
      this.render();
    });
  }

  private showLapTimes(): boolean {
    return (window.SLPTuningUtils_NFSU2Opts?.showLapTimes ?? true) !== false;
  }

  private deltaEnabled(): boolean {
    const common = window.SLPTuningUtils_NFSU2Common as CommonSettings | undefined;
    return !common || typeof common.get !== 'function' || common.get('dEnabled') !== false;
  }

  private readDelta(): WidgetDeltaState | null {
    const reader = window.SLPTuningUtils_NFSU2Delta as DeltaReader | undefined;
    if (!reader || typeof reader.read !== 'function') return null;
    try {
      return reader.read();
    } catch {
      return null;
    }
  }

  private lapContent(message: WidgetCarMessage): string | null {
    if (!this.showLapTimes()) return null;
    const race = message.race;
    if (!race || !race.kind || race.kind === 'none') return null;
    const time = race.lapTime || race.raceTime || 0;
    const laps = race.laps && race.laps > 1 ? `L${race.lap || 1}/${race.laps}` : String(race.name || race.kind);
    return `LAP|${lapClock(time)}|${laps}`;
  }

  private deltaContent(): string | null {
    if (!this.deltaEnabled()) return null;
    const delta = this.readDelta();
    if (!delta || delta.disabled) return null;
    const flash = delta.flash;
    if (flash?.note) return `DELTA|${flash.note}|warn`;
    if (flash) {
      const value = flash.best === null || flash.best === undefined ? '' : signed(flash.best);
      const sub = `${flash.isSprint ? 'RUN' : 'LAP'} ${lapClock(flash.time ?? 0)}`;
      return `DELTA|${value}|${(flash.best ?? 0) <= 0 ? 'go' : 'stop'}|${sub}`;
    }
    if (delta.status === 'ok') {
      const value = signed(delta.delta ?? 0);
      const sub = delta.best && delta.best > 0 ? `best ${lapClock(delta.best)}` : '';
      return `DELTA|${value}|${(delta.delta ?? 0) <= 0 ? 'go' : 'stop'}|${sub}`;
    }
    if (delta.status === 'roam') return 'DELTA|free roam|soft|';
    if (delta.status === 'learning') return 'DELTA|learning|soft|';
    if (delta.status === 'off') return 'DELTA|off route|soft|';
    return null;
  }

  refresh(): void {
    this.render();
  }

  private render(): void {
    if (!this.message) return;
    const lap = this.lapContent(this.message);
    const delta = this.deltaContent();
    const signature = `${lap ?? ''}~${delta ?? ''}`;
    if (signature === this.signature) return;
    this.signature = signature;

    const showLap = lap !== null;
    const showDelta = delta !== null;
    this.root.hidden = !showLap && !showDelta;
    this.lapRow.hidden = !showLap;
    this.deltaRow.hidden = !showDelta;
    this.panel.classList.toggle('bx-has-ld', showLap || showDelta);

    if (lap !== null) {
      const [, value, sub] = lap.split('|');
      this.lapValue.textContent = value;
      this.lapSub.textContent = sub;
    }
    if (delta !== null) {
      const [, value, tone, sub] = delta.split('|');
      this.deltaValue.textContent = value;
      this.deltaSub.textContent = sub;
      this.deltaRow.classList.toggle('is-go', tone === 'go');
      this.deltaRow.classList.toggle('is-stop', tone === 'stop');
      this.deltaRow.classList.toggle('is-warn', tone === 'warn');
      this.deltaRow.classList.toggle('is-soft', tone === 'soft');
    }
  }
}

export function installLapDeltaView(panel: HTMLElement): LapDeltaView {
  return new WidgetLapDeltaView(panel);
}
