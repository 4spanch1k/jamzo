# Barrier comparison on the original 240 m circuit

Compared the game's authoritative 60 Hz `tickFleet` at cinematic baseline `8c24e5b` with [the short-circuit physics revision](https://github.com/4spanch1k/jamzo/commit/23a5510b109e9ea8fef9a3eda605d1b97e08b36a), **before** the track expansion. This is simulated time and speed, not a renderer benchmark.

A single car entered the centre barrier at 52 m at 30 m/s, without steering, traffic or nitro. All distances and speeds below are outputs of the actual game simulation.

| Time after contact | Before (m/s) | After (m/s) |
|---:|---:|---:|
| 0 s | 30.00 | 19.50 |
| 0.1 s | 23.50 | 20.08 |
| 0.4 s | 13.00 | 21.83 |
| 0.9 s | 14.67 | 24.75 |
| 1.5 s | 29.67 | 28.25 |
| 1.8 s | 30.00 | 30.00 |

In the revised pass, lateral deflection at 0.1 s was 0.07 lanes (~0.30 m); by 0.4 s the car was centered again. A separate no-input run used to be permanently eliminated at the third contact (292.475 m, 10.90 s); the revised car completed all three laps after six contacts (720 m, 25.28 s).

The regression exercises 12, 22, 30 and 43 m/s, including an active nitro charge. A hit cuts thrust but never refunds a nitro charge. Following traffic may limit recovery to a safe speed; reaching 30 m/s after 1.8 seconds is the unobstructed case. Nearby drivers do not share the same obstacle cooldown. Smoke, sparks and up to four barrier fragments are placed at the ID supplied by the authority. Reduced motion suppresses the fragments and sparks.
