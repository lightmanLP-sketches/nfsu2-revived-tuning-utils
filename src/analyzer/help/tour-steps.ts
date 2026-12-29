// What the guided tour shows, in order. A step without its screen (hidden in this view) or
// without its control (nothing loaded yet) is left out, so every view has its own tour.

export interface TourStep {
  /** the screen it is on; none: visible on every screen */
  tab?: string;
  /** the control it is about, the first of these that is on the page */
  target: string;
  title: string;
  text: string;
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
    target: '#preset',
    title: 'How much you see',
    text: 'Simple shows your times and the ghost race, Detailed adds corners, charts and tuning, Full is everything. Custom lets you pick the screens yourself, on Settings.',
  },
  {
    target: '#layout .bar',
    title: 'What you are looking at',
    text: 'The route and the car. Start & finish sets the timed stretch to the metre, if a time differs from the game’s.',
  },
  {
    tab: 'overview',
    target: '#view .tiles',
    title: 'Start here',
    text: 'Your best, your typical time and the best lap your own pieces add up to. Further down: the leaderboard and where to find time.',
  },
  {
    tab: 'overview',
    target: '#dock .lapsbox:last-of-type',
    title: 'Which laps count',
    text: 'Pick the laps to look at, on every screen. Leave out warm-up laps and crashes with ⊘.',
  },
  {
    tab: 'overview',
    target: '#dock select',
    title: 'The reference',
    text: 'The lap everything is measured against: gaps, colours, time lost. Your fastest one, unless you pick another.',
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
    text: 'Braking, throttle, gears, grip and balance: what you did, and what the car did with it.',
  },
  {
    tab: 'tuning',
    target: '#view .card, #view details',
    title: 'The car (experimental)',
    text: 'What tune was on the car, how your times moved with it, and a planner for the Dyno sliders. It can open your game save too.',
  },
  {
    tab: 'export',
    target: '#view .grid',
    title: 'Show it to others',
    text: 'PDF reports, pictures, a video, or one file with everything in it that opens in any browser.',
  },
  {
    target: '#helpbtn',
    title: 'When something is unclear',
    text: 'Every (?) explains what it stands beside. Help & guide has all of it in one place, and this tour again.',
  },
];
