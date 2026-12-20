# Almaty Rush recovery

Accepted game baseline: `a7829811532984aa7580b5b26a1c949d786f4bb8`.
Target: `performance/almaty-v8`. Do not change `develop` or `main`.

## Durable inputs

Eight original generated PNGs are in [art/source/almaty-recovered](art/source/almaty-recovered/manifest.json).
The manifest records their source archive, dimensions and SHA-256. No images were
regenerated. The originals are outside the Vite public directory; ship optimized
derivatives only. The private visual reference is not part of this repository.

## Branch checklist

- [ ] `recovery/almaty-skyline`: two skyline layers, fixed world bearing and parallax.
- [ ] `recovery/almaty-architecture`: facade, pavement and building/sidewalk grounding.
- [ ] `recovery/almaty-vegetation`: foliage, planted scenery and efficient placement.
- [ ] `recovery/almaty-vfx`: haze, nitro and accelerator tiles tied to real game state.
- [ ] `recovery/almaty-lighting`: color, continuity, light bake and performance.
- [ ] `recovery/almaty-qa`: native pairs, exact replay, benchmark and full-lap footage.
- [ ] Integrate tested changes into `performance/almaty-v8` without touching accepted physics,
  multiplayer, vehicle geometry or the two repaired road boundaries.

After each meaningful stage, record the reachable remote SHA and test/artifact
links here (or in the branch-specific report). Never count a local-only commit,
concept image, synthetic speed or unmeasured device as a verified deliverable.
