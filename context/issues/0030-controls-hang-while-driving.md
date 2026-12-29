# ISSUE-0030 — The controls hang while driving: at delta saves, at finishes and in the middle of a race

- **Kind:** issue
- **Source:** developer
- **Status:** fixed
- **Area:** delta times / storage / live telemetry / free layout / game input

## Complaint

Developer (Discord, 2026-12-29):

> free-roam deltas (and maybe deltas in general) hangs controls when delta saves. on finishes and in free roam with
> deltas. its webgpu racing game port. so I drive with WASD, and WASD doesnt work, last pressed button stuck's for game

> in free roam it happends when free-roam deltas save, I actually checked it by toggling it on and off
> in races its where he write deltas, on finishes
> and also might ocur on manual record save, but I fixed it pretty much already

User (2026-12-29), with the extension:

> I use the browser one and I also get the freezes

> It happens randomly, in races, in free roam, everywhere.

> i had it happened to me mid race [...] when the lap ended? no, literally mid race, random corners

## Conclusion

Two causes with the same symptom, both outside what deferring the page's own work can reach (HIST-0056):

- the free layout asked the graphics card for the pixels of its parts, 8 times after a part appeared and then every
  10 s (REG-90021): the finishes, the free roam times and the random corners, in every build
- a userscript manager writes everything a script has stored again for one value, in the browser's own process
  (REG-90022): every delta save in the userscript build. HIST-0053 moved that build to IndexedDB in the meantime

Not reproduced: a key lost for good. In every run each key reached the page, up to 0.56 s late.

Measured on a mock game page, not in the game: a real Chrome with accelerated canvases (Mesa in software) and a worker that keeps
the card busy like the game does; the game itself needs a graphics card this work had not. What is left to confirm is a drive in the game with
both builds.
