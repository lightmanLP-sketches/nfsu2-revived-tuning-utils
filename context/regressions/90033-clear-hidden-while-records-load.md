# REG-90033 — Clear was unavailable while saved recordings were loading

- **Status:** fixed
- **Area:** analyzer / clear, loading
- **Source:** `src/analyzer/ui/clear-panel.ts`, `src/analyzer/ui/frame.ts`, `src/analyzer/ui/start.ts`
- **Guard:** `src/meta/tests/analyzer-clear-loading.test.ts`

## What regressed

While saved recordings were still being read at startup, the Clear button was hidden and the
loading pass could not be cancelled. On a large library the user had to wait before being
able to clear data.

## Fix

Clear stays available while records load; clearing recordings stops the unfinished reading
pass and empties the store. The loading state and source guards are covered by the clear
loading test.
