# Almaty Rush V7 — performance repair, 2026-12-24

## Scope and verdict

The reported symptom was 40–50 FPS on the owner's MacBook Air. This branch addresses four measured sources of unnecessary work and a proven adaptive-quality control gap. The user's original foreground/browser workload did **not** reproduce at 40–50 FPS in an isolated headless hardware Chromium. Do not interpret the results as a measured 40→60 uplift or as confirmation of the user's original foreground Safari/Chrome workload.

Baseline V7: `f4f85cfe6cc56d6fd17345a00f469f4d2cdf0d9d`; portable candidate runtime: `0d0ec1305c2e142d864750b8227d9f9ee241155f`. Subsequent commits add evidence, benchmark-only parser fixes and a type-only import cleanup. Other games, main, develop and feature/almaty-v7 were not changed. No paid dependencies.

## Root causes and corrections

- Adaptive framebuffer reacted only at mean >36 ms (~28 FPS); ordinary 40–50 FPS never lowered framebuffer work. Hysteresis now reacts to sustained mean >=19.5 ms, steps to 83% linear resolution (31.1% fewer 3D pixels), preserves shadows at ordinary overload, recovers gradually and backs off failed probes. At 60 Hz it preserves full quality; the HTML HUD/skyline remain display resolution.
- Repeated equivalent Web Audio control submissions: [exact-target deduplication](../almaty-v7/fps-audio/README.md), replay 113,084→52,064 submissions (−54%), waveform RMS error 2.43e−7 relative to 0.0501 reference; contact/one-shot onsets preserved.
- Redundant React HUD timing and projector starts: [paired CPU measurement](../almaty-v7/performance/cpu/README.md), 834→120 HUD renders, equivalent display pose stream; six paired samples median 115.55→72.35 ms aggregate (−37.4%).
- Whole-course static geometry submitted outside the camera view: [conservative culling and scene evidence](render/README.md). No game geometry, controls, physics, or audio assets removed; 11/12 fixed 1280×720 poses pixel-identical; the remaining pose had only two pixels differ by one green-channel bit.

## Actual MacBook Air Apple M4 hardware

Chromium 160.0.8195.19, ANGLE Metal Apple M4, WebGL hardware enabled, isolated headless browser, no foreground UI takeover. 2560×1664 exact physical pixel drawing buffer: same full-lap deterministic pose tape, fingerprint a2e470bf, 70 warmup and 180 sampled frames per arm. Interleaved three-way A/B/C order (three repetitions), all features on, no forced quality downgrade. The mid arm is the candidate before static culling (`71b26bf`).

| Arm | FPS, 3 repeats | Median per-frame GPU ms, by repeat | p95 interval ms, by repeat | Median draws | Median triangles |
|---|---|---|---|---:|---:|
| Baseline | 59.676 / 60.016 / 60.002 | 6.533 / 4.488 / 5.054 | 17.105 / 17.205 / 17.000 | 120.5 | 101441 |
| Mid | 60.008 / 60.002 / 60.004 | 4.446 / 4.939 / 4.816 | 17.205 / 17.005 / 17.000 | 120.5 | 101441 |
| Candidate | 60.010 / 60.006 / 60.004 | 4.607 / 4.701 / 4.315 | 17.400 / 17.000 / 16.900 | 106 | 80044 |

Median across GPU repeat medians 5.054→4.607 ms, variable samples (an earlier non-interleaved set gave baseline 4.31/5.15/5.91 vs candidate 6.85/6.91/5.87); no guarantee of frame-rate uplift on an already 60 Hz capped workload. Draw calls −12.0%, triangles −21.1% on native buffer. Candidate's interleaved max frame 17.7ms; baseline one 33.3ms frame. Additional fixed 1080p runs all were ~60 FPS, no systematic GPU gain demonstrated there.

Live solo race, same 199–650m section, 1440×900 CSS DPR2, actual 2304×1440 framebuffer. Off/on/off, every arm warmed. Both baseline and candidate ~60 FPS with audio active or muted; every sampled interval <=25 ms. With sound on: 13,714→8,682 AudioParam calls (−36.7%), mean draw calls 118.79→103.59 (−12.8%), CDP main task totals 2334.39→1906.78 ms (−18.3%, supporting observation, not isolated CPU causality). Audio graphs running on both, all four vehicles visible.

Controlled 45 FPS pacing in live browser (intentionally skipped every fourth animation callback on same Mac; NOT natural hardware slowdown). 0–304 m. Baseline stayed 2304×1440 for all 593 samples. Candidate began 2304×1440, switched to 1912×1195 at station 51, 221 samples at full / 371 samples at lower buffer. Both remained externally paced ~45 FPS (correct; imposed throttle cannot be overcome). This proves the adaptive quality path actually reaches WebGL in a live race; it does not prove recovery to 60 FPS in the original foreground workload. Invisible native WebKit window was hidden and race never started; no Safari claim.

## Acceptance

- 283 unit/integration tests, production builds, TypeScript and lint passed (existing non-fatal warnings).
- 6/6 production Chromium scenarios: live audio graph and mute, authoritative four-team barrier hits, four QR browser controllers and rejoin / scoring, held steering, projector/lobby keyboard, phone touch/replay. Physical phone hardware not retested.
- Portable Node24 build: 9,101,345 bytes, SHA256 `95d1c93480f64431bdca6ef70f0b52c0871c7365aad74007240b0f4535cb7d01`; 1019 manifest files verified from fresh extraction; server health, game page, audio byte parity and two independent Engine.IO polling host/controller joins passed.
- Launch from extracted root: `node apps/server/dist/index.js`, open http://localhost:3001/rush.

The final external check is the owner's ordinary browser/session with same view settings and background load that produced 40–50 FPS. If still slow, record actual browser, rendered resolution and whether the adaptive tier changes, then profile that workload instead of attributing a cause that has not been reproduced.
