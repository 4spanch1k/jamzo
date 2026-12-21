# Physics V3 independent checks

## Baseline

The fixed-input solo clock regression in `games/almaty-rush/src/fixed-driving-qa.test.ts` checks **each second**, including between-frame input, instead of comparing only the clamped finish. V2 failed at 1,000 ms: 59 simulation ticks at 60 display Hz, 60 at 15 Hz. Elapsed wall time and input times were identical. This separate floating-point accumulation issue is not an explanation of every subjective driving complaint.

### What the 720p measurements actually show

Same cloud host and Chromium 158 SwiftShader, 1280×720 actual draw buffer, adaptive resolution off, five warmups and 16 timed poses. Identical inputs on authority ticks 30–270 finish at **136.303 m** on both revisions. The route geometry, camera and game code differ. The revision and raw frame samples are in each linked JSON. The sample is a paired **opening** pass, not three full circuits. No elapsed timing from these runs represents an Apple GPU.

| Build | FPS | Mean / p95 (ms) | Median calls / triangles | Median JS submit / render GPU query (ms) | Geometries / textures allocated |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Short circuit, 8c24e5b](short-baseline.json) | 0.600 | 1666 / 2416 | 110 / 74,990 | 14.35 / 1337 | 76 / 33 |
| [Gameplay V2 long, 7bf748a](v2-baseline.json) | 0.567 | 1762 / 3129 | 152 / 119,485 | 9.05 / 1158 | 113 / 35 |

The longer city submitted 42 more calls and 44,495 more triangles at the median. But **the short course also runs at ~0.60 FPS** here. The larger mesh count is therefore not the sole cause. Median GPU time was substantially larger than JS submission in both. The GPU query for this device measures *software* rendering. Broad timing variability and only one pair preclude attributing a causal speedup/slowdown or extrapolating to a hardware GPU.

Eight district groups use per-sector distance culling; grouped facade instancing and window-detail LOD avoid some unnecessary submissions. A detail batch's bounding sphere represents its whole sector; an intersecting sphere can submit multiple offscreen instances in that batch. Narrower sub-batches can reduce triangles but increase draw calls. Do not disable those groups or PBR globally without a controlled GPU test. In the opt-in benchmark, `raw.finalScene` additionally inspects the actual Three render lists **after** measurement: compare hierarchy-visible meshes to submitted meshes, active instanced copies and listed materials. These endpoint counts are neither mean counts over a lap nor VRAM.

Reproduce each opening pass in its revision:
```sh
pnpm install --frozen-lockfile
pnpm benchmark:almaty --software --all-on --chrome=/path/to/chrome --modes=720p --warmup=5 --frames=16 --repeats=1
```
On Mac omit `--software` and verify renderer/drawing buffer. Add `--through-lap` for a separate whole-course workload; its endpoints differ by track length.

## First integrated driving pass

On the first integrated tree (before mountain correction and the second suspension tune), 39/39 Almaty simulation tests passed, including the fixed 1,000 ms discrepancy. In a complete authority lap sampled on the production spline the car never moved backwards. The [route ledger](i1-route.json) covers both S-turn directions, up/down slopes, four contacts, eight opposing lane commands, and nitro through a bend. The maximum body-to-velocity slip was 21.0° immediately after a reversal near 446 m; the longest interval above 12° was 20 fixed ticks. This is an arcade model, not tire-force measurement. Reproduce the integrated version with `node --import tsx apps/web/evidence/vehicle-path.mts`.

In separate production runs of the mobile UI, [V2](v2-touch.json) and [first integrated V3](i1-touch.json) yielded 8/8 authoritative replies at each configured local RTT (50/100/200 ms). Median UI send → observed official lane acknowledgment in ms: V2 171/179.5/282; I1 167/156/254. This captures the chosen lane, not the time until the chassis reaches its centre. Proxied local WebSocket connections, not physical phones.

## Second independent driving pass

After the high-slip grip and blocked-traffic corrections, the [same 1,054 m input tape](i2-route.json) halved the longest slip above 12° (20 → 10 simulation ticks, 0.333 → 0.167 s), reduced the total above that threshold from 45 to 21 ticks and peak slip from 21.01° to 19.65°. Lap duration, forward motion, four contacts, and the 50 boosted ticks in the S-bend remained identical. This is measured chassis-to-velocity yaw, not an inferred angle from a screenshot. The dedicated model/clock tests passed 40/40 at this runtime.

