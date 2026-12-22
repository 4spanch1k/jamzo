# Almaty V5 · practical neon and shared contact FX

## Actual controls / matching captures
Unmodified local production `/rush`. Start → Space → straight into the first barricade. Cameras, UI, input tape and asset set agree across these two builds. Clock-stepped captures are for appearance, **not FPS**. The client used Google ANGLE/SwiftShader in Linux Chromium; this does not measure Mac GPU performance.

| Pose | b50043a prior graphics | 6cfd883 VFX-only treatment | Actual buffers |
|---|---|---|---|
| 9 m, 0.4 s, turbo on | [original](baseline-nitro.jpg) | [new](candidate-nitro.jpg) | both 960×540 |
| 56 m, 1.7 s, 1 barrier hit | [original](baseline-barricade.jpg) | [new](candidate-barricade.jpg) | both 796×448, presented at 960×540 |

- Intake: [baseline metadata](baseline.json), [candidate metadata](candidate.json). No console or page errors in either run. Node-build capture harness: `SOFTWARE=1 CHROMIUM=/path/to/chromium LABEL=candidate node apps/web/bench/almaty-neon-review.mjs`, with optional `DIST=/absolute/previous/apps/web/dist`.
- In the 9 m views the twin jet cores and car silhouette remain legible; the visible difference is the colour beneath the chassis and the purple light on asphalt directly beside each illuminated rail chevron. The old blue plumes already existed: these are not new car meshes or a global grade.
- The violet cube now pulses with bobbing/collection state and has a second-layer rim, a compact crossed glint and a textured ground ring. The cyan pad peak follows actual boosted crossings. Road paint, signage, city and mountain lighting are otherwise retained. Ground effects are local approximations, not ray-traced reflections.

## Runtime cost/authority
- All tyre smoke, exhaust motes, bonus sparks and two-body/rail effects share one bounded instanced sprite draw. At most six hot motes per car, .27 s lifetime; detach in world space. Separate pre-existing debris draw holds at most 24 fragments total. Both draws hide when empty. Shared atlas and material, no new decoded textures, no new render target or screen pass.
- Reuse the four car shadow meshes for underglow and rear jet spill. The material fades before touching the decal edges; preserves tyre contact. Rail illumination follows the actual 16 m sign sequence, edge zone only, in the existing road shader. Pickup/pad bloom approximations share the existing depth-tested practical mesh.
- Car/rail events come from authoritative lastContact, using absolute road distance, road lateral location and world-anchored normal. Pair IDs prevent drawing twice from opposing cars. Stale events expire at .46 s. Motion reduction suppresses trails, dust and debris; there is no camera shake in these modules.
- Targeted tests: 7 passed (exhaust colour/pool/lifetime, replay reset, real-gate/pickup inputs and reduced motion, world-space placement, per-pair dedup, and the 1-draw energy footprint). Lint (pre-existing warnings only), TypeScript and web production build succeeded. Real server/phone acceptance belongs to integrated system QA; no claim of hardware FPS here.

## Combined-server contact regression
[Room-event observation](room-contact.json) used production room logic, two independent driver IDs and one accepted green boost with real VFX instance meshes (headless; the atlas load alone is stubbed). Two distinct rear contacts at 26.10 m and 80.00 m, not duplicate callbacks; both drivers report the same ID per contact. Across the two windows, 18 active samples and 45 clean post-event samples. Maximum eight sprites and two debris pieces, not twice that for two recipients. Run in an integrated V5 checkout: `node --import tsx apps/web/bench/almaty-contact-effects.mts`.
