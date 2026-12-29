// The places of a timed drive, each with what the driver did since the one before it.
import type { CarMessage } from './DeltaMessage';
import type { PedalTotals } from './DeltaRaceTypes';

const PRESSED_PERCENT = 20;
const percent = (value: unknown): number => Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100);
const released = (): PedalTotals => ({ throttle: 100, brake: 0, handbrake: 0, nitrous: 0 });

export class PedalPoints {
  private pedals = released();

  take({ throttle, brake, handbrake, nitrousOn }: CarMessage): void {
    this.pedals.throttle = Math.min(this.pedals.throttle, percent(throttle));
    this.pedals.brake = Math.max(this.pedals.brake, percent(brake));
    this.pedals.handbrake = Math.max(this.pedals.handbrake, percent(handbrake));
    if (nitrousOn) this.pedals.nitrous = 1;
  }

  point(x: number, y: number, time: number, speedKmh: number): DeltaPoint {
    const { throttle, brake, handbrake, nitrous } = this.pedals;
    this.pedals = released();
    const isBraking = brake > PRESSED_PERCENT || handbrake > PRESSED_PERCENT ? 1 : 0;
    return [x, y, time, isBraking, speedKmh, throttle, brake, handbrake, nitrous];
  }
}
