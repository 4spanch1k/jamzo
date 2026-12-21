# Almaty Rush — independent gameplay v2 acceptance

Baseline: [8c24e5b / 240 m](https://github.com/4spanch1k/jamzo/commit/8c24e5b7dc8e3da620fb8e59398d63f92c787b39). Candidate: [93f09de / 1054 m](https://github.com/4spanch1k/jamzo/commit/93f09de6f5a0f72aadf15cd13edad0122f79181a); local hash 683468b has the same tree `ae8051e640961da796083c61b27d319f6730d270`. Only these published source trees matter; downstream QA/packaging commits do not change the gameplay.

## Steering, impact and the end of the race

| Controlled exercise | Baseline | Fixed on the original 240 m | 1054 m circuit |
|---|---|---|---|
| Alternating physical lanes, 100 requests separated by 36 simulation ticks | 33 completed; eliminated on third hit before finishing the experiment | Short course finishes before 100 | 100/100, 0 opposite first-tick deltas, 0 missed signs |
| Ordinary 30 m/s impact | 30 on impact tick, then falls to 13 | 19.5 on hit; cruise within 0.25 m/s in 1.77 s | 19.5 on hit; no stop/repeated impact |
| 43 m/s nitro impact | 43 on hit, then falls to 13 | 27.95 on hit; cruise recovered in 1.58 s | 27.95 on hit; no stop/repeated impact |
| Low approach speed (16 before integration) | 16.417 on hit, later 13 | 10.671 on hit (35% of pre-impact 16.417 lost) | Cruise recovered in 1.78 s |
| Unsteered, authoritative, no intervention | wrecked at 292.475 m, 10.9 s | 720 m/3 laps, 25.279 s | 3162 m, all 3 laps in 103.671 s, 12 distinct hits |

[Baseline physics](baseline-short.json), [short fixed gate](short-fixed-physics.json), [expanded circuit](long-physics.json). Deterministic physics runs simulate 60 ticks/second: they are not measurements of browser FPS. The 100-change test uses actual simulation logic, not 100 separate browser/page reloads.

## Online play and minimap

Production client/server, unmodified server clock. A projector generated a real QR image; all four independent 390×844 touch-browser contexts joined via its decoded URL and activated nitro. Green's real browser tab was closed. An official room broadcast confirmed that identity disconnected. Reopening preserved the same identity and team. All four active cars finished the three long laps; server-produced distance scores matched every phone. Four cars on the venue map, no “own” marker on the venue, correct unique own marker on each controller. Four track-space names projected over the 3D world. All four minimap anchors were within five SVG coordinate units of one common authoritative snapshot when independently projected along the displayed centreline. No page errors or WebGL fallback observed. This is not a test on four physical phones. The unchanged test passed twice in succession. The [second independent run](live-room.json) received 1012 authoritative snapshots; the race ended at 103.683 s. At race time 14.233 s, maximum map-anchor error for the four cars was 1.798 SVG units. All four earned 3162 m; race placing is ordered by finish time separately.

Actual controller WebSocket steering-packet outbound → first matching authoritative lane snapshot inbound. Symmetric TCP shaper applied only to that mobile client; eight physical browser taps per setting, no synthetic Internet or render-time claims.

| Added RTT | Baseline median | Fixed 240 m median | Final 1054 m median (max) |
|---|---:|---:|---:|
| 50 ms | 213 ms | 112.5 ms | 95.5 ms (161) |
| 100 ms | 301 ms | 162.5 ms | 160 ms (243) |
| 200 ms | 348.5 ms | 285.5 ms | 241.5 ms (321) |

[Before](baseline-network.json) · [fixed short course](short-fixed-network.json) · [final](final-network.json). True touch input rather than OS-level physical phone/radio latency.

## Graphics cost: software renderer, not Mac GPU

Fixed **1280×720 drawing buffer**, Chromium 158.0.8127.0 ANGLE Vulkan SwiftShader; all effects enabled. Each of three opening trials has six warmup and 12 measured presentations. The replay tape is identical: ticks 30–270, endpoint 136.303 m. The geometry is intentionally different, so this is not an identical view; shared-cloud CPU load also varied. A timing improvement cannot be attributed to the changes from these data.

| Source | FPS (three trials) | p95 frame times, ms | Median draws | Median triangles |
|---|---|---|---:|---:|
| 240 m baseline | 0.415 / 0.213 / 0.289 | 4701 / 8454 / 5884 | 109.5 | 76,518 |
| 1054 m candidate | 0.411 / 0.610 / 0.398 | 4834 / 2550 / 5022 | 151.5 | 121,320 |

[Raw opening baseline](baseline-benchmark.json) · [candidate](final-benchmark.json) · [full course](full-circuit-benchmark.json). A separate 16-presentation **distance-sampled** benchmark actually reached 1054.291 m (0.597 FPS, mean 1675 ms, p95 2756 ms, median 125 draws and 98,715 triangles). The longer city's opening view costs 42 more draw calls and 44,802 more triangles. No reliable MacBook Air performance or 60 FPS claim. To retest on hardware: `pnpm benchmark:almaty --all-on --through-lap` with accelerated Chrome. Direct GPU timer fields refer to the reported renderer, not a physical GPU in cloud.

## Real-time media

The [live capture manifest](live-lap.json) records an uninterrupted actual elapsed-time segment, native 480×270 WebGL buffer, **40 genuinely distinct frames**, 0 to 1066.139 m in 35.368 seconds, largest 3.117-second gap. The QA build reads back actual completed WebGL submissions on the same game simulation and input handlers; the raw 3D layer does not include DOM HUD/audio. ffmpeg's final-frame hold yields 41 encoded samples. No replay clock, interpolation, or time compression. This is visibly low-frame-rate footage, **not a hardware performance result**. The separate impact clip covers ~794 m (strong active impulse) and the turning clip contains right at 522 m, nitro at 572 m, left at 598 m, extracted from the same temporal stream.

Hardware smoothness, physical iPhone/Android gesture latency and camera behavior on an accelerated Mac remain unverified.
