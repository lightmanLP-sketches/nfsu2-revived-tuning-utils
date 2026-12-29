// Keeps the rows of the race lap being driven (a second, silent recorder) so
// that when delta reports a new best, the lap can be offered to save for the
// analyzer in the chosen format. Races only; the take carries best_lap with the
// lap time. Serializing is deferred to the save/view action and stays cooperative.
import { createRecorder, type Recorder } from './Recorder';
import { type Place, suggestedName } from './PlaceFormatter';
import { takeFacts } from './RecorderFeed';
import type { RecorderTake } from './RecorderTake';
import { canonicalRouteName } from '@nfsu2/common/telemetry/track-names';
export interface BestLapOffer {
  id: number;
  /** The lap's recorded rows, ready to be written as CSV, ZIP or JSONL without blocking the game. */
  take: RecorderTake | null;
  name: string;
  time: number;
  race: string;
  car: string;
  run: string;
  standing: boolean;
  gain?: number;
  at: number;
  saved: boolean;
  autoTried?: boolean;
}

const KEEP = 3;
const FEED_EVENT = 'nfsu2-blackbox-feed';

function lapClock(seconds: number): string {
  const centiseconds = Math.round(seconds * 100);
  const minutes = Math.floor(centiseconds / 6000);
  const secondsPart = Math.floor((centiseconds % 6000) / 100);
  const hundredths = centiseconds % 100;
  return `${minutes}m${String(secondsPart).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}s`;
}

export class BestLapRecorder {
  private lapMark = '';
  private readonly keep: Recorder;
  private list: BestLapOffer[] = [];
  private sequence = 0;
  private readonly listeners: Array<(list: BestLapOffer[]) => void> = [];

  constructor() {
    this.keep = createRecorder({ mode: 'off' }, { extraInfo: () => (this.lapMark ? { bestLap: this.lapMark } : {}) });
  }

  private wanted(): boolean {
    const common = window.SLPTuningUtils_NFSU2Common;
    return !common || common.get('bestCsv') !== false;
  }

  private forget(): void {
    this.keep.state.recording = false;
    this.keep.state.rows.clear();
  }

  private tell(): void {
    this.listeners.forEach((listener) => {
      try { listener(this.list); } catch (_) { /* Keep notifying other listeners. */ }
    });
  }

  private onLapEvent(event: Event): void {
    const detail = (event as CustomEvent).detail || {};
    if (detail.phase === 'start') {
      this.forget();
      if (this.wanted()) this.keep.start();
      return;
    }
    if (detail.phase === 'abandon') {
      this.forget();
      return;
    }
    if (detail.phase !== 'end') return;
    if (!detail.best || !(detail.time > 0) || !this.wanted()) {
      this.forget();
      return;
    }

    const bare = detail.race ? String(detail.race).replace(/\|[rf]$/, '') : '';
    const fromKey = canonicalRouteName(detail.routeKey)
      || (bare && /\|r$/.test(String(detail.race)) && !/\brev(erse|ersed)?\b/i.test(bare)
        ? bare + ' (reverse)'
        : bare);
    let take: RecorderTake | null = null;
    let name = '';
    const place: Partial<Place> = this.keep.state.place || {};
    // a lap or a canyon run in free roam has a name of its own, the district is not it
    const race = (!place.roam && place.place) || fromKey;
    try {
      if (this.keep.state.recording && this.keep.state.rows.length >= 60) {
        this.lapMark = String(Math.round(detail.time * 1000) / 1000);
        this.keep.stop();
        take = this.keep.takeSnapshot();
        const placeName = (race || 'Race') + ' best lap ' + lapClock(detail.time);
        name = suggestedName({ place: placeName, roam: false, car: place.car || detail.model || '' });
      }
    } catch (error) {
      take = null;
      console.warn('BLACKBOX: the best lap could not be kept', error);
    }
    this.lapMark = '';
    this.forget();
    // Drop the recorder's reference to the take: the offer keeps its own snapshot.
    this.keep.state.csv = '';
    const offer: BestLapOffer = {
      id: ++this.sequence,
      take,
      name,
      time: detail.time,
      race,
      car: place.car || detail.model || '',
      run: detail.run || '',
      standing: Boolean(detail.standing),
      gain: detail.gain,
      at: Date.now(),
      saved: false,
    };
    this.list = [offer, ...this.list].slice(0, KEEP);
    this.tell();
  }

  private onFeed(event: Event): void {
    const message = (event as CustomEvent).detail;
    if (!message) return;
    if (message.nfsu2 !== 'car') takeFacts(this.keep, message);
    else if (this.keep.state.recording) this.keep.handleCarMessage(message);
  }

  install(): void {
    window.addEventListener('nfsu2-blackbox-lap', (event) => this.onLapEvent(event));
    window.addEventListener(FEED_EVENT, (event) => this.onFeed(event));
    const keeper = this;
    window.SLPTuningUtils_NFSU2BestLap = {
      list: () => keeper.list,
      pending: () => keeper.list[0] || null,
      saved: (id: number) => {
        const offer = keeper.list.find((item) => item.id === id);
        if (offer) offer.saved = true;
      },
      remove: (id: number) => {
        keeper.list = keeper.list.filter((item) => item.id !== id);
        keeper.tell();
      },
      glitch: (id: number) => {
        const offer = keeper.list.find((item) => item.id === id);
        if (offer && offer.run && window.SLPTuningUtils_NFSU2Delta
          && window.SLPTuningUtils_NFSU2Delta.removeRun) {
          window.SLPTuningUtils_NFSU2Delta.removeRun(offer.run);
        }
        keeper.list = keeper.list.filter((item) => item.id !== id);
        keeper.tell();
      },
      clear: () => {
        keeper.list = [];
        keeper.tell();
      },
      on: (listener: (list: BestLapOffer[]) => void) => keeper.listeners.push(listener),
    };
  }
}

export function installBestLap(): void {
  if (window.SLPTuningUtils_NFSU2BestLap) return;
  new BestLapRecorder().install();
}
