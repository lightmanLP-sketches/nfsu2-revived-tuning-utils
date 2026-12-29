# Save picker observation: resolved, then Illegal invocation, then ZIP fallback

Date: 2026-12-29

## Raw observation

User tested the built Tampermonkey userscript `build/blackbox/script/nfsu2-blackbox.user.js` on the game page in Chrome. Save format was ZIP.

Console output, verbatim:

```
[save-debug] picker resolved= true
[save-debug] picker failed= TypeError Failed to execute 'showSaveFilePicker' on 'Window': Illegal invocation
[save-debug] fallback start; format= zip
```

## What the log lines were

Temporary debug inserted into `BrowserDownload.saveTake()` through the source, built into the userscript artifact, then removed from source:

- `picker resolved= true` — `saveDialog()` returned a truthy bound picker function.
- `picker failed= TypeError ... Illegal invocation` — calling that picker threw synchronously/as a rejected call; it was not `AbortError`.
- `fallback start; format= zip` — the `catch` let the error through to the fallback path, which starts building the ZIP immediately without a Save dialog.

## Observed behavior before the fallback

- No `showSaveFilePicker` window appeared.
- The panel showed `SAVING...`.
- The user reported that it was not stuck: the archive compression was running.
- The user expected the picker before any archive work.

## Contradiction with the sandbox tester

The standalone userscript sandbox tester (same Tampermonkey/Chrome/page environment):

- resolved the picker through a scope described as `isUnsafeWindow: true`;
- called the bound picker successfully;
- showed the native Save dialog in all four tested paths;
- never produced `Illegal invocation`.

The full-call replica in that tester also reached the picker and showed the dialog without `Illegal invocation`.

## Open question

Why does the built Blackbox userscript's `saveDialog()` resolve to a truthy picker that throws `Illegal invocation`, while the sandbox tester resolves a working page picker in the same browser and manager?

No cause or fix is recorded here yet; this entry records the observed evidence first.
