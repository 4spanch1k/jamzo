# Cinematic street planting

Branch baseline: 9b58b6883d159363a012695b4e3ce337fb38d8cf. No track, server, phone, scoring or car changes. Only the walkers receive the camera rather than its position for frustum rejection.

* 12 original elms retain the GLB's trunks, tapering forks and root wells. The larger leaf masses sit on the original branch crotches. Eleven more independently shaped trees stand on the foundation grade at world y=-12.075 in the historically bare closing bend. Local light/shade is baked per world-space lobe; this does not allocate live shadow maps.
* scripts/art/cinematic-elm.py uses the archived ImageGen elm-bough.png (SHA256 f446469e98b76f129e931a4b9171e59c29f3322eaa6671581f18db00b55f3ca9). Thirty-six photographic branch cuttings are rotated, layered and coloured into one detailed 512² RGBA crown lobe. No regeneration and no new external assets. Production tile: elm-canopy.webp, 108254 bytes. Mips and straight-alpha colour extension protect the silhouette.
* One opaque tapered stem batch and one alpha-tested curved-leaf batch serve the grove. The eight main world-locked lobes survive all LODs; four interior branches are submitted only near the camera with 42/48 m hysteresis. Frustum bounds per tree; no per-frame matrix upload if the visible/detail sets are unchanged. The rest of the photographed foliage and its 90 shrubs is preserved.
* A blue-green Alatau-motif cloth is sewn into four existing promenade terraces, represented at both near/far LOD with no extra draw calls. Its pole, fabric creases, warm mountain stripe and breeze are original geometry. Existing CC0 animated walkers retain their real meshes and routes; the gait and distance travel together with individual changes of pace and a subtle lean at the ends of the route. Their bodies are now culled before morph writes when outside the camera.
* Tests sample all sides of the entire closed circuit and check clearance of the new crown widths, planting height, gait continuity and the production asset budget. GPU frame timing, hardware 60 FPS and integrated screenshots require independent QA.

## First visual review and correction

The first native gameplay captures at the grid and 214.25 m confirmed useful silhouettes, but the foliage was too uniformly yellow-green and showed thin fins from grazing views. The second pass varied limb angles, darkened leeward masses and cooled the deep shade, added angle-sensitive cutouts, halved triangles per lobe from eight to four, and simplified small branch sides. Tiny sage and yarrow accents are restricted to the near planter LOD. The 1080p grid changes from 87,862 triangles in the first pass to 86,774, same 116 draw calls (baseline 85,166 / 114). Geometry counts describe a frozen pose, not GPU timing.

### Evidence and scope

[Final vs baseline: grid](01-grid-pair.webp) · [First pass vs baseline: 7.55 s](15-bend-7.55s-pair.webp) · [First pass vs baseline: 7.99 s](16-bend-7.99s-pair.webp). Baseline is always on the left. Both gameplay stills in each pair were rendered at true 1920×1080; only the side-by-side previews are resized. The original PNG SHA-256 digests and frozen submission counts are in [matched-frames.json](matched-frames.json).

All 140 repository tests passed with the final code; lint/typecheck and both production builds completed. In the isolated second pass, three native frames were captured, including the grid and retail straight. The subsequent browser screenshot failed under concurrent software rendering. No second-pass bend image is mislabelled as complete. [Baseline](https://github.com/4spanch1k/jamzo/commit/9b58b6883d159363a012695b4e3ce337fb38d8cf) → [foliage integration](https://github.com/4spanch1k/jamzo/commit/4e958a8261bead35a4958c9244777484312d9658) → [visual correction](https://github.com/4spanch1k/jamzo/commit/1bbc25b2779030ad58440a81a579864b6638b461).

Remaining: the nearest individual leaf clusters can still reveal their low-cost folded geometry at a grazing camera angle. The planting is not proof of photographic parity or target hardware FPS. The final complete lap and hardware-independent frame timings belong to integrated QA rather than the individual art branch.
