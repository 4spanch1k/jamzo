# Reflection tiers on the Almaty district

This change doesn't simplify a car, replace a facade with a billboard, or change scene.environment. What costs a cube lookup in the project's actual Three r187:

| Group | Actual shader paths on the full-quality route | Candidate |
|---|---|---|
| Four cars | Standard coatings sample the prefiltered probe for diffuse sky and roughness-dependent radiance. Physical body enamel has an extra direction/roughness for clearcoat. The transparent cabin has standard IBL; headlights are unlit. | Identical geometry, clearcoat, optics and per-fragment shader. |
| Near: Arqa and Arbat | Opaque glazes and their real transparent panes use standard IBL; stone and oak receive diffuse IBL with Lambert. Lit interior art and signs are Basic, not physical reflections. | Identical to baseline. |
| Mid: BronzeTerraces and BalconyHouse | Standard opaque spandrels still sample view-dependent glossy reflections per fragment. Rough stone gets only diffuse IBL. | Move the existing roughest-mip diffuse cube sample to the vertex stage; face normals match on all three vertices of every affected triangle, including non-uniformly scaled instances. |
| Far: EsentaiCourt and secondary blocks | Esentai opaque glazed panels have standard IBL. Opaque fallback glass towers already use a baked facade atlas; shading them with another environment shader would be redundant. The Lambert apartments, terraces, plinths and roofs also sample the diffuse environment in r187. | On flat opaque walls/roofs move diffuse lookup to vertices. For Esentai spandrels interpolate the same prefiltered sunset sampled in the current reflected view direction at each vertex. Keep per-fragment direct light, Fresnel, surface BRDF, fog and shadows. Existing fallback atlas is unchanged. |

The stage shift changes where a cubemap is sampled, not its resolution, mip content, intensity or orientation. Baked diffuse/accent vertex colors remain intact. Selecting the tier by the authored architectural model avoids switching programs with camera distance during a shot. Its payoff depends on the pixel-to-vertex ratio: a very small building can cost more at the vertex stage. Do not extrapolate cloud timings to hardware.

## Reproduce a category holdout

Use the performance branch and its usual benchmark. From the repository root on a hardware machine:

```sh
pnpm benchmark:almaty --all-on --modes=1080p --out=/tmp/rush-ibl-control
JAMZO_RUSH_REFLECTION_HOLDOUT=cars pnpm benchmark:almaty --all-on --modes=1080p --out=/tmp/rush-ibl-cars
```

Repeat with `near`, `mid`, `far`, then repeat in reversed order. Use equal resolution/frames/warmup/repeats, actual buffer and pose fingerprints. Each holdout removes **scene IBL** from materials in that group only; it is **not** a shader instruction timing in isolation. Functional production builds cannot import or enable this hook. A deliberate diagnostic build records the holdout in its JSON flags. Alpha, sun/sky lights and geometry are unchanged. The material cost includes both ambient and glossy IBL, not just mirror reflections. Shaders with no scene IBL (Basic) are omitted. The four groups need not sum to global IBL: road, trees, infrastructure, wheels/optics' shader calculations and driver differences are not four equal slices.

Reference implementation: the runtime's pinned [Three.js r187 WebGLPrograms](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLPrograms.js) and [physical environment sampling](https://github.com/mrdoob/three.js/blob/r187/src/renderers/shaders/ShaderChunk/envmap_physical_pars_fragment.glsl.js); [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) and [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html).
