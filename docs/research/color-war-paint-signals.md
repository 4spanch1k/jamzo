# Color War: projector markings

In a real four-controller capture the runners blended into their matching paint; the only way to distinguish two trails was their hue. The 3D host now uses four world-locked ink stencils (circle, slash, bar, diamond), repeated in the team legend. A two-tone keyline and forward point use the runner's actual interpolated heading. They do not imply a speed boost or change where the server awards a tile. The software fallback keeps the same team key.

The court still samples the same ownership and finish textures. World-space derivatives soften the marks in the distance; the camera does not drag them across the floor. The forward marker replaces the original instanced 16-segment contact shadow in the same pass, with a shorter footprint for large crowds. There are no new assets, render targets, game messages, particle systems or animation loops. With reduced motion the runner points without sparkling or pulsing.

Design sources: [W3C, Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) (use shape as a second channel); [Three.js, ShaderMaterial](https://threejs.org/docs/pages/ShaderMaterial.html) (custom shading on existing geometry).

## Capture check

In Chromium WebGL2/SwiftShader, a host and four independent Socket.IO clients ran 72 accepted movement inputs from a real room, then a painted 1920×1080 viewport was captured. The 1322×423 canvas buffer rendered a median **7 draws, 6,035 triangles** in the sampled settled frames, both on the parent scene and the new shader. The comparison controls workload topology, not random room timing or the precise shapes of player paths. These are not GPU timings or a hardware 60 FPS claim.

When the existing bonus was visible in a second round the sample instead counted 10 draws and 6,875 triangles. The quick software-only probes varied from 4.1 to 13.0 FPS on the shared machine, so this pass does not establish frame-rate improvement. Actual four-phone-browser E2E passed through controls, reconnect, WebGL loss/restore and authoritative round result. Separately, all four DOM fallback sigils and unique legend shapes were checked during forced context loss, then the 3D scene restored with zero WebGL errors.

![Running game with four team trails and matching scoreboard marks](media/color-war-paint-signals.webp)
