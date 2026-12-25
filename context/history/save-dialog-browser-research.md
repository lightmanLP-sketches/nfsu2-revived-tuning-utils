# Save dialog research — `showSaveFilePicker`, browser download prompts, PR #13

Date: 2026-12-26
Context: BLACKBOX 5.4.1 PR review, commit #13 `c342e77` ("Save asks for a name once; the site follows the Blackbox widget's size").

## Question

Why did BLACKBOX historically ask for a file name before saving, and does the PR's assumption
"Chrome has its own Save window, Firefox does not, so only Chrome should skip BLACKBOX's prompt"
match how browsers actually behave?

## Findings

### `showSaveFilePicker` is not the browser's normal download prompt

- `window.showSaveFilePicker()` belongs to the **File System Access API**. The page calls it directly
  to open an OS Save dialog and receives a file handle; it is not the mechanism behind ordinary
  `<a download>` links.
- Support is limited: desktop **Chrome, Edge, Opera** (Chromium 86+; caniuse global usage ~77% at
  the time of research). **Firefox does not support it. Safari does not support it.**
- It requires a secure context and a user gesture; MDN marks it "Limited availability".
- Support inside custom Chromium shells (Electron, WebView2, stripped Chromium builds) depends on
  the shell, not only on the Chromium version.

Sources:
- MDN: https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker
- caniuse: https://caniuse.com/mdn-api_window_showsavefilepicker
- Chrome developers (File System Access API): https://developer.chrome.com/docs/capabilities/web-apis/file-system-access

### Ordinary browser downloads usually do not ask where to save

Major desktop browsers default to saving directly into the Downloads folder; asking for a location
is an opt-in setting:

- **Chrome:** Settings → Downloads → "Ask where to save each file before downloading" (off by default).
  https://support.google.com/chrome/answer/95759
- **Edge:** Settings → Downloads → "Ask me what to do with each download" (off by default).
  https://www.microsoft.com/en-us/edge/learning-center/how-to-manage-downloads
- **Firefox:** Settings → General → Files and Applications → Downloads → "Always ask you where to save files"
  (off by default).
  https://support.mozilla.org/en-US/questions/1374319
- **Safari:** Settings → General → File download location → "Ask for each download" (default Downloads).
  https://browserhow.com/fix-safari-not-asking-where-to-save-downloads/

Therefore "the browser does not ask where to save" is normal default behavior in mainstream
browsers. The web page cannot query whether the user enabled the browser's own download prompt.

### Confirmed: Firefox can either ask or autosave, and the page can suggest the file name

- Firefox's "Always ask you where to save files" setting controls whether the browser opens its own
  Save As dialog for each download. With it on, the user chooses folder and file name in Firefox's
  dialog; with it off, the file goes silently to the default Downloads folder and the page cannot
  tell which mode is active.
- A page can suggest a file name with `<a download="name.ext">`. This works for same-origin URLs and
  `blob:`/`data:` URLs; MDN notes the download behavior still varies by browser and user settings.
  Chrome, Edge, Firefox and Safari support the suggested filename for blob/same-origin downloads.
- BLACKBOX's fallback `saveFile()` in `src/analyzer/save/host.ts` and `BrowserDownload` already set
  `a.download = filename` before clicking the temporary anchor. So when Firefox autosaves, the file
  gets that suggested name; when Firefox asks, its Save As dialog is prefilled with it and the user
  may rename it or choose another folder.

Sources:
- MDN `HTMLAnchorElement.download`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download
- MDN SVG/HTML download attribute notes (same-origin/blob/data only, user may be prompted):
  https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/download
- Firefox setting: https://support.mozilla.org/en-US/questions/1374319

## What PR #13 does

- `hasSaveDialog()` tests only whether `showSaveFilePicker` exists.
- If it exists, `askTakeName()` returns the suggested name without asking, and `saveTake()` opens the
  File System Access picker. Result: Chrome/Edge always show one OS Save dialog, regardless of the
  browser's own download setting.
- If it does not exist (Firefox, Safari, shells without the API), the new `askName` option defaults to
  on, so BLACKBOX shows `window.prompt('Enter a file name:')`, then downloads through `<a download>`.
  - With the browser's "ask where to save" setting off: one BLACKBOX prompt, then silent download
    into Downloads.
  - With the browser's "ask where to save" setting on: two prompts — BLACKBOX's name prompt followed
    by the browser's own Save As dialog.

## Consequences

- The fallback name prompt is genuinely useful for browser shells that expose neither
  `showSaveFilePicker` nor a download prompt.
- The PR's explanation conflates "browser exposes File System Access save picker" with "browser asks
  where to save downloads". These are different mechanisms.
- For Firefox and Safari users who enabled their browser's "ask where to save" setting, the default
  configuration asks for the name twice. The new "Ask for a file name" option can avoid that only if
  the user discovers and disables it.
- `window.prompt` also does not work in sandboxed contexts (e.g. the analyzer widget iframe); those
  hosts still need their own `askFileName` hook, which the PR leaves intact.

## Options considered for review

1. Keep `showSaveFilePicker` when available; for other browsers make the name prompt opt-in with a
   clear description of when to enable it, or default it off and document how to turn it on for
   shells that neither expose the picker nor ask.
2. Keep the option default on to preserve historical behavior for custom shells, but rename and
   describe it as "Ask for a file name (turn off if your browser already asks where to save)".
3. Do not use the app prompt at all in Firefox/Safari and rely on `<a download>` plus the browser's
   own preference; this loses the file-name question in shells without a picker or download UI.

## Resolution in Review 13

Option 1 was implemented during PR #13 review: `askName` now defaults to `false`, and
`recorderAsksName()` only returns `true` for an explicit stored `true`. `showSaveFilePicker` still
handles Chrome/Edge with one dialog; elsewhere BLACKBOX relies on `<a download>` and the browser's
own autosave/Save As choice, so a browser that already asks does not get a second prompt. The
"Ask for a file name" checkbox remains for silent-saving shells and is off by default.
