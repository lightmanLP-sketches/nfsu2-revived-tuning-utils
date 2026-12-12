# External parts - full report (unlimited excluded)

Scope: every `external-full-*` / `extenal-full-*` CSV except
`external-full-5speed-downhill-unlimited.csv`. **16 runs.**

Same car in both setups; only the gearbox differs (the feed's carKey
changes with the garage slot, not with the car itself).

Units: m/s, metres, m/s^2, rpm. `clean pace` is the average speed over
the teleport-free windows (downhill 0.5-3.3 + 4.0-6.8 km, uphill
2.0-3.9 + 4.5-7.0 km). All runs are included in every mean; the
bad/meh flags are kept in the inventory table only.

The course is a 922 m drop over 7.85 km: every downhill run is a descent and
every uphill run the same climb in reverse. Acceleration is `d(speed)/dt`
(speed is the length of the velocity), full throttle, clean frames only.

## Summary

Same car, same road, only the gearbox differs: 16 runs (9 downhill, 7 uphill),
unlimited excluded.

Downhill the two boxes are separated by about 1 %. The 6-speed's best run is
145.7 s against 147.8 s, and its best clean pace is 210.5 vs 208.4 km/h. That
advantage disappears when the average is taken over all nine downhill runs:
5-speed 203.3 km/h, 6-speed 201.6 km/h, because the 6-speed set is less consistent. So the 6-speed holds the best single attempt, not a clear pace
advantage.

Uphill the picture is closer still. The 6-speed's fastest raw run is 165.1 s and
its best clean pace is 187.1 km/h, while the 5-speed's
best clean run is 167.3 s at 176.4 km/h and its best pace is 183.0 km/h.
Averaged over all runs the 6-speed is 180.9 vs 179.5 km/h, about 0.8 %.

The gearing explains the shape. The 6-speed has an extra, closer ratio and
shorter 2nd-4th (299/201/145 vs 225/154/112), so it records higher acceleration
in those gears (8.39/5.93/4.15 vs 6.30/4.46/2.75 m/s^2 downhill). At the same
road speed that becomes a small edge only in the 45-65 m/s range. First gear
is not helped: the shorter 6-speed 1st spins more and actually records less
acceleration (6.17 vs 7.80 m/s^2). The 5-speed does most of the run in 3rd-4th
and uses 5th briefly; the 6-speed spreads the work over 4th-6th.

Bottom line: no dominant gearbox. The 6-speed owns the best single downhill run
and the best clean pace; the 5-speed owns the best clean uphill time and the
better all-run downhill mean. The difference is about 1 %, smaller than the
spread between runs of the same box on this road. Choose on feel, not on the
stopwatch.


![dashboard](figures/externals_5v6.png)


## 1. Run inventory

| run | setup | dir | time s | dist m | avg km/h | max km/h | top gear | falls | recovery s | clean pace km/h | impacts | hits >6 | flag |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5sp down 1 | 5-sp | down | 147.8 | 7849 | 191 | 286 | 5 | 0 | 0.0 | 207.2 | 33 | 8 | ok |
| 5sp down 2 | 5-sp | down | 161.7 | 7922 | 176 | 286 | 5 | 1 | 6.1 | 195.3 | 25 | 8 | ok |
| 5sp down 3 | 5-sp | down | 157.8 | 7885 | 180 | 275 | 4 | 0 | 0.0 | 202.3 | 33 | 6 | ok |
| 5sp down 4 | 5-sp | down | 150.4 | 7848 | 188 | 287 | 5 | 0 | 0.0 | 208.4 | 34 | 7 | ok |
| 6sp down 1 | 6-sp | down | 163.6 | 7935 | 175 | 291 | 6 | 2 | 14.5 | 195.4 | 36 | 8 | bad |
| 6sp down 2 | 6-sp | down | 146.3 | 7821 | 192 | 283 | 6 | 0 | 0.0 | 204.5 | 43 | 8 | meh |
| 6sp down 3 | 6-sp | down | 163.0 | 7887 | 174 | 285 | 6 | 1 | 5.1 | 196.6 | 34 | 10 | meh |
| 6sp down 4 | 6-sp | down | 154.2 | 7825 | 183 | 281 | 6 | 0 | 0.0 | 201.1 | 27 | 9 | ok |
| 6sp down 5 | 6-sp | down | 145.7 | 7841 | 194 | 285 | 6 | 0 | 0.0 | 210.5 | 40 | 7 | ok |
| 5sp up 1 | 5-sp | up | 177.4 | 7872 | 160 | 256 | 4 | 3 | 21.7 | 178.9 | 12 | 1 | bad |
| 5sp up 2 | 5-sp | up | 167.3 | 7718 | 166 | 260 | 4 | 0 | 0.0 | 176.4 | 23 | 8 | ok |
| 5sp up 3 | 5-sp | up | 172.9 | 7871 | 164 | 253 | 5 | 1 | 3.9 | 183.0 | 26 | 6 | ok |
| 6sp up 1 | 6-sp | up | 169.7 | 7921 | 168 | 266 | 6 | 2 | 15.0 | 177.8 | 24 | 5 | bad |
| 6sp up 1m | 6-sp | up | 165.1 | 7888 | 172 | 265 | 6 | 2 | 8.2 | 187.1 | 17 | 6 | meh |
| 6sp up 2 | 6-sp | up | 172.7 | 7937 | 165 | 258 | 6 | 1 | 4.2 | 178.1 | 22 | 7 | ok |
| 6sp up 3 | 6-sp | up | 168.2 | 7808 | 167 | 261 | 6 | 0 | 0.0 | 180.7 | 20 | 7 | ok |

