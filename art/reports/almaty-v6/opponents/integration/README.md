# Integrated V6 opponents: production rules, not standalone steering

Tested commit `ede463c7a18462628b018cec9e3021a7639f1e6c`, Git tree `b50b5ac9ed16f6c645deb199437fa32e4b736b6c` (merged input, inertia, SAT contact, AI, HUD and nitro). The only local tracked diff during this run was the revised test fixture; source modules and production assets matched the named tree. This supersedes the branch-only numbers for the combined runtime.

## Actual results

- `node --import tsx scripts/gameplay/probe-almaty-opponents.ts` runs the native fixed-step game twice: stationary-input blue and scripted competing blue. Repeating this produced byte-identical [replay.json](replay.json), SHA-256 `8ea6e806e21a651e206a6fa503f65f7d12839248a08b080d0f42df0898518653`. All three bots finished 3162 m in both runs. For contested blue:

| Rival | Paid boosts | Cubes | Passes* | Contact events | Gate hits | Finish |
|---|---:|---:|---:|---:|---:|---:|
| Red | 24 | 21 | 6 | 1 | 1 | 87.354 s |
| Yellow | 20 | 18 | 4 | 8 | 1 | 89.558 s |
| Green | 19 | 16 | 4 | 3 | 1 | 91.045 s |

Blue finished fourth at 91.686 s. *Passes count changes in physical relative station, not necessarily sustained passes. All charged accelerations use the shared 43 m/s target. Legitimate contact pushes raised two actual instantaneous peaks to 44.44 and 43.62 m/s; the AI has no special speed cap or torque.

- 16/16 focused tests passed: circuit, opponents and a real room with five loopback WebSocket clients. Each of the four crew commands spent exactly one team charge. Each controller and the host received authoritative snapshots with all four boosts active.
- Both production Chromium solo E2Es passed (keyboard controls and Back to lobby; emulated touch steering, barrier recovery, three laps and restart). The whole-test timeout was raised to 90 s under concurrent cloud rendering; original 30 s timed out **after** the keyboard control assertions on the earlier candidate.
- Web/client + server production builds passed. The [actual solo frame](four-boosts.jpg) and [observed HUD state](four-boosts.json) come from Chromium/SwiftShader, a 960×640 viewport and an explicitly controlled browser clock. The AI chose boosters without forced positions, input, stats or render flags. After the three rivals showed boost simultaneously, the real blue Boost control was pressed. These are functional/visual results, **not measured Mac FPS**. To reproduce against a locally started production build, run `HOST_URL=http://127.0.0.1:3001 node scripts/gameplay/capture-almaty-opponents.mjs`. Optional: `CHROMIUM` points to Chromium, `SOFTWARE=1` selects SwiftShader, `OUT` sets the output path prefix.

## Why the wrapped passing test changed

The previous fixture demanded a no-boost pass within 90 steps after a direct rear hit. In V6 the impact brings both cars to 21.7 m/s; once both reach the same 30 m/s target the follower is still 1.82 m behind. Waiting longer alone gave a spurious pass at tick 139, **after the leader hit a barrier**. A lane change alone does not manufacture longitudinal speed.

The revised scenario uses only the two subjects, verifies rear contact and ranks across the lap seam, checks hull penetration on every tick and waits until the follower physically clears the lead lane. The normal Boost command spends one charge and yields a genuine pass before either participant hits a gate. On this build: charge spent at tick 63, station order changed at tick 91, maximum measured overlap 0 m. No production constants or AI privileges were changed for this test.
