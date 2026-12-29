// Whether the car is being driven, for work that has to wait until it is not.
//
// Storing a value is never free for the one at the wheel, however small the value is and however
// "asynchronous" the call: a userscript manager keeps everything a script has stored as one value and
// writes all of it again for each change, inside the browser's own process, which is also where the
// keys come in (REG-90022). No scheduling on the page reaches that. So nothing is stored while the car
// moves; it waits here until the car stands, the game is paused or in a menu, or the page is left.

interface DrivenCar {
  car?: unknown;
  speed?: unknown;
  state?: unknown;
  [field: string]: unknown;
}

interface DrivenState {
  paused?: unknown;
  replay?: unknown;
  countdown?: unknown;
}

/** m/s below which a car stands, as in the delta trackers */
const STILL = 1;
/** a car that stood, or a game that said nothing, for this long is not being driven */
const REST_MS = 5000;

export class DrivingGate {
  private drivenAt = -Infinity;
  private readonly waiting = new Set<() => void>();
  private readonly leaveListeners: Array<() => void> = [];
  private isPageGoing = false;
  private isLooking = false;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Every car message of the game's feed goes through here. */
  take({ car, speed, state }: DrivenCar): void {
    const { paused, replay, countdown } = (state ?? {}) as DrivenState;
    if (car === false || paused || replay) return;
    // on the grid the driver already holds the keys for the start
    if (countdown || Math.abs(Number(speed) || 0) >= STILL) this.drivenAt = this.now();
  }

  get isDriving(): boolean {
    return !this.isPageGoing && this.now() - this.drivenAt < REST_MS;
  }

  /** True while the listeners of `onLeave` run: nothing can be waited for any more. */
  get isLeaving(): boolean {
    return this.isPageGoing;
  }

  /** Runs the work now, or once the car stands; the same function waits only once. */
  whenAtRest(work: () => void): void {
    if (!this.isDriving) {
      work();
      return;
    }
    this.waiting.add(work);
    this.lookLater();
  }

  /** What still has to be done when the page goes away: this is the last chance. */
  onLeave(listener: () => void): void {
    this.leaveListeners.push(listener);
  }

  leave(): void {
    this.isPageGoing = true;
    try {
      for (const listener of this.leaveListeners) listener();
      this.release();
    } finally {
      this.isPageGoing = false;
    }
  }

  private lookLater(): void {
    if (this.isLooking || !this.waiting.size) return;
    this.isLooking = true;
    setTimeout(() => {
      this.isLooking = false;
      if (this.isDriving) this.lookLater();
      else this.release();
    }, REST_MS);
  }

  private release(): void {
    const ready = [...this.waiting];
    this.waiting.clear();
    for (const work of ready) work();
  }
}

/** The one of this script. */
export const drivingGate = new DrivingGate();

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', () => drivingGate.leave());
  // a tab in the background may be closed without a word, and nobody drives there
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) drivingGate.leave(); });
  }
}
