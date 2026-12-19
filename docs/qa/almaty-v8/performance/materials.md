# Reading the glass and reflections experiments

Both switches default on. They affect only the dedicated benchmark production build; neither is a proposed quality downgrade.

| Disabled | Removed from the actual scene | Left unchanged |
| --- | --- | --- |
| `glass` | Tinted, alpha-blended coupe canopies and the thin low-iron shopfront panes on Arqa/Arbat. | Opaque car bodies, wheels, interior, all opaque building surfaces, shop interiors, distant opaque facade artwork and the reflection environment. |
| `reflections` | Loading/assigning the scene's prefiltered sunset cubemap. Three r187 omits the corresponding environment shader path. | Geometry, glass blending, directional and hemisphere lighting, analytical street-lamp highlights on cars, baked diffuse art and analytical road lighting. |

The unchanged GLBs contain **76 triangles per canopy**; Arqa has 32 pane triangles (one placement) and Arbat 12 (two placements). This is at most **360 submitted triangles across six main-pass draws before culling** for the four-car comparison. This inventory is not GPU time. The two materials use front faces, alpha blending and no depth writes; they do not use the transmission pass.

The 64×64, six-face DDS contains four offline-filtered GGX levels: 130,560 bytes of uncompressed RGBA8 texels and a 128-byte header. No runtime city-mirror pass exists. Removing the scene environment changes indirect illumination as well as specular on eligible materials, not just paint on the four cars. The toggle is deliberately not an intensity multiplier (multiplying by zero would leave texture sampling in the program).

Use matched resolution, identical replay state and the same real renderer for the full, glass-off, reflections-off and combined-off runs. The single-switch deltas measure whole draw/IBL paths, **not** shader-only, transparent-sort-only, or bandwidth-only costs. Compare median frame times rather than adding FPS deltas. No production detail or reflection reduction is justified by these inventory counts or a software-renderer-only timing.
