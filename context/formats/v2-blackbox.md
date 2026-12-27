# v2-blackbox

- Format: `v2-blackbox`
- Version: 2
- Status: stable

Blackbox v2: feed field names plus EXTRA_FIELDS and info.* snapshots. Kept readable; no new fields are added to this version.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the lists below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

## Locked CSV fields

```text
time
dt
carModel
carKey
speed
speedFwd
distance
rpmIdle
rpmRedline
rpmMax
manual
steerAngle
engineLoad
nitrousOn
turbo
pos.0
pos.1
pos.2
vel.0
vel.1
vel.2
accel.0
accel.1
accel.2
angVel.0
angVel.1
angVel.2
airborne
slipAngle
race.lastLap
race.lap
race.progress
race.driftScore
race.kind
race.name
race.laps
events.impacts
events.impactDv
events.impactSpeed
events.impactWith
events.impactDir.0
events.impactDir.1
events.impactDir.2
events.landings
events.landingAir
events.landingSpeed
events.resets
events.repairs
events.nitrousStarts
events.shiftsUp
events.shiftsDown
wheels.slipLong.0
wheels.slipLong.1
wheels.slipLong.2
wheels.slipLong.3
wheels.slipLat.0
wheels.slipLat.1
wheels.slipLat.2
wheels.slipLat.3
wheels.susp.0
wheels.susp.1
wheels.susp.2
wheels.susp.3
wheels.surface.0
wheels.surface.1
wheels.surface.2
wheels.surface.3
race.reverse
track
map
district
state.finished
wheels.ground.0
wheels.ground.1
wheels.ground.2
wheels.ground.3
```

## Locked JSONL fields

```text
time
dt
carModel
carKey
speed
speedFwd
distance
rpmIdle
rpmRedline
rpmMax
manual
steerAngle
engineLoad
nitrousOn
turbo
pos.0
pos.1
pos.2
vel.0
vel.1
vel.2
accel.0
accel.1
accel.2
angVel.0
angVel.1
angVel.2
airborne
slipAngle
race.lastLap
race.lap
race.progress
race.driftScore
race.kind
race.name
race.laps
events.impacts
events.impactDv
events.impactSpeed
events.impactWith
events.impactDir.0
events.impactDir.1
events.impactDir.2
events.landings
events.landingAir
events.landingSpeed
events.resets
events.repairs
events.nitrousStarts
events.shiftsUp
events.shiftsDown
wheels.slipLong.0
wheels.slipLong.1
wheels.slipLong.2
wheels.slipLong.3
wheels.slipLat.0
wheels.slipLat.1
wheels.slipLat.2
wheels.slipLat.3
wheels.susp.0
wheels.susp.1
wheels.susp.2
wheels.susp.3
wheels.surface.0
wheels.surface.1
wheels.surface.2
wheels.surface.3
race.reverse
track
map
district
state.finished
wheels.ground.0
wheels.ground.1
wheels.ground.2
wheels.ground.3
```

## Added fields

None after this version was locked. Baseline field decisions: `context/history/0018-0018-compat-format-design.md`.
