# JAMZO host: measure real frames, not idle requestAnimationFrame
Use a disposable **local** room and a production build. This opt-in benchmark does not ship in the games. It opens the actual host page, selects each game, joins four separate Socket.IO controllers across the four teams, and sends inputs on a repeatable schedule. See the normal catalog E2E for QR/controller UI testing: this is a host-render benchmark, not a phone or venue-network test.

## Run on the event computer
Use Node 24 and the project’s pnpm version. From the repository root:
```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright install chromium
pnpm start
```
In another terminal on the same computer:
```sh
BUILD_REV=$(git rev-parse HEAD) REQUIRE_60=1 node apps/web/bench/host-fps.mjs
```
Connect the actual projector, set the display to 60 Hz, use mains power, turn hardware acceleration on, keep the host visible and close competing tabs. Use a **clean checkout**; BUILD_REV identifies the build served, not necessarily the harness checkout. Set WIDTH and HEIGHT to the projection viewport in CSS pixels (default 1920×1080, capture DPR 1). If using system Chromium set CHROMIUM to its executable. Inspect the effective stage rectangle and backing-buffer sizes in the report; the host page is not a fullscreen canvas. A small framebuffer stretched onto a large screen is not equivalent to native-resolution rendering.

By default each game gets three new rooms, 3 seconds of render warmup, then sampling until the server ends the round. A fixed window (e.g. REPEATS=1 WARMUP_MS=1500 SAMPLE_MS=4500) is **diagnostic only**. For controlled development comparisons, use the same host, build mode, viewport, Chromium version, renderer and dimensions. Run candidates serially with no competing GPU work, repeat, and compare distributions; levels can be random. Software diagnostics: set HEADLESS=1 SOFTWARE=1; explicitly uses SwiftShader. Use GAMES=rocket-rush,color-war for a subset, HOST_URL for a local test port, OUT to separate artifacts.

## Read the report
The JSON contains raw times of the first WebGL2 geometry submission in each animation frame of the real stage, pixel-buffer size changes, visible stage size, renderer string, active input ACKs, game updates, and page errors. FPS is draws-per-distinct-frame divided by the entire sample duration, not the reciprocal of the fastest interval. p50/p95/p99 are actual **submit interval** milliseconds. First/last idle gaps count for worst gap and missed slots; missed 60 Hz display slots are an estimate from gaps (nearest 16.67 ms). `overBudget17ms` allows submillisecond timer jitter. Screenshots are taken after timing so readback does not distort samples; use separate gameplay recordings to judge moving detail. No results include session tokens.

**Hardware-candidate threshold:** every run across all five games must be valid, foreground and headed on a renderer not known to be software, with full-round sampling and at least three repeats. Each needs ≥59 average FPS, p95 ≤18 ms, p99 ≤25 ms, worst gap ≤50 ms, estimated missed slots ≤1%, and a render buffer of at least 70% of stage size on each axis. This is a minimum, not proof that the art looks sharp. Under REQUIRE_60, failure to qualify returns a nonzero status (raw results remain). A positive result is still **not** a projector scan-out measurement: verify the renderer actually identifies the target GPU, check the Chrome performance trace for compositor/presentation drops, review real gameplay at target visual quality, and run a phone/venue rehearsal. Never certify a device from SwiftShader.

### Almaty Rush render profile
Use the same local production server, monitor and hardware setup above. On the MacBook Air do **not** set SOFTWARE, HEADLESS or an ANGLE override. Repeat complete rounds on the connected projector:

```sh
GAMES=almaty-rush ALMATY_PROFILE=1 ALMATY_FULLSCREEN=1 WIDTH=1920 HEIGHT=1080 REPEATS=3 \
  BUILD_REV=$(git rev-parse HEAD) OUT=artifacts/almaty-profile node apps/web/bench/host-fps.mjs
```

ALMATY_FULLSCREEN asks the browser to project the existing race window with its HUD via the Fullscreen API; a mismatch to the requested CSS dimensions invalidates that trial. Omit it to profile the regular host dashboard. The viewport is 1920×1080, not a guarantee of a 1080p framebuffer. Compare the reported canvas rectangle and buffer dimensions throughout the run. Four socket controllers drive the genuine game; the five-game acceptance flag does not apply to an individual profile. Keep raw JSON, screenshot, commit, browser, display refresh, GPU and power mode with each run.

