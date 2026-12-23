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
