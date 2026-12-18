# Almaty Rush scene materials

- `dusk-glass.webp` is an original AI-generated, head-on curtain-wall facade: dusk reflections, mullions and lit shops. It is mapped to actual roadside mesh volumes, not composited over gameplay.
- `tree-0.webp`, `tree-1.webp`, `tree-2.webp` are three original AI-generated broadleaf cutouts on transparent backgrounds. World-space crossing planes are instanced around the course; their position, occlusion and parallax come from the real camera. They are a distant foliage LOD, not fully modelled branch geometry.
- `paint-reflection.webp` is a reduced copy of the project's existing `almaty-dusk.webp` for lighting the moving car materials. The display backdrop keeps its full original resolution.
- The coupe and pavement retain their existing provenance (see the repository README and `road-LICENSE.txt`). Coupe wheel/trim LOD processing is reproducible using `docs/art-pipeline/decimate-almaty-coupe.py`.
- Boost-pad and mystery-crate faces are authored in the renderer, no new external requests or fonts are required.

- `evening-tarmac.webp` grades the original local Poly Haven asphalt albedo for the low evening light. Its 768px tile retains photographed pavement grain; `road-normal.webp` remains the corresponding normal map.
