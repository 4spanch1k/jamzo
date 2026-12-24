# Almaty Rush V7: render investigation

Baseline: `f4f85cfe6cc56d6fd17345a00f469f4d2cdf0d9d`. Render candidate: `cea0d613b33bb38b7fb962bd8cc0a8b8ab63f6e1`, including adaptive controller `7d24e41a7a932dcc42bf91fb03c754625a078dc2`. GitHub commits were created from exactly the local tested trees (matching Git tree SHA); local benchmark revision fields can therefore name different commit headers, or show staged work-in-progress.

## Findings and changes
- V7 used a 36 ms quality-controller threshold: a steady 20–25 ms (50–40 FPS) could never trigger a lower framebuffer tier. The revised controller waits for two consecutive slow windows and uses the existing 0.83x linear scale (~31.1% fewer 3D pixels). Full HUD resolution and live shadows remain; heavy overload retains the preceding emergency floor. Healthy 60 Hz stays full; recovery probes and backoff avoid oscillation. Fixed-buffer benchmark disables adaptation.
- Roadside and city instancing submitted offscreen geometry around the loop. Example: the single lamp-head draw submitted all 100 fixtures (6,400 triangles) at every profiled pose; other static banks likewise spanned the circuit. Immutable, non-shadow-casting opaque instances now use frustum-tested world-space spans with geometry extents; only visible spans are submitted, and only a changed mask updates streams. Colour and fixture footprint use the exact same compacted slots. There is no distance fade, lowered LOD, removed effect, or car material change. Permanent bounds cover all instances even on re-entry.
- Draw the ground plane after opaque blockers, before the horizon and transparent overlays. Reuse the established flat-face diffuse lighting helper on its constant-normal surface. Keep all source textures, city placement, shadows, cars, physics and controllers.

## Same-buffer evidence
`node apps/web/bench/almaty-benchmark.mjs --software --chrome=<chromium> --all-on --through-lap --modes=720p --repeats=2 --frames=8 --warmup=4 --out=<dir>`. All eight features on; actual buffer 1280×720; identical eight measured poses, ending at 1054.46 m, pose hash `93bbf85b`. Each trial uses a fresh browser context, four warmup poses and eight samples distributed across the full lap. Short runs on a shared cloud machine are used for work attribution, **not** a display FPS acceptance test.

| Version | Median calls | Median triangles | Mean completed-frame intervals (two runs), ms | Median GPU query times (two runs), ms |
|---|---:|---:|---|---|
| Baseline | 125 | 105,464 | 578.89 / 587.49 | 443.80 / 463.75 |
| Static compaction alone | 108.5 | 84,036 | 577.01 / 593.71 | 431.46 / 461.46 |
| Static compaction + late terrain and plane lighting | 108.5 | 84,036 | 524.98 / 672.89 | 365.94 / 517.81 |

13.2% fewer median submissions and 20.3% fewer median triangles are deterministic. Wall times **do not establish a repeatable software-renderer speedup**, much less a Mac FPS guarantee. Each JSON includes per-pose draws, triangles, frame and CPU/GPU timings, exact renderer and buffer. Reproduction on the target GPU/browser is separate.

## Pixel comparison
Separate real WebGL readbacks (timing intentionally excluded) from 12 start-to-finish poses using the same seed, replay, camera and dimensions. Eleven frames identical channel for channel; one frame differed in two of 921,600 pixels by 1/255 on green only. Across all 11,059,200 pixels, no other changes. Final full-page 1280×720 captures including HTML HUD were also identical. See `visual-parity.json` for per-pose hashes. This comparison doesn't certify native Safari rendering and does not measure 12 consecutive wall-clock frames.

## Automated coverage
Tests include persistent 40/50 Hz, native 60 Hz, isolated hitches, hidden/unconfirmed windows, recovery and failed probes, instance order/range restoration, colour/fixture attributes, no redundant GPU uploads on stationary masks, geometry edge intersections, and off-camera shadow-caster retention.
