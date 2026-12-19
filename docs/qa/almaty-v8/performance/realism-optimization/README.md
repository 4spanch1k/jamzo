# Almaty Rush · full-grade section acceptance

The only target is `performance/almaty-v8`. A = game baseline `9f06f8b`; its two tooling-only commits do not change game code. B = candidate game `7701e517`. All eight feature switches on, adaptive resolution off. No MacBook, phone, or hardware renderer was used for these measurements.

Renderer: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` · Chromium 158.0.8127.0. Through-lap production race physics/input tape ticks 30–510, starting at ~11.2 m and ending at 243.305 m. Pose/lens + all cars fingerprint `c13de8f2`. New page per trial, 30 warmup presentations before 120 measured ones. Percentiles are linearly interpolated over each trial. FPS = 1000 / mean frame interval; GPU is a timer-query duration on the software device, CPU is render-loop main-thread elapsed time (physics, camera, scene update, draw submission and markers); it is not whole-process busy time. The completed-render frame interval is backpressured by at most two in-flight GPU frames (not display presentation timestamps); FPS here is not hardware FPS.

| Order | WebGL buffer | FPS | Mean ms | p50 | p95 | p99 | max | σ | CPU p50/p95 | GPU p50/p95 | draws p50 | tris p50 | time s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1920×1080 | 2.176 | 459.55 | 449.90 | 586.51 | 649.57 | 1199.90 | 105.79 | 2.50/6.31 | 405.05/528.92 | 102 | 84930 | 55.15 |
| B1 | 1920×1080 | 2.373 | 421.37 | 416.85 | 533.91 | 616.36 | 1319.30 | 109.71 | 2.60/10.87 | 377.95/464.08 | 96 | 70540 | 50.56 |
| B2 | 1920×1080 | 2.368 | 422.32 | 416.60 | 522.20 | 581.30 | 1033.20 | 88.88 | 2.60/7.01 | 381.18/475.08 | 96 | 70540 | 50.68 |
| A2 | 1920×1080 | 2.285 | 437.64 | 433.45 | 550.32 | 709.78 | 1050.10 | 96.00 | 2.60/6.52 | 394.96/492.26 | 102 | 84930 | 52.52 |
| A720 | 1280×720 | 4.032 | 248.04 | 246.90 | 350.01 | 363.72 | 649.90 | 61.12 | 2.50/5.20 | 224.41/307.50 | 102 | 84930 | 29.77 |
| B720 | 1280×720 | 4.206 | 237.75 | 233.20 | 299.72 | 403.55 | 682.50 | 58.73 | 2.60/6.61 | 212.43/282.58 | 96 | 70540 | 28.53 |

## Paired interpretation

- A1 → B1: mean frame interval -8.31%; p95 -8.97%; p99 -5.11%; GPU p50 -6.69%.
- A2 → B2: mean frame interval -3.50%; p95 -5.11%; p99 -18.10%; GPU p50 -3.49%.
- A720 → B720: mean frame interval -4.15%; p95 -14.37%; p99 +10.95%; GPU p50 -5.34%.
- A1 → A2: mean frame interval -4.77%; p95 -6.17%; p99 +9.27%; GPU p50 -2.49%.
- B1 → B2: mean frame interval +0.22%; p95 -2.19%; p99 -5.69%; GPU p50 +0.85%.

Across the two full-HD pairs, mean frame time fell by 8.31% and 3.50%, and p95 fell in both. A/A mean drift is 4.77%; the second margin is within that variation. Direction is favorable on this software machine, but do not promise a precise speedup. A candidate frame exceeded 1.3 s, so stable frame delivery and 60 fps are not demonstrated.

Draw/triangle counts repeat at identical poses across runs, independent of timing noise. Texture count and geometry count are renderer counters, not VRAM bytes. Longest measured frame and p99 are reported; two balanced repeats at 1080p do not establish a hardware delivery SLO. One 720p pair is directional, not a replication.

## Verify on a Mac GPU

From the repository root with the checked-out revision, dependencies installed from the lockfile and Google Chrome available, run `pnpm benchmark:almaty --all-on --through-lap --modes=720p,1080p,native --repeats=3 --warmup=30 --frames=120`. Do not specify `--software`. Compare revision A and B on mains power, under the same thermal state, with the same Chrome version and no concurrent GPU workloads. Inspect the reported WebGL adapter, drawing buffer, p95/p99 and raw per-frame data. Native mode requires macOS display metadata.

For the component matrix use `pnpm benchmark:almaty` (production build, browser, captures, JSON and HTML generated automatically); that default protocol intentionally uses the historical short tape.

## Evidence

`summary.json` contains exact numbers and half-by-half cost; `raw.json` contains the per-frame timings with the original run provenance. Images are real gameplay screenshots, not renders of a concept. See the paired images/pose metadata and clip metadata and distinguish visual evidence from measured performance.

- [Same lap-line frame, before and after](lap-before-after.webp)
- [Four matched road views](road-before-after.webp) · individual road change only, with the stock camera geometry inspected forward, obliquely and looking back.
- [Full statistics](summary.json) · [raw trial data](raw.json)

### What changed

- Hero-coupe clearcoat, interior, glass, tires and near storefront materials remain unchanged. The mid-distance flat facade probe moves constant sky evaluation to vertices; only selected distant facade gloss uses interpolated probe samples. This is not a global effect disable. See [reflection study](../facade-reflections.md).
- Conservative per-instance frustum culling preserves instanced groups. Close facade panes and the shadow pass keep their full geometry. A screen-space threshold and hysteresis make the distant window returns disappear only when subpixel. See [city geometry study](../hero-geometry.md).
- Baked return asphalt matches both junctions with a common BRDF, shared micro-normal and stitched mesh normals. At 160.5 m the median discontinuity measured on the real framebuffer fell from 25.4–36.6 to 1.5–2.0 RGB levels (out of 255) over the three views, using nearby paired surface points that exclude line paint. At the second join near 222 m it fell from 34.6 to 2.5. The two replacement maps are ~30.5 kB smaller together than the old return tile.
- The original panorama and its one tower remain. Baked residential window bays replace the previous procedural window grid; a feathered foothill plate reveals the hill behind existing buildings without a new WebGL pass. The warm key changes slightly. Only the loaded hero pavement avoids duplicate static PCF samples; the existing city/vehicle shadow receivers remain.

### Production entry point

`pnpm check` passed (127 tests; lint, typecheck, web and server production builds). Playwright on the production build passed three tests (51.2 s): solo keyboard from lobby, touch control and retry, and a four-controller room including reconnect and authoritative score. The optical-grade results above concern Chrome's SwiftShader device; no claim that hardware timing meets 60 fps.
