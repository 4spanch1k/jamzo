# Almaty Rush: four independent nitro exhausts

Runtime: [per-car optics](https://github.com/4spanch1k/jamzo/commit/f1dfee39b0b076a39ae93ce93764961d791f1eaa), [batched world-space wakes](https://github.com/4spanch1k/jamzo/commit/149f8d7958d8b3825414f37ad168b51f0ae4cb59); compared with [V5](https://github.com/4spanch1k/jamzo/commit/9d4c1fda93e56b5be5baa275ed9c25f8eb0e4c33). This is subsystem evidence before six-way integration.

## What changed

- Each slot drives its own twin shock-diamond jet, white core and team-colour outer mantle. Both nozzles and their diffuse ground wash share the original single exhaust-material submission. The mount follows body roll/pitch/heave while the ground spill stays on the road.
- Optics read actual turbo, not speed or blue's state. Speed and an attack/release envelope shape the length and amount of light. Ground and visibility reset when a crew leaves. Camera and steering remain independent.
- A fixed pool retains rear-axle knots in world space. Up to eight short ribbons (four cars, two nozzles) bend with the recent path, and expire on release/seek. Their renderer adds at most one draw, none while idle. Existing exhaust sparks and particles are reused. Reduced-motion disables wakes/particles and the nitro lens/dolly. The focused car's audio adds a restrained engine-pitch lift and airflow. No extra fullscreen pass, point lights or camera cuts. No changes to authoritative physics, charges, multiplayer or paid assets.

## Matched visual replay

[Matched pair](comparison.jpg) · [V5](baseline/four-team-nitro.jpg) · [V6](replay/four-team-nitro.jpg) · [V6 coast](replay/coast.jpg) · [V6 shader observations](replay/proof.json).

Four ordinary boost commands at 100 ms to the stock authoritative 60 Hz room simulation. The shipping venue component, camera, live HUD, geometry and shaders render held snapshots. At 417 ms all four timers are 1.2333 s, the actual drawingBuffer is 960×540, and four distinct powered mesh diffuse colours were observed in the actual draw calls. Both stills use the same commands, room state, camera code path, resolution and distance. This is a deterministic comparison, NOT continuous recording, hardware FPS, or a physical phone test. On SwiftShader no shader/JS errors were reported. The control and V6 frames are not generated artwork.

## Live multiplayer, separate from the held replay

[Continuous live clip](live/projector-live-sample.mp4) · [live framebuffer sample](live/projector-live-sample.png) · [observation with original frame times](live/observation.json).

Four independent Chromium touch-client contexts joined one local production server and clicked their real Nitro buttons. All four clients received 15 four-way-boost packets. First simultaneous packet at 383 ms (blue/red/yellow 1.483 seconds and green 1.467 seconds remaining). The selected separate live framebuffer sample at 9983 ms shows two powered cars, red and green; it is not represented as the matched four-car still.

The live clip covers 4.45 seconds between its first and final render samples, 11 distinct frame captures, true variable wall-clock intervals, no interpolation, no manual clock stepping and no speeding up. Cloud ANGLE Vulkan SwiftShader, adaptive 317×178 framebuffer sampled onto a 480×270 video canvas; no native HD, no sound track, and not a hardware benchmark. Repeated cold strict attempts did **not** obtain a live framebuffer containing all four drawn colours and all four authority timers on the exact same frame before the pack spread out. The four-way simultaneous state and four-way GPU optics are independently demonstrated above, not conflated.

## Cost and tests

- Full local branch `pnpm check`: 224/224 tests across 54 files, TypeScript and web/server production build passed; 5 previous lint warnings and 13 infos. Included are independent activation, deterministic optical release/seek/hide, the two-volume geometry, focus air bounds, and bounded geometry draining.
- [CPU wake-only microbenchmark](cpu.json): four active cars, 1,000 warm-up and 15,000 measured ticks. Median 16.95 μs, p95 32.10 μs, p99 78.51 μs in this cloud Node run. Maximum observed 128 submitted wake triangles. Each jet pair/road wash uses 388 indexed triangles. Maximum one additional wake draw for all four teams. This does not measure the lighting, GPU or end-to-end frame time; Mac 60 FPS is unverified.

## Repeat

From repository root after a frozen install:

```sh
CHROMIUM=/path/to/chromium SOFTWARE=1 node --import tsx apps/web/bench/almaty-nitro-replay.mts
node --import tsx apps/web/bench/almaty-nitro-cost.mts
pnpm build
PORT=3137 node apps/server/dist/index.js
# Second shell on the same machine and network namespace:
HOST_URL=http://127.0.0.1:3137 CHROMIUM=/path/to/chromium SOFTWARE=1 QA_DPR=.85 \
  RECORD_CLIP=1 LIVE_SAMPLE=1 OUT=art/reports/almaty-v6/nitro/live \
  node apps/web/bench/almaty-four-exhaust.mjs
```

Omit `LIVE_SAMPLE=1` to require four simultaneously submitted colours in the live capture rather than allow a subset in view. Remove `SOFTWARE=1` on an actual GPU and record the renderer. The screenshot harness builds a temporary, separate production entry solely to render replay snapshots with the unmodified venue. The shipping web build includes none of this tooling.
