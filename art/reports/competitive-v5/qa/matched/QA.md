# Almaty Rush V5: independent QA

V4 b50043aa2fdedefe8dec65068d5b13caf2169385 vs V5 f0b36b244a99b253a62889c92126acb126de85a6. Production runtime; only a diagnostic harness was overlaid. pnpm check: 218 passing tests across 53 files, typecheck and both production builds. Existing lint output 5 warnings / 13 info.

## Cloud graphics results

Actual Chromium 158 / ANGLE Vulkan SwiftShader on AMD EPYC. One run per version and size: 4 warmups and 12 timed GPU-completed frames sampled across the first 1054 m. No adaptive scaling. Baseline V4 simulated recorded controls, and V5 uses an exported V4 race-state tape (identical race input positions). All cars reach identical end stations. NOTE: Submitted Float64 camera + root-transform checksum is 51d691cd on V4 and f2750892 on V5. Do not describe bit-wise transform equality. Measured final-frame unchanged background regions below verify framing, not every in-run float. Software FPS is not Mac FPS. One trial, substantial noise: no claim of an overall speedup.

|buffer|FPS V4 → V5|calls V4 → V5|triangles V4 → V5|p95 ms V4 → V5|CPU submit ms V4 → V5|software WebGL timer ms V4 → V5|
|---|---|---|---|---|---|---|
| 1280×720 | 0.496 → 0.657 | 123.5 → 123.5 | 94,423.0 → 108,539.0 | 4,027.5 → 3,413.4 | 15.0 → 9.0 | 947.4 → 880.2 |
| 1920×1080 | 0.274 → 0.358 | 123.5 → 123.5 | 94,423.0 → 108,539.0 | 9,228.1 → 5,517.7 | 24.1 → 19.4 | 2,524.6 → 1,692.1 |
| 2560×1440 | 0.353 → 0.291 | 123.5 → 123.5 | 94,423.0 → 108,539.0 | 5,725.3 → 6,955.4 | 13.0 → 9.7 | 1,692.6 → 2,873.6 |

Opened both real native renders: mountains, trees, road and city façades occupy matching positions. The two substantial flank façade ROIs per finish frame are scored in final-still-alignment.json. The V5 bodies, lit underglow and pit-wall HUD differ from V4 as intended.

## Driving / solver validation

1000/1000 seeded valid lane changes reached the requested target; zero opposite first steps. Separate four-car replay included 500 fast reversal pairs (1000 commands), every car finished its three laps in 98.830–103.170 simulated seconds without getting stuck. Second replay matched across 104 sampled states. Real stock-grid SDK game: two side hits at 1.000 s, boosted rear hits at 1.017 and 1.083 s; all four involved in 83 ms. Mapped time excludes authoritative 3s countdown; pre-green inputs rejected. Do not confuse simulated time with renderer throughput.

Per four-car contactStep CPU median in Node: separated 3.20 µs, two-car side 7.51 µs, nitro rear 8.19 µs, three-car pileup 41.07 µs. Nine × 1000 worlds/variant after warmup, not whole-frame CPU. Particle counts are active pool instances for that particular V4 frozen tape, not total scene geometry or peak possible in multiplayer. Texture count and JS heap are not physical VRAM.

## Reproduce on a real Mac

pnpm benchmark:almaty --all-on --through-lap --modes=720p,1080p,1440p --repeats=3 --frames=120 --warmup=24

Run both versions on the same GPU/power profile with installed Chrome and dependencies. No --software: headed runner rejects software fallback. To use this exact fixed V4 tape use --frames=12 --warmup=4 --pose-tape=art/reports/competitive-v5/qa/v4-16-poses.json. No hardware evidence or stable 60 FPS claim.
