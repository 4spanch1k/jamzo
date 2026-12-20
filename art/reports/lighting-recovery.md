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