## 2. Per-direction summary (all runs)

| direction | setup | runs | best raw | best clean pace | mean clean pace | best max speed |
|---|---|---|---|---|---|---|
| down | 5-sp | 4 | 5sp down 1 147.8 s | 5sp down 4 208.4 km/h | 203.3 km/h | 287 km/h |
| down | 6-sp | 5 | 6sp down 5 145.7 s | 6sp down 5 210.5 km/h | 201.6 km/h | 291 km/h |
| up | 5-sp | 3 | 5sp up 2 167.3 s | 5sp up 3 183.0 km/h | 179.5 km/h | 260 km/h |
| up | 6-sp | 4 | 6sp up 1m 165.1 s | 6sp up 1m 187.1 km/h | 180.9 km/h | 266 km/h |

## 3. Gearing (rpm per m/s)

| run | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 5sp down 1 | 391 | 225 | 154 | 112 | 96 | - |
| 5sp down 2 | 396 | 226 | 154 | 112 | 96 | - |
| 5sp down 3 | 396 | 225 | 154 | 112 | 96 | - |
| 5sp down 4 | 392 | 225 | 154 | 112 | 96 | - |
| 6sp down 1 | 459 | 300 | 201 | 145 | 122 | 103 |
| 6sp down 2 | 453 | 299 | 201 | 145 | 122 | 103 |
| 6sp down 3 | 457 | 299 | 201 | 145 | 122 | 103 |
| 6sp down 4 | 465 | 299 | 201 | 145 | 122 | 103 |
| 6sp down 5 | 456 | - | 201 | 145 | 122 | 103 |
| 5sp up 1 | 396 | 226 | 155 | 112 | 97 | - |
| 5sp up 2 | 392 | 226 | 155 | 112 | 97 | - |
| 5sp up 3 | 393 | 225 | 155 | 112 | 97 | - |
| 6sp up 1 | 459 | 298 | 201 | 145 | 123 | 103 |
| 6sp up 1m | 460 | 300 | 202 | 145 | 123 | 103 |
| 6sp up 2 | 457 | 299 | 201 | 145 | 123 | 103 |
| 6sp up 3 | 453 | 298 | 201 | 145 | 123 | 103 |

## 4. Time in gear (% of run, all runs)

| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |
|---|---|---|---|---|
| 1 | 4.6 | 2.8 | 5.2 | 3.0 |
| 2 | 9.9 | 3.1 | 10.3 | 3.6 |
| 3 | 26.4 | 11.2 | 35.9 | 11.5 |
| 4 | 44.9 | 28.5 | 45.2 | 37.2 |
| 5 | 14.2 | 30.8 | 3.3 | 32.0 |
| 6 | - | 24.0 | - | 12.7 |

## 5. Ratio and typical speed band (rpm per m/s; p10-p90 m/s, max)

| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |
|---|---|---|---|---|
| 1 | 391, 4-21 (max 23) | 459, 4-19 (max 19) | 396, 4-22 (max 22) | 459, 4-19 (max 20) |
| 2 | 225, 25-38 (max 41) | 300, 21-30 (max 31) | 226, 24-36 (max 42) | 298, 19-27 (max 30) |
| 3 | 154, 37-51 (max 60) | 201, 29-42 (max 47) | 155, 37-51 (max 57) | 201, 30-40 (max 43) |
| 4 | 112, 52-69 (max 77) | 145, 39-54 (max 65) | 112, 50-66 (max 72) | 145, 39-52 (max 58) |
| 5 | 96, 63-77 (max 80) | 122, 52-67 (max 73) | 97, 62-70 (max 71) | 123, 47-62 (max 69) |
| 6 | - | 103, 63-77 (max 81) | - | 103, 59-71 (max 74) |

