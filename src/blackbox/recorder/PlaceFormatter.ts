import { hasLocalizedReverseName } from '@nfsu2/common/telemetry/reverse-tracks';
import { canonicalRouteName, canonicalTrackName } from '@nfsu2/common/telemetry/track-names';

/** Where a take was driven, used for its suggested file name. */
export interface Place {
  place: string;
  roam: boolean;
  car: string;
}

export class PlaceTracker {
  constructor(readonly value: Place = { place: '', roam: false, car: '' }) {}

  update(message: any): void {
    const place = this.value;
    const race = message.race;
    if (race && race.kind && race.kind !== 'none' && race.name) {
      const reverse = Boolean(race.reverse);
      const canonical = canonicalRouteName(race.routeKey, reverse)
        || canonicalTrackName(message.track, reverse);
      if (canonical) {
        place.place = canonical;
      } else {
        const alreadyNamedReverse =
          hasLocalizedReverseName(message.track)
          || /\brev(erse|ersed)?\b/i.test(String(race.name));
        place.place = race.name + (reverse && !alreadyNamedReverse ? ' reverse' : '');
      }
      place.roam = false;
    } else if (!place.place || place.roam) {
      place.place = message.district ? message.district + ' free roam' : 'Free roam';
      place.roam = true;
    }
    if (message.carModel) place.car = String(message.carModel);
  }
}

export function notePlace(place: Place, message: any): void {
  new PlaceTracker(place).update(message);
}

/** "Olympic Square reverse - 240SX 2026-12-14_23-30-05", or the old name when nothing is known. */
export function suggestedName(place: Place, date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}_${two(date.getHours())}-${two(date.getMinutes())}-${two(date.getSeconds())}`;
  const words = [place.place, place.car].filter(Boolean).join(' - ')
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return (words ? words + ' ' : 'nfsu2-blackbox-') + stamp;
}
