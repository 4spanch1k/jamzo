# V7 – opponent driving

The three solo opponents press the same steering and paid-boost buttons as the player. No new physics, engine power, nitro source, immunity, forced error or catch-up code. QR rooms continue to use their human team controllers; this does not insert bots into rooms.

### What the driver knows

Each periodic observation covers 30–52 m ahead, depending on speed, and 24 m behind in the mirrors. The refill decision uses the same visibility limit. Cars in front can hide a barrier not previously seen; a briefly occluded barrier already sighted is remembered by its authored station. The opponent projects neighbors' physical lateral speed over 0.28 s without reading their chosen lane or unissued inputs. A decision reaches the controls after approximately 127–263 ms depending on profile and seeded jitter. A glance can be missed, more often while mid-change. Traffic, risk margins, and finite boost reserves matter, so a blocked escape or an unseen obstacle can naturally produce an impact. The profiles are competitive styles, not three engine power levels.

### Fixed-step evidence

Run `node --import tsx scripts/gameplay/probe-v7-opponents.ts 32` with installed dependencies. Seeds 0–31 vary only AI timing. Blue gets the same deterministic steering/boost policy in each three-lap heat. Distances and actions come from `startRace()/tick()`, not a separate simulation. The solo run ends when blue finishes; a bot behind then is **not** a stuck car. A crossed gate station is one obstacle encounter opportunity irrespective of lane, not 36 guaranteed collisions per race.

| Build | Hits (red/yellow/green) | Paid boosts | Blue passes during rival's 1.8 s recovery |
| --- | --- | --- | --- |
| V6 `1b1f2ac` | 14/55/53 | 713/585/568 | 6/27/38 |
| V7 AI, V6 center-point gate physics | 60/117/157 | 777/668/580 | 27/16/34 |
| V7 AI + V7 swept-gate physics (fair stage `7780cf8` local tree) | 67/138/186 | 783/651/589 | 27/25/37 |

Each row: 32 races, 1,152 crossed gate stations per bot profile. A pass during recovery is an observation, not proof the hit was the only cause; some passes also used a boost. These are fixed-step play measurements, not FPS, human difficulty trials, or claims about every future opponent seed.

**Default-seed example with swept gates:** Yellow enters barrier #2 at 143 m at 43.00 m/s; exits at 27.95. Blue was 0.294 m behind, coasts at 30 m/s and passes 17 ticks later, with no contact or active player boost during this interval. Hit tick 221, pass tick 238. From green: boost at tick 25, left 32, right 103, boost 137, left 168. There is a separate controlled test that replays the same two cars/velocities/inputs with only the barrier moved to a vacant lane: the unboosted human passes after the 30→19.5 m/s impact but **not** in the clear-lane control.

**Checks:** 10 opponent tests (including moving/occluded fractional station, timing, hidden commands, out-of-range refill, physical equivalence, controlled pass), full repository suite and both production builds. Real solo Chromium/WebGL smoke at 600×338, actual keyboard input, four cars, 106 m, red/yellow/green positional updates, yellow/green active nitro, player 2/3 charges, zero uncaught page errors. The browser smoke used the isolated bot branch, not the final integrated mixer/build.

The controller remains lane-based and approximates sight as a road-relative corridor. It models traffic occlusion of barriers, not building occlusion or sensor raycasting around every bend. The remaining ease/difficulty should be judged by human players on the final build; do not infer a target crash percentage from these generated heats.