## 6. Typical rpm band per gear (p10-p90)

| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |
|---|---|---|---|---|
| 1 | 1635-8149 | 1656-8951 | 1705-8898 | 1644-8926 |
| 2 | 5541-8493 | 6286-8930 | 5424-8233 | 5703-8175 |
| 3 | 5763-7865 | 5775-8269 | 5661-7933 | 5940-8027 |
| 4 | 5846-7777 | 5628-7865 | 5546-7382 | 5602-7574 |
| 5 | 6040-7406 | 6411-8233 | 6039-6751 | 5751-7635 |
| 6 | - | 6432-7893 | - | 6016-7291 |

## 7. Acceleration per gear (m/s^2, median / p90, clean full throttle)

| gear | 5-sp down | 6-sp down | 5-sp up | 6-sp up |
|---|---|---|---|---|
| 1 | 7.80 / 11.62 | 6.17 / 10.31 | 7.70 / 12.03 | 5.44 / 8.95 |
| 2 | 6.30 / 8.52 | 8.39 / 10.45 | 5.54 / 7.68 | 8.09 / 10.64 |
| 3 | 4.46 / 6.12 | 5.93 / 8.16 | 2.84 / 4.27 | 4.85 / 6.87 |
| 4 | 2.75 / 4.48 | 4.15 / 5.78 | 1.32 / 2.46 | 2.42 / 3.89 |
| 5 | 1.72 / 3.54 | 3.02 / 4.84 | 1.17 / 1.96 | 1.54 / 2.77 |
| 6 | - | 2.04 / 4.03 | - | 1.41 / 2.29 |

## 8. Acceleration by speed band (m/s^2, dt-weighted pooled mean)

_All runs. A run counts only with >= 40 clean full-throttle frames in the band,
and a cell is printed only when >= 3 runs contribute. Cell = pooled mean
(runs, seconds pooled). This replaces the earlier mean-of-per-run-medians
table, whose 5-15 and 15-25 rows were averages over one or two runs; those two
bands are merged into 5-25 here._

| band | 5-sp down | 6-sp down | 5-sp up | 6-sp up |
|---|---|---|---|---|
| 5-25 m/s | 6.99 (4 r, 17 s) | 5.59 (4 r, 15 s) | 5.20 (3 r, 20 s) | 6.81 (4 r, 15 s) |
| 25-35 m/s | 5.32 (4 r, 30 s) | 4.48 (5 r, 46 s) | 4.29 (3 r, 33 s) | 3.78 (4 r, 43 s) |
| 35-45 m/s | 3.71 (4 r, 79 s) | 3.93 (5 r, 89 s) | 2.36 (3 r, 94 s) | 2.40 (4 r, 128 s) |
| 45-55 m/s | 2.96 (4 r, 99 s) | 3.31 (5 r, 120 s) | 1.46 (3 r, 158 s) | 1.67 (4 r, 179 s) |
| 55-65 m/s | 2.15 (4 r, 137 s) | 2.41 (5 r, 155 s) | 1.37 (3 r, 89 s) | 1.34 (4 r, 139 s) |
| 65-80 m/s | 1.87 (4 r, 116 s) | 1.95 (5 r, 157 s) | 1.30 (3 r, 30 s) | 1.05 (4 r, 48 s) |

### 8b. Road grade in the same bands (and what it explains)

_Local grade dz/ds from `pos.2`, dt-weighted over the same clean full-throttle
frames. The course drops 922 m over 7.85 km, 11.7 % on average; the frames that
are at full throttle sit on the steeper parts._

| band | grade down | grade up | straight-line gravity effect g*grade | 5-sp down-up | 6-sp down-up |
|---|---|---|---|---|---|
| 5-25 m/s | +7 % | -3 % | 1.0 m/s^2 | +1.79 | -1.22 |
| 25-35 m/s | +10 % | -7 % | 1.7 m/s^2 | +1.03 | +0.70 |
| 35-45 m/s | +12 % | -10 % | 2.2 m/s^2 | +1.34 | +1.53 |
| 45-55 m/s | +12 % | -17 % | 2.8 m/s^2 | +1.51 | +1.64 |
| 55-65 m/s | +13 % | -10 % | 2.3 m/s^2 | +0.78 | +1.07 |
| 65-80 m/s | +13 % | -7 % | 2.0 m/s^2 | +0.57 | +0.90 |

