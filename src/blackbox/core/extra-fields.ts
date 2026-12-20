// Feed fields recorded in addition to the car message's own whitelist
// (`CAR_FIELDS` in recorder.ts). Everything here is written on every row.
//
// Race key numbers and place facts the analyzer needs for route names and
// sessions:
//   - race.driftScore / race.kind / race.lap / race.lastLap / race.name /
//     race.progress — the race the car was in;
//   - track / map / district — where it was driven (map/district give the
//     free-roam route name; track gives the world/track number).
export const EXTRA_FIELDS = [
  'race.driftScore',
  'race.kind',
  'race.lap',
  'race.lastLap',
  'race.name',
  'race.progress',
  'track',
  'map',
  'district',
] as const;
