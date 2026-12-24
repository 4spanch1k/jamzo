# CPU: solo physics vs venue presentation

The solo clock on Node 24.24.0 took median 0.00752 ms / p95 0.01430 ms to advance and median 0.00342 ms / p95 0.00569 ms to sample. 121,620 frames from 20 full runs at 59.94 Hz after six warm-up runs, identical input and final simulation/presentation checksum. This does not measure a browser, GPU or Mac. The solver was not changed.

The event screen was re-running packet-only React work on every interpolation frame, including seeding and discarding a race and rebuilding the timing tower even when no packet arrived. Cache only the packet presentation (including presence masks). The live pose, sound and minimap still update at the original rate, and server/input/solo code is unchanged.

## Browser replay

From the repository root, with dependencies and Playwright Chromium installed:

    node apps/web/bench/almaty-venue-cpu.mjs f4f85cfe6cc56d6fd17345a00f469f4d2cdf0d9d

Optionally set JAMZO_CHROMIUM to an installed Chromium binary. This harness builds the baseline and current venue modules against the same local dependencies. It drives four authoritative crews for twelve simulated seconds, 120 packets and 720 virtual presentation frames. The React HUD, minimap, interpolation and audio component run in a real document in production mode. The 3D boundary records poses instead of rendering; audio is not unlocked, packets are local, and elapsed times cover synchronous JS + React commit, not browser paint, GPU, end-to-end frame time or FPS. The controlled clock deliberately does not measure event-loop scheduling. This is an isolated component cost, not proof of what limited an individual laptop.

Chromium 158.0.8127.0, four warm-up sequences followed by six alternating paired runs. Median total over 720 display samples: **115.55 ms baseline vs 72.35 ms patched** (37.4% less CPU work; about 0.060 ms per display sample). Timing-tower calls: 834 vs 120. Race initializers: 954 vs 121. All 834 rendered pose deliveries remained; 32 DOM-and-pose checkpoints produced the same digest on every trial. Raw trials in venue-replay.json. No reduction to fidelity, pose cadence or input rate.
