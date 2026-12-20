# Sunset and practical light recovery

Base: `25ed08a5`. Station is distance along the actual Almaty circuit in metres, including the early (-18 m) part of the hero atlas.

- Hero district only: slightly more golden directional sunlight, cooler hemisphere/reflected shade and less pink distance fog. The low sun keeps the exact baked direction. Outside the district the previous sky and sun remain unchanged; interpolation still uses the original two aprons. ACES, exposure, reflection tiers and the static PCF policy are untouched.
- New rasterized indirect light occupies the **existing** road irradiance texture. The coloured pools touch the road shoulders beside the three actual Arbat/Arqa storefronts, with the left/right sign and building scale taken from the scene placement table; the small violet near field follows the actual sign stations. These are art-directed approximations of area emitters, not dynamic raytraced lights. No extra road pass, uniform, sampler or render target.
- The broad orange box under a lamp arm is replaced by a two-bank luminaire on a tapered octagonal aluminium head. Street illumination and the cars' existing two nearest fixture highlights use the same positions. One instance batch is added for the housings; no point lights, fullscreen bloom or additional shadow pass.

## Checked for this branch, not a hardware benchmark

- Rebuilt the hero irradiance with Blender 4.3.2 against the 24 baseline placements / 26,252 castable triangles. 245,760 direct samples plus 76,800 diffuse rays; mean direct occlusion 0.329.
- Decoded the old and new lossless RGBA lightmaps. **Zero** changed alpha (direct-sun visibility) texels out of 245,760; 55,446 RGB texels changed. Both boundary rows still match the wrap and return lightmap byte-for-byte, and surface, roughness and normal textures are unchanged. Encoded lightmap grew from 79,814 to 82,656 bytes (+2,842); dimensions, texture count and GPU texture footprint unchanged.
- `pnpm check`: typecheck and both production builds passed, 127/127 tests. Existing Biome diagnostics unchanged. No gameplay or networking changes.
- For a structural/foliage update: rebake against the integrated files with `python docs/art-pipeline/bake-hero-road.py`, then `python docs/art-pipeline/bake-hero-road.py --return-leg`; compare decoded wrap/return texels again. Do not change runtime shadow caching to compensate for a stale bake.

## Native image review

Iteration 1 exposed the dark stamped cap but nearly hid the two light sources at shallow angles. The final lenses show a small band of the diffuser beneath the lip instead of showing a featureless bright box. Removing one roof ring reduced the submitted geometry. The comparison captures use the **same real game state and lens** (time, coordinates, turbo, FOV, CSS, drawing buffer and DPR verified). The frozen Chromium/SwiftShader replay is not a measure of MacBook performance.

| Native 1920×1080 view | Before | After |
|---|---|---|
| Opening, 8.050 m | [Image](lighting-recovery/01-grid-before.webp) | [Image](lighting-recovery/01-grid-after.webp) |
| Arqa, fixed inspection lens | [Image](lighting-recovery/12-architecture-before.webp) | [Image](lighting-recovery/12-architecture-after.webp) |

[Raw draw counters, original screenshot fingerprints, and all four sampled poses](lighting-recovery/native-comparison.json). In the four inspected poses, +1 call and +1,824 submitted triangles; no additional texture. Scene texture estimate remained 22,964,252 bytes (not actual VRAM). City density, sidewalks, leaf quality, skyline and vehicle VFX in these isolated lighting comparisons are deliberately still the previous assets. Team/vehicle readability was preserved. This lighting pass alone is not a photorealism or 60 FPS claim.

## Tone-map holdout and repeatable re-baking

Kept **ACES** after an actual [fixed-camera ACES (left) / AgX (right) holdout](lighting-recovery/aces-agx.webp). Only the native browser test build substituted the Three.js tone mapper. Both 1920×1080 renders were at 8.050 m, exposure 1.1, identical FOV and visible teams; both used 108 calls/80,830 triangles. The version with AgX lifts dark vehicle trim and makes the four teams less distinct. At identical coloured pixels, median channel span (max−min, 8-bit) fell from 78 to 69 on blue, 70 to 65 on red, and 79 to 74 on gold. Sample each paint using the ACES mask in rectangles blue (860,761)–(1063,913), red (662,630)–(800,701), gold (1120,633)–(1271,704). Blue/red require the target channel >28 above both others; gold requires R−B>45, G−B>24 and R>G. This is a colour-separation decision, not a renderer speed claim.

To check a new architecture/elm revision without replacing the accepted road atlas, run both commands against that **same** checkout and staging directory (Pillow, NumPy, SciPy, Blender, installed pnpm workspace):

```sh
python docs/art-pipeline/bake-hero-road.py --city-root /path/to/integrated --output-dir /tmp/rush-light-review
python docs/art-pipeline/bake-hero-road.py --city-root /path/to/integrated --output-dir /tmp/rush-light-review --return-leg
```

The baker reads the actual cutout selected in the scene instead of assuming a filename. The return chart stitches to the newly staged hero map, not a stale copy in production.

For the original district, rebuilding both into an empty staging directory produced all four existing shipping WebPs byte-for-byte, including the two untouched surface atlases.
