# REG-0054 — No video could be made

- **Status:** fixed
- **Area:** analyzer / video
- **Source:** src/analyzer/app/index.ts
- **Guard:** `src/meta/tests/detached-methods.test.ts`

## What regressed

`cameraOpts` is a method of the replay controller that was taken off it (`const { cameraOpts } = replay`),
so `this` was undefined and every video stopped with "Cannot read properties of undefined". It was so
in 4.3.0 as well. The types do not notice this, so the guard searches the whole source for class
methods passed on without their owner.
