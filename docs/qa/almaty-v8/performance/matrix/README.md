# Almaty Rush: component costs on SwiftShader

**Software renderer only. No MacBook Air FPS or native panel result is claimed.** This test measures completed rendering throughput. Hardware evidence is needed before changing shipping quality.

Source: 81ede0f8be8db26b88309173da56d45390fef079; tree a794d46a41d8249e32431ba1594c8e96433227db. Application candidate: 384702e8. Chromium 158.0.8127.0. Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver).

[Full-resolution before](before-1080p.png) · [Full-resolution after](after-1080p.png) · [Raw trials](results.json) · [Independent checks](independent-checks.json) · [Offline HTML with frame previews](report.html) · [Mac hardware command](../../../almaty-benchmark.md)

The raw JSON retains the original capture filenames; the offline HTML contains smaller embedded previews for each condition. The two linked 1080p PNGs are unscaled captures. The compact traces retain relevant renderer-thread spans but are not full Chrome trace dumps.

## What was compared

Identical camera and four car poses from the real 60 Hz solo race and input tape (steering + boost). Each variant advanced from ticks 30 to 270 through the demo, ended at 136.303 m, and submitted the same pose sequence. The renderer displayed an actual Three.js scene, not an image or video.

At each resolution: two shuffled repeats of all-on and eight single-feature ablations; two shuffled 2×2 factorial blocks for the two largest costs. **26 trials per resolution, 52 total**. Each fresh page completed asset loading, then 4 warmup and 8 measured poses. This is a short exploratory matrix, not a release-grade frame-time distribution. Production HUD sync, physics and scene updates are active; server/client networking is outside scope. Two additional traced replays are excluded from rankings.

No adaptive resolution. Drawing buffer verified during every measured frame. All 52 pose fingerprints equal 3fbc1255. Maximum two in-flight frames; GPU drained asynchronously before and after scoring. FPS is 1,000 / mean completed-frame ms including rAF pacing, not physical display timestamps. Disjoint GPU timers wrap WebGLRenderer.render; CPU is main-thread callback elapsed time (including driver backpressure), not utilization. Counts include shadow passes. Raw data contains individual samples, p50/p95/p99/max, texture and geometry counts (objects, not VRAM bytes).

## 1280 × 720

Median of two run summaries. CPU/GPU are medians of within-run p50s. Saved ms compares mean completed-frame times to the all-on control in that same block. Negative or sign-changing deltas do not support removing the effect. Draws and triangles are median pose submissions.

| Disabled | FPS | Frame ms | Saved ms: repeat 1 / 2 | CPU ms | GPU ms | Draws | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|
| **None (all on)** | 3.23 | 310.4 | — | 4.52 | 261.4 | 103.5 | 88950.5 |
| reflections | 4.95 | 202.1 | +89.7 / +127.1 | 3.67 | 169.0 | 103.5 | 88950.5 |
| buildings | 4.81 | 208.2 | +81.4 / +122.9 | 4.10 | 174.2 | 85 | 65457 |
| shadows | 3.87 | 259.6 | +54.2 / +47.4 | 4.55 | 210.8 | 103.5 | 88950.5 |
| vegetation | 3.67 | 272.9 | +16.8 / +58.3 | 4.02 | 226.7 | 98.5 | 80080.5 |
| postprocessing | 3.61 | 277.2 | +20.9 / +45.6 | 4.05 | 239.8 | 103.5 | 88950.5 |
| glass | 3.55 | 281.5 | +12.2 / +45.7 | 4.35 | 248.4 | 98 | 88590.5 |
| vehicleDetails | 3.12 | 322.6 | -3.6 / -20.7 | 3.78 | 278.2 | 79.5 | 70414.5 |
| roadMaterials | 3.05 | 339.5 | -106.2 / +48.1 | 4.82 | 273.0 | 103.5 | 88950.5 |

**Interaction:** reflections × buildings; Δ = full − A off − B off + both off: +86.0 / -2.2 ms (median +41.9). Sign changed; no stable interaction established.

**Visual parity with defaults:** 826 / 921,600 RGB pixels differ. Half-open bounding box: [183, 76, 225, 126]. Mean absolute channel errors (of 255): 0.0087 / 0.0079 / 0.0069. Not byte-identical; cause of the small discrepancy is not verified.

## 1920 × 1080

Median of two run summaries. CPU/GPU are medians of within-run p50s. Saved ms compares mean completed-frame times to the all-on control in that same block. Negative or sign-changing deltas do not support removing the effect. Draws and triangles are median pose submissions.

| Disabled | FPS | Frame ms | Saved ms: repeat 1 / 2 | CPU ms | GPU ms | Draws | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|
| **None (all on)** | 1.75 | 572.1 | — | 4.08 | 489.8 | 103.5 | 88950.5 |
| reflections | 2.47 | 405.4 | +192.3 / +141.0 | 4.05 | 309.0 | 103.5 | 88950.5 |
| buildings | 2.33 | 429.1 | +130.2 / +155.7 | 4.12 | 345.4 | 85 | 65457 |
| shadows | 2.16 | 463.5 | +111.4 / +105.8 | 3.98 | 377.4 | 103.5 | 88950.5 |
| vegetation | 2.00 | 502.5 | +43.9 / +95.3 | 4.88 | 402.8 | 98.5 | 80080.5 |
| glass | 1.95 | 513.2 | +85.1 / +32.7 | 3.70 | 434.7 | 98 | 88590.5 |
| postprocessing | 1.94 | 516.5 | +65.6 / +45.5 | 3.55 | 448.6 | 103.5 | 88950.5 |
| roadMaterials | 1.90 | 526.7 | +30.9 / +59.9 | 4.75 | 453.3 | 103.5 | 88950.5 |
| vehicleDetails | 1.90 | 527.0 | +48.9 / +41.1 | 4.42 | 432.2 | 79.5 | 70414.5 |

**Interaction:** reflections × buildings; Δ = full − A off − B off + both off: +92.7 / +106.4 ms (median +99.5). Two repeats only; do not extrapolate linearly.

**Visual parity with defaults:** 968 / 2,073,600 RGB pixels differ. Half-open bounding box: [241, 99, 285, 150]. Mean absolute channel errors (of 255): 0.0031 / 0.0029 / 0.0026. Not byte-identical; cause of the small discrepancy is not verified.

* [720p main-thread trace](cpu-720p.json): observed 1 major/minor GC event(s), 3.26 ms total in 2283.3 ms; script span union 53.8 ms. An unemitted category does not establish absence of work.
* [1080p main-thread trace](cpu-1080p.json): observed 0 major/minor GC event(s), 0.00 ms total in 5383.6 ms; script span union 91.3 ms. An unemitted category does not establish absence of work.

## What to do next

1. Run `pnpm benchmark:almaty` on the presenting MacBook Air with installed Chrome and hardware acceleration. Keep Chrome visible. Check Apple GPU identity, three actual buffer sizes and three full repeats.
2. Test environment sampling on rough, distant buildings before changing foreground materials. Keep the hero cars and glass reflective; compare an isolated district/LOD optimization against this fixed replay on the real GPU. Do not disable architecture or reflections wholesale.
3. Retain the independently proven [redundant late-texture shadow rebuild fix](../../shadow-stream/README.md). It avoids a bounded startup depth pass, not a proven steady-state FPS increase. Separate baseline captures are for visual parity, not a valid A/B speedup claim.

```sh
# Reproduce this cloud diagnostic with a local software Chrome
pnpm benchmark:almaty --software --chrome=/tmp/chromium --quick-matrix --modes=720p,1080p --frames=8 --warmup=4 --repeats=2 --cpu-trace
```
