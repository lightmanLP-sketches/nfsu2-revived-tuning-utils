// Places of a timed run, rounded the way lap records keep them.
import type { CarMessage } from './DeltaMessage';
import { PedalPoints } from './PedalPoints';

export const tenths = (value: number): number => Math.round(value * 10) / 10;
export const hundredths = (value: number): number => Math.round(value * 100) / 100;

export class RunPoints {
  private readonly pedals = new PedalPoints();

  take(message: CarMessage): void {
    this.pedals.take(message);
  }

  /** A point of a timed run: metres to a tenth, time to a hundredth, speed in km/h. */
  point(x: number, y: number, time: number, speedMps: number): DeltaPoint {
    return this.pedals.point(tenths(x), tenths(y), hundredths(time), Math.round(speedMps * 3.6));
  }

  /** A point of a free-roam trail, which keeps the feed's own time until its run is cut out. */
  trailPoint(x: number, y: number, feedTime: number, speedMps: number): DeltaPoint {
    return this.pedals.point(tenths(x), tenths(y), feedTime, Math.round(speedMps * 3.6));
  }
}
