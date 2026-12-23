# Dyno sliders: what the game reports against what its Dyno shows

Evidence of 19 and 20 December 2026. Read this before showing a slider value anywhere.

**Finding: the reported numbers cannot be turned into the values on the in-game Dyno.**
`car-info` carries every slider as -1 to 1 (`dyno.sliders.*`). The in-game Dyno shows
values in its own units, and a slider that is maxed in the game can be reported as 0.
No recording exists yet of the same tune that was photographed, so no conversion could
be worked out.

## The in-game Dyno, one car (screens of 20 December 2026)

| Screen | Shown in the game |
|---|---|
| Lowering | front -4.13, rear 0.38 (cm) |
| Springs | front 3.65, rear 9.96 |
| Shocks | front 0.03, rear 0.03 |
| Sway bar | front 10.00, rear 0.05 |
| Steering ratio | 1.20 |
| Gear ratios | speeds per gear 76.8, 134.1, 195.0, 234.0, 277.2, 331.2 km/h; final drive 3.94 |
| Downforce | front 10, rear 10 |
| Tire grip | front 10, rear 10 |
| Brake bias | 0.26, between Rear and Front |
| ECU, turbo | N·m added or taken per 1,000 rpm band |
| Nitrous | torque against duration |

The recording at hand (19 December) was another tune: its final drive was 3.99.

## What follows

- Gear speeds on the game's screen are counted at the **red line** (8,500 rpm on this
  car), not at the limiter. The Dyno card counts them the same way.
- Brake bias runs from **Rear** to **Front**. The measured brake force split
  (`wheel_brake_torque_*`) is independent of the slider and is shown on its own.
- No reported slider value is shown anywhere. The Dyno card (experimental) shows the values the
  driver typed from the game's Dyno; elsewhere only *which* sliders changed is named.
- On those screens springs, shocks, sway bars, tire grip and downforce run from 0 to 10, so typed
  values get a slider. The ranges of lowering, steering ratio and brake bias are not known: number only.
- The Ask Claude data leaves the values out and says why.

## To settle it

Record one lap, open the Dyno without changing anything, and photograph all its screens.
Two such pairs with different values are enough to test a straight-line mapping per slider.
