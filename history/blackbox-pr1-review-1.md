# Blackbox PR1 review 1 — comma-sanitising regression

Date: 2026-12-15
Branch: `experimental/blackbox-3.3.0-recorder`
Base: `6e680b9` (PR1 imported from `BLACKBOX-2.0-complete.zip`)
Scope: `src/lib/csv.ts`

## Regression

PR1 made every cell pass through:

```ts
String(value).replace(/\s*[,\r\n]+\s*/g, ' ')
```

`cellText()` runs for **every recorded cell on every row** (~106 columns at
about 60 Hz). That put a string conversion and a global regex on numbers and
booleans, which cannot contain a comma, and on ordinary strings that have none.

The feed contract (`feeds.txt`) only leaves room for delimiters in localized
display names (`race.name`, `car-info.name`); the other text fields are fixed
enums or identifiers. The old per-cell regex was therefore paying a hot-path
cost for a theoretical edge case.

## Fix

- Numbers and booleans keep the plain `String(value)` path and never touch a
  regex or a scanner.
- Strings first check `indexOf(',')`, `indexOf('\n')`, `indexOf('\r')`; the
  common case returns the original string unchanged.
- Only a string that actually contains a delimiter is scanned manually.
  Runs of comma/CR/LF and surrounding ASCII whitespace become one space, so a
  race name cannot shift CSV columns. No regex is used.

## Verification

- `test/recorder-race-data.test.ts` — "a name with a comma does not add a
  column" still passes.
- `npm test`: 33 passing.
- `npm run build:check`: clean after rebuilding `build/nfsu2-blackbox.user.js`.
