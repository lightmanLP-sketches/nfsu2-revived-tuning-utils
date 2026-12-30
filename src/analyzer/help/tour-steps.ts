// What the guided tour shows, in order. A step whose screen or data is missing stays
// in the guide as dimmed text with a not-applicable note; a step that asks for an
// action waits for that real interaction or a skip. Local page guides reuse the same
// step shape from local-guides.ts.
import type { Run, Segment } from '../model';

/** A real interaction a step can require before moving on. */
export interface GuideAction {
  event: 'click' | 'change' | 'input';
  /** the control the interaction must land on */
  selector: string;
  /** change/input only: the value it must become */
  value?: string;
  /** follow on by itself when the next step continues this same interaction */
  auto?: boolean;
}

/** What a guide may know about the current page, for data-ready triggers and conditional steps. */
export interface GuideContext {
  tab: string;
  segments: readonly Segment[];
  valid: readonly Segment[];
  runs: readonly Pick<Run, 'id' | 'fin' | 'trim'>[];
  hasSave: boolean;
}

export interface TourStep {
  /** the screen it is on; none: visible on every screen */
  tab?: string;
  /** the control it is about, the first matching element that is on the page */
  target: string;
  title: string;
  text: string;
  /** when set, the step waits for this interaction (Skip still works) */
  action?: GuideAction;
  /** put the card beside the control instead of below it (dock menus open below) */
  side?: boolean;
  /** step is dimmed as not applicable when this is false for the current data */
  when?: (context: GuideContext) => boolean;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: '#drop:not([hidden]), #add:not([hidden])',
    title: 'Your recordings',
    text: 'In the game, press Record on the BLACKBOX window, drive, then Stop and Save. Drop the saved files anywhere on this page, or pick them here. Laps and routes are sorted out for you, and nothing leaves your computer.',
  },
  {
    target: '#nav',
    title: 'The screens',
    text: 'From your results to sharing them. The keys 1 to 9 jump to a screen, [ and ] go one back and one on.',
  },
  {
    target: '#layout .bar',
    title: 'Route and car',
    text: 'Route picks the route: recordings of other routes stay loaded but are hidden here. Car only filters by car.',
  },
  {
    target: '#cropedit',
    title: 'Cut the timed stretch',
    text: 'A recording can be cut. ✂ Start & finish… sets the timed stretch to the metre; the file itself is not changed.',
  },
  {
    target: '#crop',
    title: 'Auto-crop',
    text: 'Auto-crop start and finish finds the start and finish by itself from movement. It is automatic cutting, not aligning recordings.',
  },
  {
    target: '#startmode',
    title: 'Common, Full and the finish',
    text: 'Start: Common cuts the beginning to where every recording is present; Full cuts nothing. If finishes differ, type the shortest common km in Finish at; Auto returns to automatic.',
  },
  {
    target: '#refsel',
    title: 'The reference',
    text: 'The lap everything is measured against: gaps, colours, time lost. Auto picks the fastest; pick another or None now to see the numbers change, then press Next.',
    action: { event: 'change', selector: '#refsel' },
  },
  {
    target: '#dock [data-act="count"]',
    title: 'Which laps count',
    text: 'Open this to leave out whole recordings, single laps or runs everywhere. ⊘ leaves one out, nothing is deleted. Open it now, then press Next.',
    action: { event: 'click', selector: '#dock [data-act="count"]' },
    side: true,
  },
  {
    tab: 'overview',
    target: '#view .tiles',
    title: 'Start here',
    text: 'Your best, your typical time and the best lap your own pieces add up to. Further down: the leaderboard and where to find time.',
  },
  {
    target: '#dock [data-act="disp"]',
    title: 'Display',
    text: 'Display hides and brings back sections on this screen. Hidden sections wait in the bar at the bottom and are not lost.',
    side: true,
  },
  {
    target: '.morebar',
    title: 'Also on this screen',
    text: 'The bar at the bottom lists extra sections and actions of this screen.',
  },
  {
    tab: 'corners',
    target: '#view canvas',
    title: 'Corner by corner',
    text: 'Every corner from above, on the game’s own road, with the lines you drove, where you braked and what it cost. ← and → go through the corners.',
  },
  {
    tab: 'replay',
    target: '#ghost',
    title: 'Race your own laps',
    text: 'The laps you picked, side by side as ghosts. Space plays, ← and → step a second. Display and video, under it, has the cameras’ options and saves a video.',
  },
  {
    tab: 'driving',
    target: '#view .card',
    title: 'How you drove',
    text: 'Technique, gears and shifting, grip and balance, nitrous and starts: what you did, and what the car did with it.',
  },
  {
    tab: 'tuning',
    target: '#view .card, #view details',
    title: 'The car (experimental)',
    text: 'What tune was on the car, setup advice, what each change did, a planner for the Dyno sliders, and your game save.',
  },
  {
    tab: 'export',
    target: '#view .grid',
    title: 'Show it to others',
    text: 'PDF reports, pictures, a video, or one file with everything in it that opens in any browser.',
  },
  {
    target: '#preset',
    title: 'How much you see',
    text: 'Simple shows your times and the ghost race, Detailed adds corners, charts and tuning, Full is everything. Custom lets you pick the screens yourself, on Settings.',
  },
  {
    target: '#helpbtn',
    title: 'When something is unclear',
    text: 'Every (?) explains what it stands beside. Help & guide has all of it in one place, including this tour and the guides for each screen.',
  },
];