How much of table 8 is the hill: the road under the full-throttle frames is
a 12-15 % descent one way and a climb the other, worth about 1.2-1.5 m/s^2 in a
single direction if the game put gravity along the road. Coasting frames
(throttle closed, 100-350 frames per cell) differ between the two directions by
only 0.0-0.6 m/s^2, so NFSU2 does not push the car down the hill the way the
slope suggests. Either way the down-vs-up column here is the same size as the
whole gearbox effect and larger than any 5-sp/6-sp difference, which is why the
down and up rows of table 8 must not be read against each other. The 5-sp vs
6-sp comparison stays fair: both boxes drove the same road in the same direction.


## 9. Findings

### Downhill

- Best raw: **6-sp 145.7 s** vs **5-sp 147.8 s** -> 6-sp by **2.2 s**.
- Best clean pace: **6-sp 210.5 km/h** vs **5-sp 208.4 km/h** -> **+1.0 %**.
- Mean clean pace over all runs: **5-sp 203.3** vs **6-sp 201.6 km/h** -> **5-sp by 0.8 %** (the 6-sp average includes three flagged runs).
- Net: the 6-sp's **best** is ~1 % ahead; its **average** is dragged down by the
  bad/meh runs. Treat it as a small edge, not a clear win.

### Uphill

- Fastest raw: **6-sp 165.1 s** (*meh*, 2 falls / 8.2 s) vs **5-sp 167.3 s** -> 6-sp by 2.1 s.
- Best clean pace: **6-sp 187.1 km/h** (*meh*) vs **5-sp 183.0 km/h** -> **+2.2 %**.
- Mean clean pace over all runs: **6-sp 180.9** vs **5-sp 179.5 km/h** -> **+0.8 %**.
- Best clean runs: **5-sp up 2 167.3 s / 176.4 km/h** vs **6-sp up 3 168.2 s / 180.7 km/h**.
  The 5-sp has the best clean time, the 6-sp the best clean pace.
- Net: uphill is ~1 % in the 6-sp's favour on average, not a decisive win.

### Per gear

- Gear *number* is not the same gear: the 6-speed's 2nd-4th are much shorter
  (299/201/145 vs 225/154/112), so it shows higher per-gear acceleration there.
  That is gearing, not extra engine; the fair comparison is the speed-band table.
- 1st gear is not an advantage for the 6-speed: 5-sp 7.80 vs 6-sp 6.17 m/s^2 down
  (7.70 vs 5.44 up). The shorter 1st mostly spins the tyres; its downhill p90 is still 11.2.

- The 5-speed spends ~45 % in 4th and only 14 % (down) / 4 % (up) in 5th.
  The 6-speed spreads the run over 4th-6th (82-84 %).
- Top gear: 5-sp 5th (96) covers 63-77 m/s; 6-sp 6th (103) covers 65-77 m/s
  and is used 22 % (down) / 15 % (up) of the time.

### Acceleration by speed band

- Table 8 is rebuilt: dt-weighted pooled mean over every run with >= 40 clean
  full-throttle frames in the band, and a cell is printed only when >= 3 runs
  contribute. The old 5-15 and 15-25 rows were one or two runs wide (5-15: 4 runs
  for the 5-speed down, 2 for the 6-speed down, 1 for the 6-speed up), which is
  where the "6-speed pulls harder uphill than downhill at low speed" reading came
  from. They are merged into one 5-25 row; treat even that row as wheelspin-limited.
- At equal road speed the 6-speed is ahead by 0.2-0.35 m/s^2 at 45-55 m/s in both
  directions (down 3.31 vs 2.96, up 1.67 vs 1.46) and by up to 0.26 at 55-65
  downhill (2.41 vs 2.15), while the 5-speed is clearly ahead at 25-35 m/s
  (down 5.32 vs 4.48, up 4.29 vs 3.78). Everywhere else they are within 0.1-0.25.
- The down-vs-up gap in table 8 (0.6-1.8 m/s^2) is the same size as the road's
  grade effect (table 8b) and larger than any 5-speed/6-speed difference, so the
  two directions must not be read against each other. Within a direction the
  comparison stands.

### Recommendation

- For this road either box is fine. Best-vs-best and the all-run mean both put the
  two gearboxes within ~1 %; the run-to-run scatter is much larger.
- The 5-speed is fully usable (5th is now a real gear); do not treat it as a 4-speed.
- If you must pick: 6-speed has the best single downhill run (145.7 s) and the best
  clean pace; 5-speed has the best clean uphill run (167.3 s) and the better
  all-run downhill mean. There is no dominant gearbox.

## 10. Plots

- `figures/externals_5v6.png`: combined, both directions.
- `figures/externals_downhill.png`: downhill only, same 6 panels.
- `figures/externals_uphill.png`: uphill only, same 6 panels.
- Regenerate: `python externals_compare.py`.

