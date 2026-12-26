// Validates stored laps coming from extension storage, page storage or shared
// settings files. Anything not shaped like a lap is rejected before it reaches
// delta times or menus.
const ID = /^[\w-]{1,48}$/;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const shortString = (value: unknown, max: number): boolean =>
  value === undefined || (typeof value === 'string' && value.length <= max);
const validKey = (value: unknown, max: number): boolean =>
  value === undefined || value === null || finite(value) || (typeof value === 'string' && value.length <= max);
const validPoint = (point: unknown): boolean =>
  Array.isArray(point) && point.length >= 3 && point.length <= 9 && point.every(finite);

export function lapOk(record: any, needPoints = true): record is LapRecord {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  if (typeof record.id !== 'string' || !ID.test(record.id)) return false;
  if (!(record.time === null || (finite(record.time) && record.time > 0 && record.time < 36000))) return false;
  if (!validKey(record.car, 120) || !shortString(record.model, 120) || !validKey(record.race, 200)
    || !shortString(record.rk, 40) || !shortString(record.rkey, 40)
    || (record.inv !== undefined && typeof record.inv !== 'boolean')
    || !shortString(record.run, 64)
    || !shortString(record.title, 80) || !shortString(record.name, 120)) return false;
  if (record.kind !== undefined && record.kind !== 'lap') return false;
  if ((record.x0 !== undefined && !finite(record.x0)) || (record.y0 !== undefined && !finite(record.y0))) return false;
  if (record.dir !== undefined && !(Array.isArray(record.dir) && record.dir.length === 2 && record.dir.every(finite))) return false;
  if (record.pts === null && !needPoints) return true;
  const points = record.pts;
  if (!Array.isArray(points) || points.length < 2 || points.length > 40000) return false;
  for (let index = 0; index < points.length; index += 25) {
    if (!validPoint(points[index])) return false;
  }
  return validPoint(points[points.length - 1]);
}
