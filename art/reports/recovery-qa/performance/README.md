# Full-lap matched Full HD software benchmark

Baseline runtime `a7829811532984aa7580b5b26a1c949d786f4bb8`. Restored code `ec09f87797bb6630daa805d44f3e431141381086`. Four **sequential** fresh production builds, all features on. Each has 30 warmup + 120 measured frames, verified canvas/CSS/drawingBuffer 1920×1080, scale 1, adaptive resolution off, all reaching 243.304524 m; same deterministic replay c13de8f2. Candidate worktree had only QA capture/test changes; compared game source, public assets, server, shared packages and benchmark sources matched its checked-out commit. Cloud, ANGLE SwiftShader only. No hardware 60 FPS claim.

| Run | Avg FPS | Mean ms | p50 | p95 | p99 | Max | CPU submit median ms | GL timer median ms | Draws median | Triangles median | >1s frames |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1.48 | 677.05 | 588.20 | 1440.60 | 2233.96 | 2333.30 | 3.25 | 531.81 | 96.00 | 70,540 | 8 |
| B1 | 1.30 | 771.08 | 752.60 | 1183.40 | 1594.57 | 2066.40 | 3.50 | 690.49 | 103.50 | 73,548 | 12 |
| B2 | 1.38 | 726.77 | 685.60 | 1084.43 | 1277.84 | 2283.20 | 3.45 | 631.95 | 103.50 | 73,548 | 11 |
| A2 | 1.55 | 645.23 | 598.65 | 951.17 | 1225.45 | 1748.10 | 3.35 | 548.36 | 96.00 | 70,540 | 4 |

Matched mean-frame changes A1→B1 and A2→B2: +13.89% and +12.64%. Baseline A/A drift 4.70%; candidate B/B drift 5.75%. Positive means slower. Recovered materials and scenery increase scene cost; accepting the art pass is not a speed-up claim.

FPS is 1000 divided by mean completed frame time with GPU fences; not browser presentation rate. GPU samples are EXT_disjoint_timer_query_webgl2 around render on a software implementation, neither physical GPU performance nor hardware frame budget. CPU is main-thread submit time including back pressure, not CPU utilization. Fractional draw medians arise from averaging the middle two frames.

Scene texture **payload estimate**, not VRAM: 22,964,252 → 48,179,056 bytes at fixed capture pose. Excludes buffers, driver overhead, depth/stencil and CSS panorama. Renderer residency counts are in each raw results file. All shader and server errors remain separate from these timing figures.

MacBook Air: run `pnpm install --frozen-lockfile && pnpm benchmark:almaty` from the checked-out branch, with hardware acceleration enabled and no headless/software/Chromium overrides. Check reported WebGL renderer and drawingBuffer before using results to assess 60 Hz.
