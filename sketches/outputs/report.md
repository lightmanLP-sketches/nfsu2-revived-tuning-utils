# NFSU2 canyon runs - car performance

Generated from the blackbox CSVs (car feed). Speed m/s, * km/h where noted.

## Run summary

| run | time s | dist m | avg m/s | avg km/h | max km/h | falls | recovery s | adj. time s | impacts | stopped s |
|---|---|---|---|---|---|---|---|---|---|---|
| 5-speed uphill | 183.3 | 7876 | 43.0 | 155 | 265 | 2 | 9.9 | 173.4 | 22 | 4.4 |
| 5-speed downhill | 159.7 | 7904 | 49.5 | 178 | 274 | 1 | 4.9 | 154.9 | 33 | 1.0 |
| 6-speed uphill | 185.0 | 7903 | 42.7 | 154 | 257 | 2 | 17.2 | 167.8 | 28 | 1.1 |
| 6-speed downhill | 161.7 | 7941 | 49.1 | 177 | 279 | 3 | 18.8 | 142.9 | 41 | 3.0 |

## Gearing (rpm per m/s, fitted on clean data)

| run | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 5-speed uphill | 350 | 200 | 137 | 99 | - | - |
| 5-speed downhill | 349 | 200 | 137 | 99 | - | - |
| 6-speed uphill | 452 | 265 | 171 | 138 | 119 | 103 |
| 6-speed downhill | 451 | 265 | 171 | 138 | 119 | 103 |

## Time in gear (share of run) and clean acceleration


**5-speed uphill**

| gear | share % | clean s | speed m/s | rpm | med accel m/s2 | p90 |
|---|---|---|---|---|---|---|
| 1 | 10.6 | 4.5 | 3.0-25.2 | 1046-8937 | 8.70 | 11.52 |
| 2 | 18.2 | 24.0 | 11.7-45.0 | 2343-8964 | 5.04 | 6.44 |
| 3 | 45.6 | 70.6 | 11.7-62.4 | 1631-8537 | 2.62 | 3.74 |
| 4 | 25.4 | 41.3 | 52.7-73.5 | 5202-7295 | 1.24 | 2.21 |

**5-speed downhill**

| gear | share % | clean s | speed m/s | rpm | med accel m/s2 | p90 |
|---|---|---|---|---|---|---|
| 1 | 4.5 | 3.2 | 3.1-25.2 | 1065-8895 | 9.37 | 13.77 |
| 2 | 22.3 | 19.7 | 23.7-44.9 | 4611-8977 | 5.96 | 7.88 |
| 3 | 33.1 | 41.1 | 24.3-62.6 | 3173-8558 | 4.26 | 5.95 |
| 4 | 39.9 | 54.9 | 54.1-76.1 | 5375-7539 | 2.31 | 4.24 |

**6-speed uphill**

| gear | share % | clean s | speed m/s | rpm | med accel m/s2 | p90 |
|---|---|---|---|---|---|---|
| 1 | 5.0 | 4.4 | 3.0-19.9 | 1323-8972 | 8.28 | 12.45 |
| 2 | 7.2 | 10.3 | 16.7-34.0 | 4441-8986 | 6.91 | 10.11 |
| 3 | 31.6 | 45.3 | 4.4-49.7 | 800-8508 | 3.51 | 4.95 |
| 4 | 35.2 | 57.5 | 26.4-62.5 | 3612-8645 | 2.15 | 3.34 |
| 5 | 19.7 | 31.5 | 39.0-70.6 | 4567-8369 | 1.76 | 2.70 |
| 6 | 1.2 | 2.0 | 70.0-71.4 | 7213-7341 | 0.77 | 2.07 |

**6-speed downhill**

| gear | share % | clean s | speed m/s | rpm | med accel m/s2 | p90 |
|---|---|---|---|---|---|---|
| 1 | 7.4 | 2.2 | 3.1-19.6 | 1352-8963 | 9.05 | 11.68 |
| 2 | 7.3 | 6.9 | 20.2-35.6 | 5478-8983 | 7.37 | 9.17 |
| 3 | 24.3 | 31.0 | 30.8-53.0 | 5211-8986 | 4.80 | 6.60 |
| 4 | 27.4 | 33.6 | 36.8-63.9 | 4921-8846 | 3.65 | 5.37 |
| 5 | 29.2 | 39.7 | 55.5-73.8 | 6596-8763 | 2.25 | 4.46 |
| 6 | 4.1 | 4.8 | 67.3-77.4 | 6922-7954 | 1.69 | 3.97 |

## Acceleration vs speed (clean full-throttle, m/s^2)

