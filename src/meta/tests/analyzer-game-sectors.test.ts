// The game's own sectors: lines placed from the crossings, its times per lap, and the
// consistency report. A synthetic circle, three laps in one take.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SessionLibrary } from '@nfsu2/analyzer/app/library';
import { crossingsOf } from '@nfsu2/analyzer/analysis/game-sectors';
import type { Sel } from '@nfsu2/analyzer/contracts';
import { makeRun } from '@nfsu2/analyzer/parse';
import { DEF } from '@nfsu2/analyzer/settings/defaults';

const RADIUS = 200;
const LAP_METRES = 2 * Math.PI * RADIUS;
const LAPS = 3;
const STEP_S = 0.05;
/** speeds per lap, so every lap has its own sector times */
const SPEEDS = [40, 42, 41];

/** The take as the recorder writes it: crossings latched on every row. */
function take({ uncleanLap = 0, uncleanFrom = 1 } = {}): string {
  const head = 'recorded_at,time_s,speed_mps,pos_x,pos_y,car_model,race_kind,lap,sector_crossings,sector_lap,sector_n,sector_count,sector_ms,sector_pb,sector_valid';
  const rows: string[] = [];
  let metres = 0;
  let crossings = 0;
  let latched = ',,,,,,';
  let sectorStart = 0;
  for (let i = 0; metres < LAPS * LAP_METRES + 60; i++) {
    const lap = Math.min(LAPS, Math.floor(metres / LAP_METRES) + 1);
    const angle = (metres / LAP_METRES) * 2 * Math.PI;
    rows.push([i ? '' : '2026-12-19T20:00:00Z', (i * STEP_S).toFixed(2), SPEEDS[lap - 1], (RADIUS * Math.cos(angle)).toFixed(3), (RADIUS * Math.sin(angle)).toFixed(3), 'MIATA', 'circuit', lap, latched].join(','));
    const before = Math.floor(metres / (LAP_METRES / 3));
    metres += SPEEDS[lap - 1] * STEP_S;
    const after = Math.floor(metres / (LAP_METRES / 3));
    if (after > before && crossings < LAPS * 3) {
      crossings++;
      const time = (i + 1) * STEP_S;
      const sector = before % 3 + 1;
      latched = [crossings, lap, sector, 3, Math.round((time - sectorStart) * 1000), crossings <= 3, lap !== uncleanLap || sector < uncleanFrom].join(',');
      sectorStart = time;
    }
  }
  return [head, ...rows].join('\n');
}

function libraryOf(text: string): { library: SessionLibrary; sel: Sel } {
  const run = makeRun({ id: 'a', name: 'a.csv', text });
  const sel = {
    S: { ...DEF, circuit: 'on', startMode: 'outer' }, ALL: [run], ROUTES: [], SEGS: [], VALID: [], REF: null, LEN: 0, WIN: { a: 0, b: 0 },
    isCircuit: false, routeId: null, carSel: 'all', refKey: null, library: [], cornerCache: null,
  } as unknown as Sel;
  const library = new SessionLibrary({ sel, spd: (v) => v, PAL: ['#fff'] });
  library.rebuild();
  return { library, sel };
}

test('a latched crossing is counted once, an older take holds one row per line', () => {
  const run = makeRun({ id: 'a', name: 'a.csv', text: take() });
  assert.deepEqual(crossingsOf(run.c, run.n).map((crossing) => [crossing.lap, crossing.sector]),
    [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 2], [3, 3]]);
  const old = makeRun({ id: 'b', name: 'b.csv', text: ['time,speed,pos.0,pos.1,sector.lap,sector.n,sector.ms', '0,9,0,0,,,', '1,9,9,0,1,1,50000', '2,9,18,0,,,', '3,9,27,0,1,2,51000'].join('\n') });
  assert.deepEqual(crossingsOf(old.c, old.n).map((crossing) => [crossing.sample, crossing.sector, crossing.timeMs]), [[1, 1, 50000], [3, 2, 51000]]);
});

test('the sections are the game sectors, placed where the lines were crossed', () => {
  const { library, sel } = libraryOf(take());
  const sections = library.sections();
  assert.equal(sections.length, 3);
  assert.ok(Math.abs(sections[0][1] - LAP_METRES / 3) < 8, 'first line at a third: ' + sections[0][1]);
  assert.ok(Math.abs(sections[1][1] - (2 * LAP_METRES) / 3) < 8);
  assert.equal(library.sectionWords(), "the game's sectors");
  assert.deepEqual([10, LAP_METRES / 2, LAP_METRES - 10].map((metres) => library.sectionAt(metres)), [0, 1, 2]);
  sel.S.gameSectors = false;
  assert.equal(library.sectionWords(), '500 m sections');
  assert.ok(library.sections().every(([from, to]) => to - from <= 600.1));
});

test('consistency leaves out what the game called not clean', () => {
  const clean = libraryOf(take()).library.sectorConsistency();
  assert.deepEqual(clean?.sectors.map((entry) => entry.laps), [3, 3, 3]);
  assert.ok(clean && clean.possible < clean.typical);
  const unclean = libraryOf(take({ uncleanLap: 2 })).library.sectorConsistency();
  assert.deepEqual(unclean?.sectors.map((entry) => entry.laps), [2, 2, 2]);
  const partial = libraryOf(take({ uncleanLap: 2, uncleanFrom: 3 })).library.sectorConsistency();
  assert.deepEqual(partial?.sectors.map((entry) => entry.laps), [2, 2, 2], 'one invalid crossing invalidates the whole lap');
});

test('a route without sector lines keeps its fixed sections', () => {
  const text = take().split('\n').map((line) => line.split(',').slice(0, 8).join(',')).join('\n');
  const { library } = libraryOf(text);
  assert.equal(library.gameSectors.known(), false);
  assert.equal(library.sectorConsistency(), null);
  assert.ok(library.sections().length >= 2);
});
