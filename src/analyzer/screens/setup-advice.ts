// The Setup advice section of Tuning: one block per finding, how sure it is, and how
// the advice is made. The findings come from features/setup-advice.ts.
import { esc } from '../format';
import type { Advice, AdviceSource, Confidence, SetupAdvice } from '../features/setup-advice';

export const CONFIDENCE_WORDS: Record<Confidence, [word: string, meaning: string]> = {
  high: ['Strong', 'Strong, repeated evidence and a direct, well-known fix'],
  medium: ['Likely', 'Clear evidence; the fix is the usual one but the game may weigh it differently'],
  low: ['Worth a try', 'Some evidence; check it with a recording before and after'],
};
const SOURCE_WORDS: Record<AdviceSource, string> = {
  race: 'race-car setup practice',
  game: "the game's own description of the setting",
  both: "race-car setup practice, the game's description of the settings",
};
const HOW_IT_IS_MADE = `<details class="advhow note"><summary>How this advice is made</summary>
<p><b>Setup advice is experimental.</b> Every suggestion starts from something your recordings measured, named under it: lock-ups per axle and the reported brake torque split, how hard the car slows with hot brakes, under- and oversteer by corner phase and speed, wheelspin, how often the suspension reaches its maximum recorded compression, time off the road, full steering lock (not with keyboard steering, where every press is full lock), the rev limiter in top gear, where the engine spends its full-throttle time, and the nitrous left.</p>
<p>The change that goes with each finding comes from two places. <b>The game</b>: what Need for Speed Underground 2's tuning menu says each setting does (softer suspension slides more, stiffer grips with more understeer; more front tire grip gives more oversteer; lowering and downforce help cornering, raising the car helps off the road; nitrous trades power against duration; ECU and turbo set the torque at each rpm; gear ratios trade acceleration against top speed; each kind of tuning needs its upgrade). <b>Race-car setup practice</b>: the usual cause and effect of sway bars, springs, brake bias and downforce on under- and oversteer at corner entry, mid-corner and exit, and of brake bias on lock-ups.</p>
<p>The game does not publish its handling model, so these are rules of thumb, not certainties. Each item says how sure it is (Strong, Likely, Worth a try). Suggestions never contradict each other: where two findings pull one setting in opposite directions, the more certain one keeps it and the other says what was left out and why. A setting that needs an upgrade you do not have says so. Change one thing at a time, record again, and check <b>What each change did</b>.</p></details>`;
const NOTHING_FOUND =
  '<p>Nothing stands out: no axle locks more than the other, no fade, the balance is within normal, little wheelspin, the suspension has travel left and the gearing fits the track. Leave the setup and work on the driving.</p>';

export const EXPERIMENTAL_BADGE = (tip: string): string => '<span class="xbadge" title="' + esc(tip) + '">Experimental</span>';

function item(advice: Advice): string {
  const [word, meaning] = CONFIDENCE_WORDS[advice.confidence];
  const tries = advice.moves.length
    ? '<p class="try"><b>Try</b>, one at a time: ' + esc(advice.moves.map((move) => move.text).join('; ')) + '.</p>'
    : '<p class="try dim">Every change for this pulls against a more certain finding: sort that one out first.</p>';
  return (
    '<div class="adv"><div class="advhead"><b>' + advice.area + '</b> · ' + esc(advice.title) + '<span class="conf ' + advice.confidence + '" title="' + meaning + '">' + word + '</span></div>' +
    '<p class="why">' + esc(advice.why) + '</p>' + tries +
    (advice.dropped.length ? '<p class="dim">Left out: ' + esc(advice.dropped.join('; ')) + '.</p>' : '') +
    '<p class="src dim note">Based on ' + SOURCE_WORDS[advice.source] + ' and your recordings.</p></div>'
  );
}

export function setupAdviceHtml(advice: SetupAdvice): string {
  return '<div class="card advice">' + (advice.items.length ? advice.items.map(item).join('') : NOTHING_FOUND) + HOW_IT_IS_MADE + '</div>';
}
