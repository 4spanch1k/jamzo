# Almaty Rush scene materials

- `dusk-glass.webp` is an original AI-generated, head-on curtain-wall facade: dusk reflections, mullions and lit shops. It is mapped to actual roadside mesh volumes, not composited over gameplay.
- `tree-0.webp`, `tree-1.webp`, `tree-2.webp` are three original AI-generated broadleaf cutouts on transparent backgrounds. World-space crossing planes are instanced around the course; their position, occlusion and parallax come from the real camera. They are a distant foliage LOD, not fully modelled branch geometry.
- `paint-reflection.webp` is a purpose-baked 256×128 equirectangular street-lighting probe. A warm low sun, cooler dome, facades and road produce moving reflections on the real 3D surfaces. It does not replace the display backdrop. Rebuild with `docs/art-pipeline/bake-almaty-paint-light.py`.
- The coupe and pavement retain their existing provenance (see the repository README and `road-LICENSE.txt`). Coupe wheel/trim LOD processing is reproducible using `docs/art-pipeline/decimate-almaty-coupe.py`.
- Boost-pad and mystery-crate faces are authored in the renderer, no new external requests or fonts are required.

- `evening-tarmac.webp` grades the original local Poly Haven asphalt albedo for the low evening light. Its 768px tile retains photographed pavement grain; `road-normal.webp` remains the corresponding normal map.

- `rear-fascia.webp` is an original lossless bake of `docs/art-pipeline/almaty-rear-fascia.svg`. Its light guides and plate follow one curved, opaque 32-triangle bumper insert per coupe. It replaces the two glowing planes, plate draw, and stock taillight strip; no post-processing or downloaded art.

The lighting pass uses [Three.js color-management conventions](https://threejs.org/manual/en/color-management.html) for the sRGB probe and [Filament's material guidance](https://google.github.io/filament/main/materials.html) to distinguish a coated car body from the glossy glass. The sky, ground and street bands span the actual reflection domain instead of stretching a forward-facing photo around a sphere. Glass uses just the standard specular lobe; only the colored paint needs a coat.

### Reflections on the cars

The host loads `paint-reflection.dds`, a prefiltered six-face cube derived from the street probe above. Each face contains GGX roughness levels at 64, 32, 16 and 8 pixels. This is uncompressed RGBA8 in a DDS container, not a GPU-specific compression format. It uses regular WebGL2 texture filtering; the level lookup still follows each car material's roughness. The sky image seen by players is unchanged.

After changing `paint-reflection.webp`, run `node docs/art-pipeline/bake-rush-probe.mjs` from an installed checkout (set `CHROMIUM` for a non-default Chromium executable), then commit the regenerated DDS. The bake uses the lockfile's [Three.js PMREM generator](https://threejs.org/docs/pages/PMREMGenerator.html) rather than a hand-tuned blur; each output level samples the matching fraction of its prefiltered mip range. Static matte infrastructure uses the existing hemisphere/directional lights with [Lambert diffuse](https://threejs.org/docs/pages/MeshLambertMaterial.html); the road normal map, glass and clear-coated cars keep their separate materials.

### Almaty opening district: pavement at dusk

The hero section is the continuous ribbon from −18 to 160.5 race metres (across the start grid). The rest keeps its previous material. Both remain actual road surfaces. The original CC0 [Asphalt Track, Poly Haven](https://polyhaven.com/a/asphalt_track) supplies the existing micro-normal and photographed aggregate; no new third-party assets were added.

- `hero-tarmac.webp`: sRGB aggregate, worn dash paint, repair seams and tire wear; linear roughness in alpha. The sun highlight follows the view using Three.js' standard GGX lighting, with a low-frequency sky term instead of sampling the car cubemap.
- `hero-tarmac-light.webp`: linear data, not artwork. Red stores a softened direct-sun visibility mask ray-cast offline against both rails, the actual lamp shafts and arms using the runtime Three.js spline. Green and blue store local warm and violet spill aligned with existing lamps and chevron panels. Blender traces the same sun vector against the 17 real district mesh instances, including the exterior atrium, arcade, terraces and elm branches. Leaf sprays use their 0.35 cutout, so invisible parts of the sheets do not cast rectangle shadows. No runtime shadow maps, extra point lights, bloom or new fullscreen pass. The lightmap uses existing UVs; opening and closing ribbons share the same track placement as the cars.
- Rebuild: install the locked JS workspace, then run `python docs/art-pipeline/bake-hero-road.py` (Node 24, Blender 4.3+, NumPy, SciPy, Pillow+WebP). When testing the road by itself, point `--city-root` at the matching city checkout; `--fixtures-only` deliberately omits its shadows. The mesh bake uses 245,760 sun samples. Fixed seed. Re-bake if the course, key-light vector, city placements or roadside fixtures move.

### Almaty GT coachwork

The original [Sports Coupe by WillItBlender](https://willitblender.dev/assets/fdfb85f7-0b50-43f7-a1a4-4e38ffccedce) is CC0. The fastback roof with continuous pillars, smoked glazing, bucket-seat crowns, interior tub, rolled exhaust outlets, diffuser vanes and front LED/light channels are authored for this game. No new third-party material or texture. To reproduce the edited asset using Blender 4.3:

```sh
git show 291658f:apps/web/public/rush-art/coupe.glb > /tmp/jamzo-base-coupe.glb
blender -b -t 1 -P docs/art-pipeline/style-almaty-coupe.py -- /tmp/jamzo-base-coupe.glb apps/web/public/rush-art/coupe.glb
```

Runtime groups the authored geometry by the existing materials so details need no per-component draw calls. Real seat geometry sits behind the one-sided alpha glazing; no transmission target. A narrow ground streak on each side boots and stops with the real turbo state in the same single-pass additive draw as the jets; it is simulated light spill, not a dynamic reflection.
