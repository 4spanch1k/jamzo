# Almaty Rush · Gameplay v2

Compare against [8c24e5b](https://github.com/4spanch1k/jamzo/commit/8c24e5b7dc8e3da620fb8e59398d63f92c787b39), the 240 m cinematic build on `develop`. The [short-track integration gate](https://github.com/4spanch1k/jamzo/commit/62c6d705196c3501480f63011b890286f1d60c7b) holds steering and collision changes on the same track, before expanding the route.

## What changed

| Direction | Implementation milestone |
| --- | --- |
| Steering | [484b84b](https://github.com/4spanch1k/jamzo/commit/484b84b5095cb50c37e7076839b42e2550bdc157): real chassis position on reversals, immediate lone-driver action, shorter but distinct shared-crew ballot, touch on press. |
| Impacts | [2eb61dc](https://github.com/4spanch1k/jamzo/commit/2eb61dce5929eb6934eb17970f6e14845acd6b00): current speed ×0.65, bounded sideways contact, 1.8 s recovery, no third-hit elimination, dust / sparks / bounded pooled fragments at the actual barrier. |
| Route | [4be91e4](https://github.com/4spanch1k/jamzo/commit/4be91e4788ca5c911e613ccf6e2563763b77130e): a new continuous spline, 1053.922 m measured / 1054 m simulation, 3162 m race / three laps, 120 s authoritative cap. |
| Minimap | [312ff45](https://github.com/4spanch1k/jamzo/commit/312ff45ff501b589b720ab5bca481e56f4df9be2): route projected from the actual spline, heading / team colours / grid flag, self marker and progress; separate venue and phone placement. |
| Camera and sound | [90769d7](https://github.com/4spanch1k/jamzo/commit/90769d73e7d0ae30eada66da0d8786be9d2edfa9): speed-dependent look-ahead, tyre traces, contact recoil, telemetry-driven opt-in audio and existing nitro FOV. |
| Independent QA | [61dae2c](https://github.com/4spanch1k/jamzo/commit/61dae2cac06afbb3b51201b9a5d90b0d5c0f3f21): full-lap deterministic benchmark tape and production-controller tests. |

Route sectors in turn: shopping street, main avenue, elevated cable viaduct, hillside S bends, Kok-Tobe overlook, lit tunnel, sprint, finish. Existing hero district assets survive, but exact camera poses do not match the old route. The old deck boxes intersected sloped asphalt at the viaduct; the expanded route uses a continuous underside and grade-following markings instead.

## Measured behavior

At 30 m/s the old barrier slowed the car toward 13 m/s; the fixed car hits at
19.50 m/s and, with a clear lane, recovers to 30.00 m/s after 1.8 s. Under
nitro, 43.00 → 27.95 m/s. On the old route a car in a fixed lane reached
its third hit at 292.475 m; the corrected car took six hits and finished
720 m. [Detailed comparison](barrier-short.md).

| Configured RTT | Old median | Fixed median |
| --- | ---: | ---: |
| 50 ms | 213 ms | 112.5 ms |
| 100 ms | 301 ms | 162.5 ms |
| 200 ms | 348.5 ms | 285.5 ms |

Each row uses eight touch presses per revision measured from the browser’s
outgoing action to its authoritative lane update. The latency is added by a
test proxy, not the ping of a real venue. [Baseline](baseline-network.json)
and [short-course fixed measurements](short-fixed-network.json).

On the expanded route the server-style simulation (not a GPU test) had
100/100 directional lane changes without an initial opposite step, and the
unsteered driver survived 12 contacts and finished 3162 m in 103.671 s.
[Physics ledger](long-physics.json). On the integrated route and camera,
independent CPU projection checked 465,740 adjacent-lane pairs across five
screen aspects, including the wrap; no projected direction reversals.
Physical phones were not used for these checks.

`pnpm check` passed 171 tests in 44 files and both production builds on
tree `ae8051e640961da796083c61b27d319f6730d270`.
The standalone archive was unpacked and checked at `/health`, `/rush` and
Socket.IO handshake. Archive SHA-256:
`16a0eac5d4784283d9ad74516f7a8679b043cd8d000511f66c1f95cd222515be`.

### Visual and audio evidence

[Bridge, tunnel, Kok-Tobe, finish and matched before/after geometry](https://github.com/4spanch1k/jamzo/blob/25d6ef8fadf06f88de57ec4e5010c56810dca0a9/art/reports/gameplay-v2/track-review/README.md).
[Venue and controller minimaps](https://github.com/4spanch1k/jamzo/tree/312ff45ff501b589b720ab5bca481e56f4df9be2/art/reports/gameplay-v2/navigation).
The three supplied videos are actual presentation captures, including the
wall-clock lap from 0 to 1066.139 m (35.37 s, 40 unique presented frames,
480×270 WebGL buffer). The longest gap is 3.12 s. The DOM HUD is not in the
raw canvas video. That sparse recording is not a Mac FPS measurement.
The audio opt-in Playwright test measured a nonzero digital engine signal
after start, a silent idle, and closure on mute. Keyboard and 390×844 touch
checks were made in a real Chromium process, not on a physical phone.

### Software performance

Three short production render passes with the 1280×720 drawing buffer fixed,
all effects on, 6 warmup and 12 timed frames each (Chromium 158 ANGLE SwiftShader):

| Trial | FPS | p95 frame time |
| --- | ---: | ---: |
| 1 | 0.411 | 4834 ms |
| 2 | 0.610 | 2550 ms |
| 3 | 0.398 | 5022 ms |

Typical submission: 151.5 draws and 121,320 triangles. The older circuit
returned 0.415 / 0.213 / 0.289 FPS with a different trajectory and less
geometry. Neither those results nor the concurrent cloud workloads support
a causal speedup comparison. The measured app renderer is the packaged
candidate's; local test/capture hooks were used only outside the production
app. No hardware performance claim.

Full-circuit software render pass: endpoint **1054.291 m**, 0.597 FPS,
mean 1675 ms, p95 2756 ms, median 125 draws / 98,715 triangles at 1280×720.
This full-circuit run and the above opening-window samples are different
workloads. To repeat the full circuit with a hardware renderer on Mac:

```sh
pnpm benchmark:almaty --all-on --through-lap --modes=1080p
```

### Final network acceptance

A Chromium run implemented the same real sequence as an event: decode the
on-screen projector QR, connect four independent touch browsers, place one
car in each team, steer and boost, disconnect a controller and reconnect it
with the same ID. All four authoritative cars completed three laps. Client
scores matched the server. Minimap anchors matched a single official
snapshot from the same controller within five SVG units; a GPU-starved
projector was not used as a timestamp proxy for phone UI. This is a local
network test with touch emulation, not physical-device or venue Wi-Fi QA.

On the extended route, eight inputs each with 50 / 100 / 200 ms added RTT
were observed end-to-end. Median touch-to-lane-ack latency was
95.5 / 160 / 241.5 ms, respectively.
