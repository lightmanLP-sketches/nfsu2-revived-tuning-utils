# REG-0085 — Stacked resize grip could appear at the top-right

- **Area:** live telemetry / stacked overlay resize grip
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/recorder-panel.test.ts` (resize grip CSS assertions)

## Symptom

The stacked overlay's diagonal resize grip appeared at the top-right of the window instead of the bottom-right when parts changed and the window height changed.

## Fix

The grip keeps explicit `top:auto; left:auto; right:4px; bottom:4px` for both stacked and free layouts, so bottom/right anchoring always wins over any inherited top/left rule and follows the current box height.
