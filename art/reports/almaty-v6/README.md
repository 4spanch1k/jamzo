# Almaty Rush V6 — integrated acceptance, 23 December 2026

**Production runtime:** [`0dbbc004`](https://github.com/4spanch1k/jamzo/commit/0dbbc004ce7d7e5b149923c6cb1d26415409ea8b) (tree `c38c8386cc8d2fe3794c3516d62bccce19b7f0ac`), from V5 `9d4c1fda`; all reports and capture tools added afterward are runtime-independent. Both protected branches were rechecked: main `b7fcac0c`, develop `8223ba57`. No deployment; other games, graphics/track and network authority retained. No new runtime dependencies or paid assets.

## Results

| Acceptance area | Verified outcome |
|---|---|
| Direct rear rebound, median normal relative speed | 18.82% → 2.34%; nitro 51.80% → 2.36% (same isolated scenarios) |
| Rear corner | Mirrored yaw sign, separate unassisted rear-quarter test reached 21.90° slip / 18.09° body yaw |
| Side rub | Real standard-grid commands, 207 touching ticks; 182 consecutive energetic scrape ticks (3.03 s), one onset, no repeat impact fragments |
| Control calibration | 255 gentle contacts, max 6.57 cm disturbance, no rail; strong released centre-lane contacts p95 5.57 → 2.49 m, remote rail hits 3/79 → 0/79 across V6 tuning (not a V5 comparison) |
| 1000 seeded energy cases | 983 geometric patches, 476 compressive hits, no positive kinetic-energy delta in fixed collision basis |
| Independent audit | 1280/1280 actual contacts across ten cases, zero positive relative energy gain >0.001%, post-correction SAT residual <1 mm in that population |
| Opponents | All 3 completed contested 3162 m; 24/20/19 paid nitro activations, 6/4/4 physical-order passes, no privileged controls or rubber-banding |
| Four-team room | Two browser E2E runs passed; real QR decoded; all four touch clients finished, 3162 m/points each, 103.333 s server elapsed; reconnect same ID and scores matched, all team boosts observed |
| Latency | 24/24 native inputs confirmed at +50/+100/+200 ms, medians 125.5/128.5/228 ms |
| Full package | Root `pnpm check` 251/251 tests / 59 files; typecheck + normal web/server builds; original 5 warnings/13 infos only |

The actual contact model is a planar 60 Hz arcade solver with equivalent 1340 kg chassis, fitted convex hulls, normal/tangent/angular impulses, and limited recovery; not a deformation simulator. Solver restitution 0.025 for new compressive impacts over 1.5 m/s, zero slow/persistent, independent of nitro. Two tuning iterations and stationary-overlap correction are documented. No evidence of spontaneous contact energy gain in tested fixtures, not a universal proof. Pushing another car that is already near the rail can still physically put it into the rail.

## Paired benchmark (same fixed replay and measured buffer)

| Resolution | V5 median trial FPS | V6 median trial FPS |
|---|---:|---:|
| 1280×720 | 1.18 | 1.18 |
| 1920×1080 | 0.69 | 0.65 |

SwiftShader software rendering on cloud only, three short trials per size/version, four measured frames after two warm-ups per trial; high variability. Same sampled 108 draw calls/92,892 triangles. CPU contact-only paired median offset bumper 7.41→10.20 µs; stress squeeze 72.39→109.39 µs (different synthetic benchmark); no hardware performance guarantee. No stable 60 FPS claim. MacBook and real physical phones still require owner acceptance. See independent [raw render pairs](qa/final/render-pairs.json) and [solver benchmark](contact-physics.md).

## Six actual GPT-6.2 Astra Ultra specialists

| Specialist | Verified branch tip | Evidence |
|---|---|---|
| Contact physics | [`9bb44e7`](https://github.com/4spanch1k/jamzo/commit/9bb44e721d6b74a51baaebe3bc073df5a2bdf29e) | [Physical impulses, calibration & sources](contact-physics.md) |
| Vehicle control | [`45ae938`](https://github.com/4spanch1k/jamzo/commit/45ae938279575c913bbde49c532ccc3987b501a3) | [666 matched recovery scenarios](control/README.md) |
| Opponents | [`01b6e5b`](https://github.com/4spanch1k/jamzo/commit/01b6e5ba33ff60e2ec15782d6807d8b269c0825f) | [Integrated game, live HUD, tests](opponents/integration/README.md) |
| Nitro & speed | [`f1e76f2`](https://github.com/4spanch1k/jamzo/commit/f1e76f27d0ac2840e968bebb0b31b35262210d3c) | [WebGL optics and paired stills](nitro/README.md), [real live sample](nitro/live/projector-live-sample.mp4) |
| Collision feedback | [`29e6e7f`](https://github.com/4spanch1k/jamzo/commit/29e6e7fd1c386856ec599c5849c32e651c6c45af) | [Audio, scrape, native venue, leaderboard](feedback/README.md) |
| Independent QA | [`3869b81`](https://github.com/4spanch1k/jamzo/commit/3869b813db7bf124f81cd627a509fea553924686) | [Final acceptance, room, network, render and media](qa/final/README.md) |

Root resolved shared audio/scene merges, coordinated contact/control interface, unified body inertia constants, verified remote branch heads and final tree equality, and packaged and smoke-tested the normal production release. The old wrapped-passing fixture was corrected to require actual paid nitro before a barrier rather than artificially faster player driving; test-only rationale is in the opponent report. Root used repository AGENTS.md, party-orchestrator and verification-before-completion; agents used the existing SAT.js and referenced Box2D, Planck, cannon-es, Three.js/Playwright, focused unit and WebAudio probes. No external engine dependency was introduced.

## Media and local use

Owner was sent the exact real browser wall-clock solo race (123.58 s including countdown/end, 257 samples; 3 complete laps), four ¼-speed diagnostic clips of actual Three.js rendering (rear before/after, rear corner before/after, side rub before/after, controlled skid), and the live nitro recording. [Media hashes](qa/final/media.json) distinguish paced render from wall-clock. The matched four-colour nitro screenshot is the controlled renderer, not a continuous real-time four-jet capture; four live authoritative turbo timers were verified separately. [Comparison still](nitro/comparison.jpg); [four actual solo HUD boosts](opponents/integration/four-boosts.jpg). Full broad platform E2E was not rerun; target Almaty network and solo E2E were rerun. No claim of all-platform certification.

Archive `JAMZO-Almaty-Rush-V6-0dbbc00.zip`, ZIP SHA-256 `5d8baee4e6ed11790f5d21b15e9ef66295a1e03fc7eb994eb92e5eb19796ca8a`, 7,987,433 bytes. Verified fresh extraction of 986 files, 82 runtime packages/153 dependency edges matched, `/health`, `/rush` and room creation/join through two independent Socket.IO connections on Node 24.24.0 Linux. The runtime is portable with Node 22+; only Node 24 was directly exercised on this V6 ZIP. Build matches published production code. Run `node apps/server/dist/index.js`; http://localhost:3001/rush. Opt-in live solo contact diagram `?physics=1`. LAN: open host via Mac LAN IP on same network, then scan QR. `pnpm benchmark:almaty` on checkout for actual hardware testing. No change to main/develop, no deploy.
