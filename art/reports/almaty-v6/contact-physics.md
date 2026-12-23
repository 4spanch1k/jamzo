# Almaty V6: authoritative vehicle contact

**Scope:** car-to-car and car-to-rail contacts in Almaty Rush, not other JAMZO games. This is a 60 Hz, planar arcade solver with fitted convex hulls and one effective contact patch. It is not a deformation or wheel-to-body simulation. All measurements below use [the final solver](https://github.com/4spanch1k/jamzo/commit/ef6a8b19b1ac84ea388ed38f73f2effbabc7adc6), except where another revision is explicitly named.

## Source and tuning

Original JAMZO impulse solver. The existing [SAT.js 0.9.0](https://github.com/jriecken/sat-js) (MIT, Jim Riecken) provides the separating axis, normal and overlap. No additional engine, service, asset or paid dependency was added. Reference reading, **not copied code**: [Box2D simulation: friction, restitution and constraints](https://box2d.org/documentation/md_simulation.html), [Planck contact solver](https://github.com/piqnt/planck.js/blob/master/src/dynamics/Contact.ts), [cannon-es ContactEquation](https://github.com/pmndrs/cannon-es/blob/master/src/equations/ContactEquation.ts). Original 12-point hulls, controller inputs, server authority, and team vehicles were retained.

1. [Physical patch and impulse](https://github.com/4spanch1k/jamzo/commit/ce4f2880c1ec9f1d77eca5bbf856ace6272ac95c): V5's longitudinal/side impulse used a fixed equal-mass split, synthetic yaw and restitution of 0.19 or 0.52 with nitro. V6 uses the contact point's relative velocity (including rotation), both lever arms, and a coupled normal/tangent impulse with a Coulomb friction bound. New compressive contact above 1.5 m/s uses restitution 0.025; slower or persistent contact uses zero. Nitro changes incoming speed, **not** material restitution. Friction coefficients: 0.30 between bodies and 0.22 against the rail. Equivalent chassis: 1,340 kg, yaw inertia 2,889.55 kg·m² (uniform rectangular approximation 4.598 × 2.176 m), the same for all team shells. These are game parameters, not manufacturer specifications.
2. [Calibrated contact patch](https://github.com/4spanch1k/jamzo/commit/9e5e6ef89e0481d0ef470bdea85450178cee1aaf): intersected the two projected features at half the actual penetration, with a 12 mm near-touch tolerance, instead of a fixed 20 mm support skin. On the 800 m bend, a centred 40→21 m/s catch-up (4.8 m initial gap) reduced the front car's spurious yaw from 1.380 to 0.153 rad/s. On the relatively straight 871 m station (36→22 m/s, 4.7 m gap), final leading yaw at lateral offsets −1.2/0/+1.2 m is **+0.457 / +0.004 / −0.436 rad/s**. Off-centre hits retain opposite yaw without an invented spin.
3. [Stationary edge case](https://github.com/4spanch1k/jamzo/commit/ef6a8b19b1ac84ea388ed38f73f2effbabc7adc6): enforce the race's non-decreasing station constraint inside positional projection, not just when returning movement. Freeze the predicted velocity basis during iteration so projection across a bend does not create energy. Five deliberately overlapping, stationary spawns (2.5–4.5 m gaps) kept zero linear and angular speed. After one step, residual overlap was **0.014–1.161 mm**, down from 50–1,049 mm in the preceding V6 revision. Never interpret this as a guarantee of zero submillimetre overlap.

## Regression and energy checks

[Committed regression cases](../../../games/almaty-rush/src/contact.test.ts). Seed 5117: 1,000 deterministic station/angle/speed combinations; 983 geometrical contacts and 476 strictly positive compressive impulses. The remaining cases include separating or non-touching pairs; they are not counted as 1,000 impacts. Measure both chassis' translational and angular kinetic energy in their fixed pre-projection velocity bases, excluding the engine/tyre controller. **No sample gained energy; max ΔE across all cases 0 J; least dissipation among the 476 compressive hits was 15.630 J.** Test bound is ΔE ≤ 1e−10 × starting energy, not a rounding-to-zero display. No measured tangential impulse outside the friction bound (absolute numerical allowance 1e−8 N·s).

One scrape is one onset; `id`/`seconds`/onset impulse remain stable. Live point, normal, slip speed and `touchSeconds` update during contact. A playable two-car regression starts at 0 / 1.5 m in opposite lanes at 30 m/s, steers toward opposite lanes using only ordinary inputs, then lets the race run for 200 ticks. It requires one onset, actual side touching over more than two seconds (small gaps allowed), meaningful tangential slip and no visible hull interpenetration. Per-tick server events are not fabricated to sustain the sound.

Full `pnpm check` with this solver and the paired V6 recovery controller: **231 tests / 54 files**, typecheck, client build and server build passed; 5 warnings / 13 informational lint items already present on the baseline. These numbers describe the solver + controller checkpoint, **not** the six-agent integrated acceptance suite.

## Paired CPU microbenchmark

Node 24.24, cloud CPU; same clone and same input, clockwise/counterclockwise branch order alternated. Both solvers warmed for 1,500 calls per fixture. Median and p90 of **15 blocks × 1,000 steps** each, including identical fixture-state resets; p90 is a percentile of block means, *not* a per-frame latency percentile. One run, shared machine; differences smaller than a microsecond are noise.

| Fixture (cars) | Median V5 → V6, µs/step | p90 block V5 → V6, µs/step |
| --- | ---: | ---: |
| 4 separated cars | 0.73 → 0.67 | 1.38 → 1.39 |
| 2-car offset bumper | 7.41 → 10.20 | 11.08 → 13.86 |
| 4-car synthetic deep squeeze | 72.39 → 109.39 | 105.35 → 342.06 |

V5 baseline `9d4c1fda`. Fixed fixtures: stations [0,150,300,450], lanes [−1,0,1,0], speeds [30,31,32,33]; stations [871,875.7], lanes [−0.8/4.3,0], speeds [36,22]; stations [200,204.1,208.2,204.1], lanes [0,0,0,0.47], speeds [41,29,25,30]. In each call start with zero yaw, yaw rate, side speed and contact history, use real `contactStep` with slots 0…N−1. The increase in CPU time for a crowded collision is real. These are **solver** timings; they do not measure browser GPU, client FPS, real phone latency or MacBook hardware performance.
