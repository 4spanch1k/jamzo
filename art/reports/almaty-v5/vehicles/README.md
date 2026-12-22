# Fleet V5 visual acceptance

| Blue GT | Red mid-engine | Yellow muscle | Green tuner |
|---|---|---|---|
| ![Blue GT](gt.jpg) | ![Red supercar](red.jpg) | ![Yellow muscle](yellow.jpg) | ![Green tuner](green.jpg) |

[Actual starting grid](grid.jpg) · [browser facts](facts.json) · [model/LOD inventory](mesh-facts.json) · [sources and reproducible workflow](../../../../VEHICLE_ASSETS.md).

The photographs show the real Chromium WebGL renderer on the project's `/rush` starting grid at a native 768×432 drawing buffer, with reproducible rear three-quarter inspection cameras for the four detailed shots. The solo grid overlay is left intact for the normal gameplay camera. These are controlled static frames, not live performance measurements. The transparent podium illustrations are deliberately separate studio bakes.

Visual review found featureless rear decks, forward mirrors that missed the new door shoulder, overly exposed headrests and square-ended rear panels. The checked-in revision frames the red engine under a perforated twin louver array, rounds the fascia into the quarters, recesses the exhausts, remounts the mirrors and darkens the cabin. Wheels now use model-specific castings. Original team paint and packed lamps remain recognisable from the spectator lens.

V4 reused one GLB of 327,556 bytes and 9,816 model triangles across all four cars (no distance LOD); final V5 is 1,255,448 uncompressed bytes, 410,589 gzip bytes versus V4's ~146 KB gzip. All four close = 53,526 tris / 43 batched draws, versus 39,264 tris / 40 draws before. At distance, four cars are 33,010 tris / 35 batches. These are visual-model-only counts excluding separately drawn GT tail fascia, contact shadows and exhaust effects. The final distant-only pass removes subpixel instruments, hatch slats and mirror glints; it does not change any car in the starting-grid photographs. Cold startup requires a larger model download. No claim about sustained Mac GPU FPS.
