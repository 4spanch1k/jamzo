# Matched visual audit and actual play checks

Production baselines: `9b58b6883d159363a012695b4e3ce337fb38d8cf` → `1dc77af389c03f93e3238d855f8303a7a585ff54`. Baseline capture uses the QA branch with identical app/server/assets to the former SHA. Diagnostic hooks exist only in camera/profiling builds. No tests write to remote players or a hosted Jamzo instance.

| Requested | Actual m | Physics tick | Draws A → B | Triangles A → B |
|---:|---:|---:|---:|---:|
|0|0.000|0|114 → 118|84,722 → 92,580|
|30|29.868|68|112 → 116|83,224 → 88,674|
|60|60.035|123|99 → 102|74,636 → 74,032|
|90|89.803|177|107 → 110|73,566 → 73,374|
|120|119.803|237|109 → 111|74,574 → 74,782|
|150|149.803|297|102 → 104|68,428 → 65,982|
|180|179.998|357|91 → 94|60,132 → 59,990|
|210|210.031|440|105 → 109|69,654 → 78,140|
|243|242.805|509|114 → 119|84,140 → 91,602|

9/9 repeated gameplay screenshots match eye, car transform, rival positions/FOV and simulation time before any pixel analysis. All 18 are native 1920×1080 (GL drawingBuffer, CSS-sized canvas, PNG), DPR 1, all assets loaded; adaptive resolution off. The individual racing stills use native PNG; the three contact sheets here are shrunken for readability; the rightmost thumbnail is an amplified absolute RGB difference and is **not** an image-quality score.

[0–60 m](circuit-contact-1.jpg) · [90–150 m](circuit-contact-2.jpg) · [180–243 m](circuit-contact-3.jpg) · [gameplay and inspection angles](final-gameplay-contact.jpg) · [video transition 7–8 s](return-bend-filmstrip.jpg) · [paired timing + limits](final-performance/benchmark-README.md) · [raw final poses and hashes](candidate-circuit.json) · [baseline control](baseline-circuit.json)

Scene texture payload by mip/face/format: baseline 48,179,056 vs candidate 49,577,156 bytes; counted textures 26 → 27, unmeasured 0 → 0. This is **not driver-resident VRAM**; it excludes buffers, depth/MSAA images and platform overhead.

## Network and capture

Three production E2E scenarios passed, including desktop solo, touch solo, and a server round. QR raster decoded locally; four independent mobile Chromium contexts joined with the decoded URL, all four fired nitro, one disconnected/rejoined the same identity and all four showed authoritative finishing scores. Not physical phones. Scores/observations: [room test](round.json); [test durations](e2e-summary.json); [live projector capture metadata](live-host-window.json).

Uncut deterministic HUD export: 960×540, 129 frames at 15 presentation fps, from 0.000 to 243.305 m, 8.600000 s [frame ledger](stepped-lap.json). Offline, not wall-clock or proof of frame rate.

Separate wall-clock take: 640×360, 32 unique game-buffer samples, 14.453 s of real wall time, 0.000–245.692 m, maximum inter-frame gap 5.332 s, original wall-clock timestamps, no interpolation [ledger](live-lap.json). Capturing the WebGL surface omits the separately rendered DOM HUD. Readback overhead and SwiftShader preclude hardware-FPS conclusions.

Reference art supplied privately has not been uploaded to this repository. Only genuine game imagery is published here. The numeric tests are reproducible; they cannot certify photorealism.

All four room cars eventually wrecked, and the server completed that round; this is not a claim that all four finished three laps. See [nine-sector visual findings in Russian](sector-audit-ru.md) and [the real projector / controller](live-room-and-controller.jpg). The production race length remains unchanged.
