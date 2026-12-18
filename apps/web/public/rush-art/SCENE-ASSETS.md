# Almaty Rush scene materials

- `dusk-glass.webp` is an original AI-generated, head-on curtain-wall facade: dusk reflections, mullions and lit shops. It is mapped to actual roadside mesh volumes, not composited over gameplay.
- `tree-0.webp`, `tree-1.webp`, `tree-2.webp` are three original AI-generated broadleaf cutouts on transparent backgrounds. World-space crossing planes are instanced around the course; their position, occlusion and parallax come from the real camera. They are a distant foliage LOD, not fully modelled branch geometry.
- `paint-reflection.webp` is a purpose-baked 256×128 equirectangular street-lighting probe. A warm low sun, cooler dome, facades and road produce moving reflections on the real 3D surfaces. It does not replace the display backdrop. Rebuild with `docs/art-pipeline/bake-almaty-paint-light.py`.
- The coupe and pavement retain their existing provenance (see the repository README and `road-LICENSE.txt`). Coupe wheel/trim LOD processing is reproducible using `docs/art-pipeline/decimate-almaty-coupe.py`.
- Boost-pad and mystery-crate faces are authored in the renderer, no new external requests or fonts are required.

- `evening-tarmac.webp` grades the original local Poly Haven asphalt albedo for the low evening light. Its 768px tile retains photographed pavement grain; `road-normal.webp` remains the corresponding normal map.

- `rear-fascia.webp` is an original lossless bake of `docs/art-pipeline/almaty-rear-fascia.svg`. Its light guides and plate follow one curved, opaque 32-triangle bumper insert per coupe. It replaces the two glowing planes, plate draw, and stock taillight strip; no post-processing or downloaded art.

The lighting pass uses [Three.js color-management conventions](https://threejs.org/manual/en/color-management.html) for the sRGB probe and [Filament's material guidance](https://google.github.io/filament/main/materials.html) to distinguish a coated car body from the glossy glass. The sky, ground and street bands span the actual reflection domain instead of stretching a forward-facing photo around a sphere. Glass uses just the standard specular lobe; only the colored paint needs a coat.