The [independent driving acceptance tape](i2-driving.json) verified 100/100 direction-correct lane changes. Three impacts at approach speeds 16, 30 and 43 m/s (last with nitro) recovered to cruise in 1.58–1.78 s, without a second hit from the same barrier. Running without steering finished all three laps after 103.671 simulated seconds. With [eight real mobile controls at each artificial RTT](i2-touch.json), median packet → visible authority target acknowledgement was 110.5/166.5/285 ms for 50/100/200 ms RTT (largest 208/210/402 ms). Rendered finish, network state and trajectories are different measurements; no RTT is an absolute upper bound on the Internet.

## Final rendering and camera evidence

The final capture/runtime includes the corrected single-scale Alatau ridge, the curvature-aware follow camera, final tire contact sampling and nonlinear grip. The [whole-course benchmark](v3-full-circuit.json) sampled 16 timed poses after five warmups, 30th tick through 1,054.160 m. Actual drawingBuffer: 1,280 × 720. ANGLE Vulkan SwiftShader yielded 0.582 FPS; median frame 1,259 ms, p95 3,433 ms, p99 4,714 ms, maximum 5,034 ms. Median 122.5 draws / 94,971 triangles; CPU submission 10.80 ms and GPU timer query 783.58 ms. Sixteen intervals are an engineering smoke profile, not a long-run percentile study. The render list at the finish contained 145 of 355 total meshes, 3,802 instanced copies, 86 listed materials and 9 transparent render items. Visibility under Three's hierarchy alone would incorrectly count 229 meshes. A submitted instance can still lie outside the camera; GPU time is software rendering and CPU submission is not total main-thread time.

For a reliable MacBook Air decision, use the built-in headed hardware command below; confirm the renderer is the Apple device, inspect its native buffer, use at least three repeats, and compare p95/p99 as well as FPS. Do not treat SwiftShader GPU queries as Apple timings. No graphics features were globally disabled, and no speedup is inferred merely from the mesh census.
```sh
pnpm benchmark:almaty --all-on --modes=720p,1080p,native --warmup=24 --frames=120 --repeats=3 --through-lap
```

The [opening comparison](v3-opening-exploratory.json) used the same tick-based input schedule (30–270), not identical camera poses. V2 ended at 136.303 m, V3 at 122.597 m. V3 measured 0.689 FPS, p95 2,969 ms, median 144.5 calls / 120,088 triangles. Its early warmup overlapped the end of an independent multiaspect scene capture; treat the timing as exploratory, not a statistically proven improvement over V2. The separately reported full-course run was isolated. Neither establishes a 60 FPS GPU result.

In the [actual wall-clock take](final-live-lap.json) the moving race crossed 1,054 m and stopped at 1,058.229 m in 35.779 seconds. These are the 52 original submitted framebuffer images and their timestamps, captured after real draw calls through a locally instrumented production build. The 480 × 270 SwiftShader capture reached a 2.098 s maximum gap. The encoded movie preserves intervals (53 frames including the terminal hold), has no interpolation or DOM HUD, and decoded without errors. This is a real-time gameplay record, **not** a smooth reference or an FPS benchmark. The ordinary lane change, barrier hit and S-turn clips are excerpts preserving the source's timing. The [still/turn ledger](final-live-sectors.json) records actual scene positions, not target distances: viaduct 303.531 m, serpentine 419.986 m, tunnel 609.992 m. In the S-turn review the captured input events include right at 357.915 m and boost at 419.986 m; the next left occurred at 499.057 m. Direct frames from the race show the elevated bridge parapets, open serpentine slopes and the tunnel interior. Some cut slopes and architecture silhouettes still read as simple geometry.

Recreate the continuous footage with the production game, a Chrome binary and FFmpeg:
```sh
CURVE_REVIEW=1 LAP_WIDTH=480 LAP_HEIGHT=270 SOFTWARE=1 CHROMIUM=/path/to/chrome node apps/web/evidence/presented-lap.mjs artifacts/physics-v3-lap
```
