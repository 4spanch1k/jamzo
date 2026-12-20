# Almaty Rush: lighting, 20 December

## Lighting-only pass

At the opening grid, the lit asphalt and a fresh roof shadow used to have similar red/blue balance. The reference reads as warm direct light over cool fill, not a uniform sepia grade. Kept the ACES response, the existing reflection budget, tyre contact patches, static district shadow cache, emitted signage and the near-camera lamp guard. Lowered the ambient ground/sky fill, separated warm direct from cool indirect light and stabilized the sun at world vector (41,15,−55) on both sides of the lightmap seam. Previously the geometric key rose from 15 to 25 on the return without the baked shadows following it. No new light, map, render pass or global glow. The actual date/time of day does not change in a lap.

Blender now gathers light from actual textured showroom triangles, weighted by apparent area, angle above the receiving road and visibility through the static triangle BVH. Opaque walls and leaf cutouts occlude displays; thin glazing transmits. Replaces guessed rectangular storefront pools. A finite patch at its triangle centroid approximates an area source, not an offline path-tracer. Both the broad diffuse and rough view-dependent road highlights still use the existing square-root-encoded RGB irradiance atlas. Alpha remains direct-sun visibility. A zero contribution on the return is intentional: from those receivers none of the displays were visibly above the road.

**A/B evidence.** [Screens](cinematic-lighting/light-comparison.webp) · [per-view counters, frame fingerprints and clipping](cinematic-lighting/light.json). Before is public baseline `9b58b68`, after is `9656d07`. Twelve matched positions (the additional QA turn samples alter final camera damping, so the lap-line comparison is excluded), same race, camera, FOV, DPR, actual 1920×1080 buffer, draw calls and triangles. At the 8.05-m start the 20×20 px shade patch centered on (850,682) moved from RGB (72,71,85) to (59,62,87); lit road at (1180,975) stayed warm. The sky, snow, team colors and silhouettes remain readable. The near-white fraction (`r,g,b > 250`) on the lit car closeup fell from 1.228% to 1.143%. The underlying camera capture is a replay, not a speed measurement.

I1 off-line transport: 330,240 direct rays across both charts, 103,200 hemispherical bounce samples, 132 real display triangles. Native texture payload estimate 48,179,056 bytes before/after (not measured VRAM). Added compressed transfer: 7,960 bytes. No evidence for a hardware FPS change. `pnpm check`: 138 tests, typecheck and both production builds passed; existing lint and chunk-size diagnostics. No changes to game authority, controllers or other games.

## I2: bake the new district back into its roadway

The renderer did not cast the new layered crowns on the road. Export the actual Three.js near-LOD instances for authoring: 23 trunks/fork assemblies and 276 curved foliage lobes. The Blender BVH reads their actual production cutout and material threshold, including occlusion of the overhead sun, indirect sky and emissive retail displays. No crown or window source geometry is duplicated in the shipping build. Existing authoring routes still work without the optional grove module.

- [Intermediate matched opening](cinematic-lighting/caster-opening-intermediate.webp), left: new art with old charts; right: same exact art and view with charts rebaked. [Shadow region readings](cinematic-lighting/caster-readability.json). A shifted cool mass below the previously unshadowed trees improved contact but the umbrella of shade was quite uniform: changed-region median luma 76.84→54.88/255, lower decile 65.49→45.74. This is an intermediate test of the original 8-triangle lobes at 8.05 m, not an image of the final lower-LOD geometry.
- Final polish then traced the accepted lower-triangle grove and added a small green-gold **diffuse** return where an alpha-tested leaf is the first object blocking the sun. It did not increase direct/specular visibility. This changed RGB at 50,947 hero texels and 29,762 return texels vs the same final geometry without leaf scatter; alpha was bit-identical. It does not brighten shade from opaque buildings.
- Final inputs (Git blob ids): `hero-city.glb` `96c6a65acc0bcb199bda81cf975ecafed0d3d3d6`; `rush-hero-city.ts` `cc2fdc16fdba835debff0a770d6ce5ad97a1c0bf`; `rush-bend-grove.ts` `175529439d933ea76458b7493b4ebac9313fe91c`; `elm-canopy.webp` `1cd599b297507d6f393493346683ab648a12fd7d`; `elm-recovered.webp` `c64404b08bfc397cf111426edb67692a60221fc0`.
- 44 placed GLB models + full-detail supplemental grove; 39,624 triangles in offline BVH only. 148 geometric emissive patches, 1,954 lit receiving points in the coarse approach chart, none on the return. Mean direct occlusion 49.6% approach / 47.1% return. Sun visibility is not road brightness. Both 160-pixel opposite chart edges remain byte-identical across **all four channels**, both at 160.5 m and the wrap. No runtime shader, draw, triangle, or texture object added by this I2 rebake. Frame-time comparisons and final native visual acceptance belong to integrated QA. The single intermediate screenshot above is not that final check.

Reproduce from the integrated checkout (installed pnpm workspace, Blender, Pillow, NumPy and SciPy):

```sh
python docs/art-pipeline/bake-hero-road.py --output-dir /tmp/almaty-light-review
python docs/art-pipeline/bake-hero-road.py --return-leg --output-dir /tmp/almaty-light-review
```

Copy only the two `*-light.webp` files into the scene; leave the independently tuned pavement/roughness charts alone. The working tree can differ from the integrated art source by passing the same `--city-root /path/to/integrated` to both commands.
