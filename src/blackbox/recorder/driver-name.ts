// Your name as the game's standings show it. A race sheet lists names, so a recording that
// carries yours finds its row for certain. Only your own row is read; the other racers'
// names are never kept.
const LONGEST_NAME = 40;
/** what would break a CSV cell */
const NOT_IN_A_CELL = /[\x00-\x1f,"]/g;

interface StandingsRow {
  self?: unknown;
  name?: unknown;
}

export function ownNameIn(standings: { rows?: unknown }): string {
  const rows: StandingsRow[] = Array.isArray(standings?.rows) ? standings.rows : [];
  const name = rows.find((row) => row?.self)?.name;
  return typeof name === 'string' ? name.replace(NOT_IN_A_CELL, ' ').trim().slice(0, LONGEST_NAME) : '';
}
