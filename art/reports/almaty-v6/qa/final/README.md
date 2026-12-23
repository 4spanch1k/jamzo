# Final independent acceptance: authoritative contacts

Runtime examined: local integration `ede463c7a18462628b018cec9e3021a7639f1e6c`, tree `b50b5ac9ed16f6c645deb199437fa32e4b736b6c`. Baseline: V5 `9d4c1fda93e56b5be5baa275ed9c25f8eb0e4c33`. Later report/test-only commits do not alter this replay.

| Case | V5 | V6 |
| --- | ---: | ---: |
| Centred rear contact: median outgoing/incoming relative velocity | 18.82% | 2.34% |
| Same contact, nitro active | 51.80% | 2.36% |
| Rear-left leading car yaw rate, median | see baseline JSON | +0.237 rad/s |
| Rear-right leading car yaw rate, median | see baseline JSON | −0.178 rad/s |
| Contact trials that really touched | 1280/1280 | 1280/1280 |
| Positive relative kinetic-energy gain >0.001% | 0/1280 | 0/1280 |
| End-of-correction SAT penetration in 1280 samples | <0.001 m | <0.001 m |

Test population: 128 seeded cases per shape (centre, two rear corners, side, cut-in, nitro, pile-up, wall, bend, lap seam), not 1280 repetitions of a single state. No energy claim is made for an engine, an ongoing driven race, or inputs outside that tested population. The two-body kit uses matched road metrics and a declared V5 mass/inertia normalization.

* Stock 2-team grid: 8 s after GO, blue and red each request the centre lane once. The actual contact patch stayed active with tangential slip over 0.42 m/s for **182 uninterrupted ticks (3.03 s)**, one onset ID. See `stock-rub.json`.
* Controlled near-contact clip: separate reproducible fixture, 128 consecutive scraping ticks (2.13 s), same onset ID, 1.33 m/s mean slip over 189 qualifying ticks. No per-frame repositioning or repeated steer inputs.
* Additional acceptance: identically scheduled inputs produce identical full race state at 15/30/60/144 synthetic display Hz. The rear-corner catch, subsequent legal steering, rail scrape, four independently triggered boosts and lap seam clearance pass. These are determinism/physics checks, not claims for network or display FPS.
* `opponents.json` is an instrumented full three-lap race simulation with aggressive/balanced/defensive opponents. Live browser and network tests are separately reported; these JSON traces alone do not certify clients.

## Production gameplay and evidence

Published equivalent runtime: `0dbbc004ce7d7e5b149923c6cb1d26415409ea8b`. Production server and production web dist served the room clients and the solo run. The diagnostic contact capture uses the actual Three.js game and `tickFleet`, in a separate deterministic capture entry, not the playing-performance test.

* Normal solo game: stock opponents, thirteen genuine keyboard presses, three laps / 3,162 m, 103.696 s from running to finish. The silent 480×270 video spans 123.580 s including countdown and end screen. Its 257 original Chromium samples (256 unique) were muxed at actual compositor timestamps (max absolute PTS discrepancy 0.50 ms). Adaptive drawing buffer ranged from 480×270 to 321×180 in this recording. In the static end period no compositor callbacks arrived for 15.22 s; one last real podium screenshot was captured. No interpolated frames, simulation clock edits or movie speedup. This file does not establish display FPS.
* Three separate native-rendered matched comparisons, V5 left/V6 right, with identical simulation ticks and camera: straight rear, rear quarter, sustained side scrape. These are deliberately quarter-speed diagnostic replays. Different tape: in the nitro rear-quarter skid example the struck red vehicle reaches 21.90° slip and 18.09° chassis yaw, without an obstacle intervention or canned spin. No physical vehicle claims are implied.
* Performance: same fixed tape (`c78aec3d`), actual locked back buffers, warmup and renderer. Three small software-rendered trials per version and size. 720p median trial mean frame: 849.90→849.83 ms, 1.18→1.18 FPS; 1080p: 1442.20→1543.95 ms, 0.69→0.65 FPS. Median trial p95: 1758.59→1523.23 ms (720p), 2730.41→2861.55 ms (1080p). 108 actual draw calls, 92,892 submitted triangles at the measured poses before and after. Four samples per trial with two warmups, wide variance: no reliable improvement/regression or hardware-FPS conclusion. `render-pairs.json` includes CPU/GPU query values, p50/p95/p99, max and samples.
* Native mobile-controller packet timing: 24/24 commands confirmed through a latency-injected loopback proxy (8 per condition). Added latency +50/+100/+200 ms: end-to-end median 125.5/128.5/228 ms, maxima 153/168/412 ms (`latency.json`). Four independent touch browser contexts, not four physical devices. No Mac GPU was attached or measured.

The file hashes below are for the exact videos/images delivered to the owner; re-encoding produces different binaries. The four screenshot-based comparison files are for the contact mechanics; the independent full-race recording is the only normal wall-clock race listed here.

QR-room replay: two complete tests passed. In the archived second run all four teams finished 3×1,054 m in the same round, 103.333 s server clock: blue/red/yellow/green scored 3,162 points apiece (the score is distance, not finish time). All scores were compared against the server in the four independently connected touch clients; green reconnected with the original player ID, every team's nitro was observed, 1,061 native authoritative packets reached the observed controller, and the four displayed venue-map markers matched the authoritative anchors to within 1.78 SVG px. See `qr-room.json`.

See `media.json` for SHA-256 and byte sizes of the delivered videos/still. For hardware assessment use the project's headed benchmark on the real MacBook.
