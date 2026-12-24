// What to know before a changed save goes back into the game: the steps, how it works, the risks.
// Shown beside the buttons, and not hidden with the other notes when the analyzer is decluttered.

const STEPS = [
  '<b>Get your save.</b> On nfsu2.xyz quit the game (or close the tab it runs in), open <b>Saves</b> and press <b>Download backup</b>. You get a zip.',
  '<b>Keep that zip.</b> It is your way back if you do not like the result. Do not delete or overwrite it.',
  '<b>Load it here</b>: press <b>Load your save</b>, or drop the zip anywhere on this page.',
  '<b>Pick the car and the race type.</b> The game keeps a separate tune for Circuit and Sprint, Drag, Drift, Street X and URL.',
  '<b>Move the sliders</b> in the tune planner. You can start from the tune in your save or from one of your recordings.',
  '<b>Press Save edited profile.</b> You get a new zip; the one you loaded is not changed.',
  '<b>Put it in the game.</b> On nfsu2.xyz, with the game closed: <b>Saves</b>, <b>Restore</b>, pick the new zip and confirm.',
  '<b>Check it.</b> Start the game, load your profile and open the Dyno for that car: the sliders should stand where you put them. Then drive it.',
];
const HOW = [
  'A save holds every car you own, and for each car one Dyno tune per race type: 41 slider positions.',
  'Only the tune you pick is changed. Money, parts, paint, career and every other tune stay exactly as they are.',
  'The checksums that tell the game the file is sound are made again, and so is the mark that ties garage slots 6 to 10 to your profile.',
  'The sliders cannot leave the game’s own limits for the parts on that car, and the ECU and turbo columns trade torque with each other as they do in the game. Nothing here goes beyond what you could set on the Dyno by hand.',
  'Everything happens in this browser. Your save is not sent anywhere, and it is forgotten when you close the analyzer.',
];
const RISKS = [
  '<b>Progress since the backup is lost.</b> Restore puts back the save as it was when you downloaded it, with the new tune. Download a fresh backup right before you edit, and do not play in between.',
  '<b>Full backup replaces everything</b> in that browser: all profiles, the game’s options and the site’s settings. <b>Edited profile</b> replaces only that one profile.',
  '<b>Cloud saves:</b> if the site asks which version to keep after a Restore, choose the one in this browser, or the cloud copy overwrites your edit.',
  '<b>Racing online:</b> the site bans players who race with cheat tools. A tune made here is one you could have set yourself, but the site does not say how it sees edited saves. Ask its team before you race online with one.',
  '<b>This is experimental.</b> It was checked against the game’s own code and the way the site reads a save. If the game says it cannot load the profile, or something looks wrong, restore the zip from step 1.',
  'Only for the unmodded game’s cars, and for saves of the site or of the PC game’s version 1.2. Anything else is refused rather than guessed at.',
];

const items = (list: string[]): string => list.map((item) => '<li>' + item + '</li>').join('');

export const SAVE_WARNING =
  '<p class="savewarn"><b>Before you put it in the game:</b> keep the backup you downloaded, and do not play between downloading it and restoring the new file, or that progress is lost.</p>';

export function saveHelpHtml(isOpen: boolean): string {
  return (
    '<details class="fold savehelp"' + (isOpen ? ' open' : '') + '><summary>How to do it, step by step</summary><div><ol>' + items(STEPS) + '</ol></div></details>' +
    '<details class="fold savehelp"><summary>How it works</summary><div><ul>' + items(HOW) + '</ul></div></details>' +
    '<details class="fold savehelp"' + (isOpen ? ' open' : '') + '><summary>What can go wrong</summary><div><ul>' + items(RISKS) + '</ul></div></details>'
  );
}
