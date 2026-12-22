# Fit the common chassis to the four real models

The 2.25 × 4.5 m box had material in the empty space in front of the wings. During an angled squeeze the four cars hit invisible shoulders. Replaced the box with one equal-mass, team-independent 12-vertex outline and use the support of that same polygon for both track rails. No graphics, network messages, controller rules, impulse formula, or track geometry changed.

**Fit.** Sampled the production near-LOD meshes of GT, red, yellow and green through `coupeBatches`. Reflected their horizontal outlines to make a shared left/right-symmetric envelope. Intersected supporting lines at 0°, 43°, 70°, 90°, 110°, 145°, 180° from forward; rounded outward to millimetres. All the sampled rest footprints are enclosed (minimum clearance per variant: 0.7, 2.4, 1.5, 1.1 mm). The bumpers are not front/rear symmetric. The common wheel centres are ±0.805 m across, 1.400 m forward/1.442 m rear, with 0.311 m radius, and are *not* used as body width.

**Game distances measured, not box overlap.** Identical stock server inputs, each variant sampled on its actual first impact, projected through the render spline and root yaw. Those are minimum horizontal convex-envelope distances, not distances between screen pixels. The measure excludes shader wheel-steering and suspension deformation and may bridge concave parts. Positive means clear; negative means penetrating.

| First contact at stock inputs | Box | Fitted |
|---|---:|---:|
| Single side, blue/red | 0.629 m | 0.080 m |
| Pack side, blue/red | 0.661 m | 0.083 m |
| Pack side, yellow/green | 0.670 m | 0.150 m |
| Single nitro rear, blue/yellow | −0.014 m | 0.055 m |
| Pack nitro rear, blue/yellow | −0.019 m | 0.076 m |
| Pack nitro rear, red/green | 0.104 m | 0.151 m |

Under identical pack controls (green/yellow boost at +100 ms, four teams steer inward at +600 ms), 4 distinct physical pair IDs were published at 1.017–1.033 s. The older box produced them at 1.000–1.083 s. The largest first-contact gap in this sample is still 15.1 cm. A common fair hull cannot coincide point-for-point with four different body styles.

**Correctness.** The real authority completed 1,000/1,000 settled lane changes (zero reversed initial displacements) plus two bit-for-bit identical 1,000-command four-driver replays; all cars completed 3,162 m, 99.181–103.183 s. Seam, nitro, rotated bumper, side, rail, pile-up, three-lap and room tests passed; `pnpm check`: 219/219 in 53 files, typecheck and both production builds passed (existing lint warnings). In the scripted solo traffic test a side hit at 2.200 s leaves −0.827 m/s of measured external slide toward the barrier when crossed at 2.867 s. The grip timer ends earlier, at 2.633 s. The new test forks the state *before* the side hit, removes rivals, and verifies that the same button presses clear this gate; the 0.005-m penetration bound was not loosened.

**Across the circuit.** In a separate seeded probe, four model pairs each approach under nitro at 0, 142, 270, 377, 480, 562, 638, 934 and 1,053 m. All 36 rear impacts resolve; signed near-LOD clearance is +0.048 to +0.155 m, including both sides of the lap seam. These are independent fixed-tick sector fixtures, not a second network capture.

**Cost.** On this shared Node 24 CPU, nine × 1,000 four-car worlds per fixture after two warmup batches: separated 1.34 → 1.85 µs/step, side 5.37 → 8.73, nitro rear 4.97 → 18.68, three-car pile 23.04 → 67.75. More axes cost CPU, especially under sustained compression. These are isolated server steps, not frame intervals or Mac GPU FPS.

From the repo root after frozen dependency installation:

```sh
node --import tsx apps/web/evidence/v5-hull-fit.mts
node --import tsx apps/web/evidence/v5-stock-contact.mts
node --import tsx apps/web/evidence/v5-driving-acceptance.mts
node --import tsx apps/web/evidence/v5-contact-cost.mts
pnpm check
```

[Machine-readable before/after, CPU and control evidence](./results.json). To reproduce baseline clearance, copy only the read-only `v5-hull-fit.mts` into an isolated checkout of `f0b36b2` and run it there. On the baseline the same commands result in different event IDs because the box contacts earlier.
