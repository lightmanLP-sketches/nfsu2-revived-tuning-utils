# REG-90024 — The standalone analyzer opened empty: its database had a new name

- **Status:** fixed
- **Area:** analyzer / standalone page, storage
- **Source:** `src/common/storage/IndexedDbBackend.ts`, `src/analyzer/standalone.ts`
- **Guard:** `src/meta/tests/target-build-split.test.ts`

## What regressed

HIST-0053 gave the shared database one name, `blackbox`. The standalone analyzer had kept its recordings and settings in `blackbox-analyzer`. Opened after the update it
showed the empty page in the standard theme; everything was still on the disk, under the name nobody asked for any more. (Seen by opening 5.9.0 with a saved recording and then
the new build at the same address. HIST-0053 gives up the userscript's old values on purpose; the analyzer is not mentioned there.)

## Fix

At its first start the analyzer copies what the former database has, entry by entry; what is in the new one stays. A mark keeps it from doing so again. The former
database is left as it is, for going back to an older version.