| speed band | 5-speed uphill | 5-speed downhill | 6-speed uphill | 6-speed downhill |
|---|---|---|---|---|
| 5-15 m/s | 7.35 (n=111) | 9.23 (n=52) | 4.70 (n=243) | 9.41 (n=50) |
| 15-25 m/s | 5.06 (n=224) | 7.14 (n=75) | 6.90 (n=288) | 8.02 (n=103) |
| 25-35 m/s | 3.84 (n=816) | 6.13 (n=415) | 3.73 (n=915) | 5.84 (n=317) |
| 35-45 m/s | 2.83 (n=1504) | 4.70 (n=929) | 3.19 (n=1625) | 4.96 (n=950) |
| 45-55 m/s | 2.43 (n=1800) | 4.41 (n=915) | 2.16 (n=2208) | 4.00 (n=1310) |
| 55-65 m/s | 1.55 (n=1697) | 2.94 (n=1471) | 2.04 (n=1204) | 2.88 (n=1348) |
| 65-80 m/s | 1.84 (n=431) | 1.94 (n=1406) | 1.79 (n=439) | 2.18 (n=1323) |

## Shift points (upshift rpm before the shift)

| run | upshifts | med rpm | min | max | >8000 | >8300 |
|---|---|---|---|---|---|---|
| 5-speed uphill | 24 | 7812 | 845 | 8877 | 8 | 5 |
| 5-speed downhill | 21 | 8213 | 957 | 8922 | 15 | 9 |
| 6-speed uphill | 28 | 8189 | 829 | 8838 | 17 | 11 |
| 6-speed downhill | 27 | 8335 | 878 | 8931 | 21 | 15 |

## Falls / teleports


**5-speed uphill** - 2

| t s | pre-fall m/s | recovery s | speed back |
|---|---|---|---|
| 466.1 | 34.9 | 5.1 | yes |
| 536.6 | 32.3 | 4.9 | yes |

**5-speed downhill** - 1

| t s | pre-fall m/s | recovery s | speed back |
|---|---|---|---|
| 238.6 | 44.2 | 4.9 | yes |

**6-speed uphill** - 2

| t s | pre-fall m/s | recovery s | speed back |
|---|---|---|---|
| 185.9 | 54.3 | 11.5 | yes |
| 257.8 | 38.9 | 5.7 | yes |

**6-speed downhill** - 3

| t s | pre-fall m/s | recovery s | speed back |
|---|---|---|---|
| 463.6 | 41.6 | 11.4 | yes |
| 467.3 | 21.0 | 2.2 | yes |
| 538.4 | 42.8 | 5.2 | yes |

## Impacts (feed counters)

| run | count | med dv | max dv | walls |
|---|---|---|---|---|
| 5-speed uphill | 22 | 3.2 | 28.5 | 16 |
| 5-speed downhill | 33 | 3.0 | 19.1 | 22 |
| 6-speed uphill | 28 | 3.9 | 27.7 | 24 |
| 6-speed downhill | 41 | 3.6 | 26.7 | 30 |

## Standing starts


**5-speed uphill**

- t=466.1 s  0-100 in 4.40 s  (2 upshifts, max rear slip 0.0 m/s)  *invalid: interrupted*
- t=536.6 s  0-100 in 4.64 s  (2 upshifts, max rear slip 2.0 m/s)  *invalid: interrupted*
- t=547.9 s  0-100 in 5.37 s  (1 upshifts, max rear slip 41.2 m/s)  *invalid: interrupted*
- t=547.9 s  0-200 in 18.71 s  (3 upshifts, max rear slip 41.2 m/s)  *invalid: interrupted*

**5-speed downhill**

- t=238.6 s  0-100 in 3.12 s  (2 upshifts, max rear slip 0.9 m/s)  *invalid: interrupted*
- t=238.6 s  0-200 in 7.71 s  (3 upshifts, max rear slip 0.9 m/s)  *invalid: interrupted*
- t=292.3 s  0-100 in 5.51 s  (1 upshifts, max rear slip 31.6 m/s)
- t=292.3 s  0-200 in 11.51 s  (2 upshifts, max rear slip 31.6 m/s)

**6-speed uphill**

- t=185.9 s  0-100 in 4.47 s  (2 upshifts, max rear slip 3.4 m/s)  *invalid: interrupted*
- t=257.8 s  0-100 in 4.20 s  (2 upshifts, max rear slip 4.4 m/s)  *invalid: interrupted*

**6-speed downhill**

- t=463.6 s  0-100 in 6.96 s  (3 upshifts, max rear slip 6.9 m/s)  *invalid: interrupted*
- t=463.6 s  0-200 in 23.03 s  (7 upshifts, max rear slip 6.9 m/s)  *invalid: interrupted*
- t=467.3 s  0-100 in 3.29 s  (2 upshifts, max rear slip 2.8 m/s)  *invalid: interrupted*
- t=467.3 s  0-200 in 19.36 s  (6 upshifts, max rear slip 2.8 m/s)  *invalid: interrupted*
- t=538.4 s  0-100 in 3.40 s  (2 upshifts, max rear slip 3.4 m/s)  *invalid: interrupted*
- t=538.4 s  0-200 in 8.94 s  (4 upshifts, max rear slip 3.4 m/s)  *invalid: interrupted*
