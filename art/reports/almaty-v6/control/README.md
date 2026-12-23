# Almaty Rush: contact recovery

A real contact changes linear and angular velocity once, in the authoritative SAT solver. The fixed 60 Hz driver integrates the result. During loss of grip the front and rear tyres sample their own lateral speeds (including yaw rate × axle offset); their bounded lateral forces act both on translation and on rotation. Low-grip steering still moves the rack. Once grip returns the arcade lane assistant takes over progressively. Touch pressure and grip loss are distinct: continued rubbing does not extend the breakaway clock, but prevents a steering command or the lane assistant from erasing physical motion. Existing unimpeded lane-change behaviour is unchanged. No new dependency or second physics engine.

Run `pnpm exec vitest run games/almaty-rush/src/contact-control.test.ts` for symmetry, retained angular momentum, a countersteer under an external shove, sustained contact reward exclusion and an end-to-end game-module round with two independent controller inputs. This is deterministic server/game validation, not a browser or GPU benchmark.

For calibration, run `node --import tsx art/reports/almaty-v6/control/recovery-sweep.mjs` from an **integrated V6** checkout. The same game input and layout are replayed 396 times for firm merges (11 real stations × 9 longitudinal gaps × middle/outside lane × steer away/maintain line) and 270 times for low-closing-speed brushes. Distance is the recipient's largest centre displacement from its original lane, not SAT penetration or rebound speed. The gentle subset filters by measured first-contact strength ≤0.15; the other cases are still counted in trials. The script outputs population sizes, p50/p95/max displacement, highest observed yaw and count of subsequent rail contacts. An outer-lane car has less than two metres of clearance to a rail. A sustained deliberate merge is not the same as one brush followed immediately by steering away.

Design references, not source copies: [CarPhysics2D's vehicle model](https://github.com/spacejack/carphysics2d) for opposing front/rear contact-patch slip; [Box2D's rigid body and impulse conventions](https://box2d.org/documentation/md_simulation.html). This road-plane arcade approximation has no vertical wheel load transfer or full tyre deformation.

## Measured integration check

The [recorded sweep](combined-sweep.json) uses controller commit [fe0c71b](https://github.com/4spanch1k/jamzo/commit/fe0c71b8b105527e252d2cf6496a54336172c268) and contact solver [9e5e6ef](https://github.com/4spanch1k/jamzo/commit/9e5e6ef89e0481d0ef470bdea85450178cee1aaf), verified byte-identical to its remote source. This is Node authoritative simulation, not video/FPS. It is not an integrated release or a physical-road car model.

| Selected scenario | Earlier controller calibration (same final solver) | Selected calibration |
| --- | ---: | ---: |
| Firm merge into middle, release on first contact: recipient peak displacement p95 (79 contacts/99) | 5.57 m | 2.49 m |
| Same population: touches to either rail | 3/79 | 0/79 |
| Firm merge held into middle: largest yaw | 81.6° | 68.3° |
| Gentle brushes: largest displacement, integrated final | 7.7 cm, 0/255 rails | 6.6 cm, no rail contact in 255/255 |
| Continuous abrasive contact from untouched room start | 206 ticks | 207 ticks (3.45 s) |

To reproduce the room case, start two individual blue/red players on the normal grid with default drift. At precisely 8.0 s after GO, tell blue to steer right once and red left once. No further input. Ticks 616 through 822 inclusive reported the same physical side-contact ID, touch timestamp renewed on every tick, and tangential speed >0.42 m/s; there are no per-frame injected positions or renewed hit events. This is a real room-module test with two input identities, not two physical devices.

The before column is [an intermediate V6 tuning candidate](pre-tuning-sweep.json), **not V5**. For that controlled comparison only the axle calibration is changed: original mix `clamp((0.25-remain)/0.72, 0, 1)` and original angular damping/R² `2.3 / 2.1`; final mix `clamp((0.34-remain)/0.55, 0.12, 1)`, damping 3.1, and R² from the measured body outline. Firm hits can still move the outside car into its near rail; that is deliberately not prevented by a lane clamp.
