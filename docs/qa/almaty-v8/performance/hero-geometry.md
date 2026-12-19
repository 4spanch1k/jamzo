# Hero district: geometry isolation and culling

Candidate: `384702e8`. The toggles affect only the benchmark build. Each variant gets the same race, number of cars, track and camera.

- **Buildings off** removes the five authored building models (retail blocks, offices and apartments), plus the separately batched procedural facades, balconies, plinths and roofs. The painted mountain/city panorama, promenade, lamps, signs and road remain.
- **Vegetation off** removes both the trunks and leaf sprays of the GLB elms, the three batches of background cutouts, and the foliage in both promenade LODs. The planters, sidewalk, spectators and benches remain in place.
- **Vehicle details off** retains the same painted body, cabin glass, four tires and rim barrels, car pose, team colors, suspension, contact patch and nitro. Fine wheel hardware, cockpit fittings, fascia/optics and exterior trim are not submitted. This is an ablation, not a proposed shipping vehicle. Disabling glass independently removes the retained glazing.

## Independent culling experiment, no GPU required

Run from the repository root: `node --import tsx apps/web/bench/almaty-geometry-study.mts`. The script loads the actual GLB, composes the shipped site matrices and advances the stock single-player simulation at 60 ticks/s. It tracks the production camera, sampling every six ticks from 0 to 160 m (61 poses, 16:9). The GLB contains 28,128 instanced triangles before frustum rejection. The results below are computed **primary-view submissions for the hero-city GLB only** using Three's InstancedMesh bounds and frustum; not full-frame GPU counters, shadow-pass cost, an occlusion test or timings.

| Grouping | Total batches | Mean submitted batches | Mean submitted triangles |
|---|---:|---:|---:|
| Current: by primitive and model | 18 | 14.69 | 25,344 |
| Whole city in 96 m sectors | 29 | 16.62 | 18,861 |
| Whole city in 48 m sectors | 35 | 17.16 | 14,496 |
| Whole city in 24 m sectors | 43 | 19.92 | 13,160 |
| Whole city in 1 m sectors | 57 | 23.49 | 11,837 |
| Only opaque ArbatArcade + BronzeTerraces, 48 m sectors | 24 | 13.69 | 19,884 |

Blanket 24 m partitioning reduces submitted triangles but increases mean batch submissions by 36%. Targeting two clusters instead reduces **both** mean counts on this segment (−1.00 batch, −5,460 triangles); transparent shopfront order remains intact. Counterfactual only: no shipping culling or distance cutoffs changed. Shadow coverage, the return leg, additional batches/resources and CPU culling could offset gains. Test the targeted alternative on the full deterministic playback, with image differences and hardware frame timings, before accepting.