Per-trial `profile` contains draw calls and **submitted** triangles per rendered frame (including instances), render-callback CPU-wall duration and main-thread long tasks overlapping the sample. CPU-wall duration includes pauses waiting for the driver; it isn't pure processor time. Counts cover WebGL2 drawArrays/drawElements and their instanced forms, the paths used by this scene. When the disjoint-timer extension is available, the probe times the first draw to end of its animation callback for every 16th frame (up to 96 queries). This excludes work before that draw and presentation. Missing/disjoint/unavailable timer samples are not zero GPU time. The renderer string, timer results and screenshot are read **after** timing; no synchronous metadata query is part of the startup gap.

Use p50/p95/p99 together with worst frame gap. Review raw
backbuffer transitions and validity before interpreting samples; a software-only, too-short or hidden run cannot establish hardware 60 FPS. Compare an uninstrumented/default benchmark too: per-draw hooks and occasional timer queries add overhead. GPU texture memory, exact shader compile time and GC attribution are not inferred from frame gaps.

### Recorded before the rebuild (cloud, not a hardware benchmark)

[Raw sample](qa/almaty-profile/baseline.json) · [Actual 1920×1080 host screenshot taken after timing](qa/almaty-profile/almaty-rush-1.jpg). Production scene `291658f`, profile tree `0f7236e` (local harness `b0c8756`, published equivalent `25bc9a8`). One short 7,009 ms active-race window, 1,000 ms warmup, 4 network controllers, 67 accepted input acknowledgements and 77 game updates; no page errors. Chromium 158.0.8127.0 headless using SwiftShader, not a Mac GPU. At native fullscreen CSS 1920×1080 the framebuffer went **1920×1080 → 1286×723**.

| Measurement | Observation |
|---|---|
| Actual draw-submitting frames | 6 (0.86 FPS) |
| Frame intervals p50 / p95 / p99 / worst gap | 735.0 / 4172.1 / 4172.1 / 4172.1 ms |
| Calls per submitted frame, p50 / max | 72 / 77 |
| Submitted triangles per frame, p50 / max | 44,826 / 44,840 |
| Rendering-callback wall time, p50 / max | 2.1 / 3880.2 ms |
| Main-thread long tasks overlapping capture | 1 (3882 ms) |
| Asynchronous GPU timer | Extension present; no completed sample available during readout |

Only **five frame intervals** contributed percentiles; these are observations, not a stable percentile estimate. The long callback coincided with the change in backing-buffer size; correlation does not establish why it blocked. Never use this result to infer physical hardware FPS, GPU time or a GPU-versus-CPU split. Repeat on target hardware and capture a separate browser trace before modifying the adaptive-resolution policy.

### Integrated candidate b1ec6e8 (same cloud, not the final hardware gate)

[Raw 7-second sample](qa/almaty-profile/hero-b1ec6e8.json). Chromium 158.0.8127.0 headless SwiftShader, native fullscreen CSS 1920×1080, four controllers, 66 accepted commands and 72 game updates; no page errors. The integrated candidate was already at 1286×723 backing resolution when sampling began. It drew 17 frames in 7,014 ms (2.42 FPS), with frame intervals p50 / p95 / p99 of 360.8 / 994.3 / 994.3 ms and a maximum gap of 994.3 ms. Median / maximum were 60 / 90 draw calls and 43,694 / 69,666 triangles. The longest render callback was 487.4 ms; there was one 490 ms long task and one completed GPU timer query (152.64 ms, software). One timer sample cannot establish a GPU distribution.

The previous cloud run's screenshot covers the same CSS viewport but its backing buffer changed from 1920×1080 to 1286×723 during the sampled window. These short samples use different actual resolutions for part of the run; they do not establish a native-resolution speedup. The candidate is not at 60 FPS in this environment. Use a headed, repeatable 1080p test on the actual target Mac before drawing hardware conclusions.

### QA-accepted RC 841ffea (cloud sample)

[Raw RC 7-second sample](qa/almaty-profile/hero-841ffea.json). The same headless SwiftShader browser and 1920×1080 fullscreen setup submitted 25 frames in 7,038.1 ms (3.55 FPS) at 1286×723 backing resolution. Frame intervals p50/p95/p99 were 200.6/739.2/807.1 ms; max gap 807.1 ms. Median/max were 59/102 draw calls and 42,574/73,496 submitted triangles. No observed long tasks or page errors; 61 accepted controller inputs and 72 game-state updates. One software timer result is not a distribution. Samples do not establish a stable comparative result or a real-hardware FPS claim.
