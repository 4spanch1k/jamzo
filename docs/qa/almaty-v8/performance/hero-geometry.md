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

## Shipped-site culling and window LOD candidate

The candidate retains one instanced draw per original GLB primitive. Its small opaque instance groups keep the original site matrices and world-space bounding boxes. The camera frustum now filters **individual sites**; only a changed mask uploads matrices. Transparent panes keep the original order. An actual cached shadow-map refresh restores every site, in the original order, and the full caster geometry before Three renders the depth map.

Two closed-box window primitives (BronzeTerraces and BalconyHouse) have view-dependent index ranges. Near the camera they retain all geometry. At medium distance only the caps buried inside the structural wall are omitted. At far distance the original exterior faces retain their authored depth, material, UVs and colors. The other faces can disappear only when the projected upper bound on their thickness, across **all visible instances sharing that batch**, drops below 0.7 framebuffer pixels (return at 0.9 px). Measurements use the near side of the transformed bounding spheres, actual canvas height, current FOV and aspect; no new draw or blend pass. All GLB window primitives were checked to have distinct BufferGeometry identities.

**Reproduce the CPU submission study:** `pnpm exec vitest run apps/web/src/rush-city-lod.test.ts --reporter=verbose --disableConsoleIntercept`. The test loads the actual shipped GLB and instancing code, drives the stock deterministic replay and chase camera, and counts the 120 measured poses after 12 warmup poses (1920×1080). This excludes the road, vehicles, other city meshes and shadow passes. Counts are main-view submissions, **not** measured GPU time or FPS.

| Hero-city GLB across 120 camera poses | Previous | Candidate |
| --- | ---: | ---: |
| Submitted material batches | 1,809 | 1,622 |
| Submitted triangles | 3,121,956 | 1,526,394 |

At least one window batch used a reduced range on 111 of the 120 poses. Additional tests cover objects crossing the frustum edge, unchanged visibility masks, subpixel LOD thresholds and complete restoration before a shadow-camera update. See the integrated A/B benchmark for timings and visual evidence rather than inferring frame-time savings from this table.
