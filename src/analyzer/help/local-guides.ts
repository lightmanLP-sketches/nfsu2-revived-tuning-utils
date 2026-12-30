// Local page guides: short, skippable tours tied to one screen, offered once when
// their data is ready and available again from the Guide button on that page.
import type { GuideContext, TourStep } from './tour-steps';

export type GuideId = 'laps' | 'start-finish' | 'versus' | 'corners' | 'driving' | 'tuning';

export interface GuideScenario {
  id: GuideId;
  /** the tab whose Guide button opens this guide; absent for a dialog guide */
  pageTab?: string;
  /** tabs where the guide can be offered; omitted: every data tab */
  tabs?: readonly string[];
  /** when the page has enough data to be worth offering automatically */
  ready: (context: GuideContext) => boolean;
  steps: readonly TourStep[];
}

const DATA_TABS = [
  'overview',
  'results',
  'laps',
  'versus',
  'groups',
  'corners',
  'charts',
  'driving',
  'tuning',
  'export',
];

const hasComplete = (context: GuideContext, count: number): boolean => context.valid.length >= count;

export const LOCAL_GUIDES: readonly GuideScenario[] = [
  {
    id: 'laps',
    pageTab: 'laps',
    ready: (context) => hasComplete(context, 2),
    steps: [
      {
        target: '#view table',
        title: 'Your laps and runs',
        text: 'This table lists every lap or run of this route: time, gap or speed. Recordings below rename or delete files; leaving out is Laps/Runs counted in the dock.',
      },
      {
        target: '#matrixCols',
        title: 'Section by section',
        text: 'The grid is split into sections. Change Columns to Corners to see the same numbers corner by corner.',
        action: { event: 'change', selector: '#matrixCols', value: 'corners', auto: true },
      },
      {
        target: '#secView',
        title: 'Behind the fastest',
        text: 'Choose Value: Behind the fastest to see time lost in every corner. Blue is best, red is worse; headings sort and hovering shows details. Then press Next.',
        action: { event: 'change', selector: '#secView', value: 'gap' },
      },
      {
        target: '#dock [data-act="count"]',
        title: 'Incomplete runs',
        text: 'incomplete means the recording did not reach the route finish. Check Start & finish… or Finish at…, or leave the recording out with Runs.',
        side: true,
        when: (context) => context.segments.some((segment) => !segment.complete),
      },
      {
        target: '[data-showsec="Where the time goes"]',
        title: 'Show where time goes',
        text: 'Where the time goes starts hidden on this screen. Open it from Also on this screen, then press Next.',
        action: { event: 'click', selector: '[data-showsec="Where the time goes"]', auto: true },
      },
      {
        target: '#view [data-watch]',
        title: 'Where the time goes',
        text: 'This table shows each lap’s biggest loss and ▶ Watch. Press Watch on a row to open that moment in Replay, then press Done.',
        action: { event: 'click', selector: '[data-watch]' },
      },
    ],
  },
  {
    id: 'start-finish',
    tabs: DATA_TABS,
    ready: (context) =>
      context.runs.length > 1 &&
      (context.runs.some((run) => run.trim) ||
        new Set(context.runs.map((run) => run.fin ?? 'auto')).size > 1 ||
        context.segments.some((segment) => !segment.complete)),
    steps: [
      {
        target: '#cropedit',
        title: 'Start & finish',
        text: 'Open ✂ Start & finish… to set the timed stretch by hand; the recording file is not changed. Open it now, or Skip.',
        action: { event: 'click', selector: '#cropedit', auto: true },
      },
      {
        target: '#cropbody',
        title: 'Inside Start & finish',
        text: 'Start and finish are in metres. The ± buttons move by metres or time, Set finish to match fits a game time, and Apply changes only the analysis. Try a control, then Next.',
      },
      {
        target: '#crop',
        title: 'Auto-crop',
        text: 'Auto-crop start and finish finds the start and finish automatically from movement. It is automatic cutting, not aligning recordings.',
      },
      {
        target: '#startmode',
        title: 'Common and Full',
        text: 'Start: Common trims the beginning to where every recording is present; Full trims nothing and waits for the later recording. This is separate from Auto-crop.',
      },
      {
        target: '#finbox',
        title: 'Finish at and Auto',
        text: 'If finishes do not line up, enter the shortest common km in Finish at; it applies to all runs. Auto clears the manual finish; shorter runs stay incomplete.',
      },
    ],
  },
  {
    id: 'versus',
    pageTab: 'versus',
    ready: (context) => hasComplete(context, 2),
    steps: [
      {
        target: '#versuspair',
        title: 'Two laps, side by side',
        text: 'Pick any two laps or runs of this route, then press ⇄ to swap them. The colours follow; the comparison stays the same. Then press Next.',
        action: { event: 'click', selector: '[data-act="swap"]' },
      },
      {
        target: '#view .card',
        title: 'The verdict',
        text: 'Who is faster and by how much, then where one gained or lost it and why: braking, throttle, the line. Each row can open that corner.',
      },
      {
        target: '#view canvas',
        title: 'Where the gap changes',
        text: 'The speed and gap charts show where the advantage changed hands. Point at a place to see the moment it happened.',
      },
      {
        target: '#view [data-watch]',
        title: 'See it happen',
        text: 'Press Watch beside a corner or row to open Replay at that moment and see the reason yourself, then press Done.',
        action: { event: 'click', selector: '[data-watch]' },
      },
    ],
  },
  {
    id: 'corners',
    pageTab: 'corners',
    ready: (context) => hasComplete(context, 1),
    steps: [
      {
        target: '.strip',
        title: 'Every corner',
        text: 'Each button is a detected corner: T1, T2 and so on. The redder its underline, the more time there is between your best and worst shown laps in that corner. Pick one to open it below.',
      },
      {
        target: '#closeup',
        title: 'Pick a corner',
        text: 'The heading names the corner. Previous and Next move through them (← and → too); Watch the whole field opens Replay at this corner, and Save picture keeps the close-up.',
      },
      {
        target: '.card.stage',
        title: 'The lines through it',
        text: 'See each lap’s line, where it braked and got back on the throttle. True size keeps the road width honest, ×2 and ×4 spread lines apart; Highlight isolates one car. Press Play now to watch the corner, then Next.',
        action: { event: 'click', selector: '[data-go]' },
      },
      {
        target: '#view table',
        title: 'What the corner cost',
        text: 'Each lap’s time and gap, entry, slowest and exit speeds, where it braked and went full throttle, and how its apex compares. Hover a heading for what the number means; the best time is marked.',
      },
      {
        target: '#avgmode',
        title: 'Average through each corner',
        text: 'Each on its own compares laps car by car; Against everyone’s average shows how one lap or car does against every complete run of the route. The speed chart above and Biggest losses below point to where time is won or lost.',
      },
      {
        target: '#corner-manual',
        title: 'Pick your own stretch',
        text: 'Any stretch can get the same close-up and numbers as a detected turn: click its start and end on the map, or type the distances, name it and press Add.',
      },
    ],
  },
  {
    id: 'driving',
    pageTab: 'driving',
    ready: (context) => hasComplete(context, 1),
    steps: [
      {
        target: '#part-technique',
        title: 'Technique',
        text: 'How you drive every lap or run: throttle, braking, wheelspin, locks and coasting. Red cells are clearly worse than your fastest; find habits that cost time.',
      },
      {
        target: '#part-gears-shifting',
        title: 'Gears & shifting',
        text: 'Pick the car; all its recordings are used. See the engine curve, pull in each gear and shift advice: Shift at, Lands at, how it was worked out, what you do.',
      },
      {
        target: '#part-car-grip',
        title: 'Car & grip',
        text: 'Handling balance, the grip circle lap by lap and how the suspension behaves: whether the car has enough grip and what it does in corners.',
      },
      {
        target: '#part-nitrous',
        title: 'Nitrous use',
        text: 'How many bursts each lap or run used, how long nitrous burned and how much speed it added. Open Every burst to see each one.',
      },
      {
        target: '#part-start',
        title: 'Race starts',
        text: 'Every recorded race start on this route side by side: how the car left the line and what the recording shows.',
      },
    ],
  },
  {
    id: 'tuning',
    pageTab: 'tuning',
    ready: (context) => context.hasSave || context.segments.some((segment) => segment.run.info),
    steps: [
      {
        target: '#tune-advice',
        title: 'Setup advice',
        text: 'Suggestions for this car’s tune, each naming what was measured and why it should help. Experimental: check every change with a new recording.',
      },
      {
        target: '#tune-changes',
        title: 'What each change did',
        text: 'Each tune change against the one before, best against best. A diff of what changed and the time gained or lost; open Numbers against the one before too.',
      },
      {
        target: '#tune-planner',
        title: 'Tune planner',
        text: 'Move the Dyno sliders here and see what the engine, gears and brakes become before you set them in the game. Move one slider now, then press Next.',
        action: { event: 'input', selector: '[data-plan]' },
      },
      {
        target: '#tune-records',
        title: 'The rest of Tuning',
        text: 'Time trend, the tune diff on every recording, Tunes tried, Performance tests and your game save are here when you need them.',
      },
    ],
  },
];

export const localGuideFor = (id: GuideId): GuideScenario | undefined => LOCAL_GUIDES.find((guide) => guide.id === id);

/** The guide a page's Guide button opens (a dialog guide has none). */
export const pageGuideFor = (tab: string): GuideScenario | undefined => LOCAL_GUIDES.find((guide) => guide.pageTab === tab);

/** Guides that may be offered automatically on this tab, page-specific first. */
export function offersForTab(tab: string): GuideScenario[] {
  const matches = (guide: GuideScenario): boolean => (guide.tabs ? guide.tabs.includes(tab) : !guide.pageTab || guide.pageTab === tab);
  return [...LOCAL_GUIDES.filter((guide) => matches(guide) && guide.pageTab === tab), ...LOCAL_GUIDES.filter((guide) => matches(guide) && !guide.pageTab)];
}
