# Almaty horizon recovery

Scope: the recovered image originals from checkpoint `25ed08a5`. No new generation. No changes to the race, cameras, controls, track, city meshes, lighting or other games.

* `art/source/almaty-recovered/panoramas/north-skyline.png`: distant low-slung Almaty skyline and the non-mountain directions of the dusk sky.
* `art/source/almaty-recovered/panoramas/mid-city.png`: alpha-cut residential and tree silhouettes at a genuinely nearer distance.
* Existing `apps/web/public/rush-art/almaty-dusk.webp`: the original southern snowy Alatau and the tower already standing on its hill. No duplicate tower.
* The atlas shares UV space between the far ring (3.2 km) and midground (350 m); both are static in level coordinates. The city shifts relative to the mountains as the camera translates. The center is (24, −18) in track XZ. The regular road depth range remains unchanged. The opaque, alpha-tested batch is drawn before the street, with one texture, one draw, 1,220 triangles, no lit material or live light.
* Export: Python 3, NumPy, Pillow and `etcpak==0.9.15`; run `python scripts/art/bake-rush-city-horizon.py` from repository root. No network or generative service used by the bake. Native: ETC2/EAC RGBA in KTX1, 4096×1024, 13 premultiplied-resampled mip levels, ~5.33 MiB encoded GPU blocks; gzip transfer 1,385,243 bytes. Non-ETC fallback: 3072×768 WebP (~268 KiB). The fallback's decoded storage is larger; compressed browser cache size is not VRAM.
* Two targeted tests pass: native level sizes / independent fallback and both 360° closures / relative parallax / geometry budget. Branch typecheck and Vite capture build passed. Screenshot verification tracked separately below; timing in software rendering cannot establish device FPS.

## In-engine visual review, first and second passes

Production-renderer captures in Chrome/SwiftShader at solo replay 7.623611 m, buffer **1920×1080**, DPR 1, FOV 45°. Camera, cars and controls are identical in each forward comparison. Reverse is a labelled inspection camera rotated 180° on the same optical center (not a shot of a car driving backwards). Screens below are WebP copies of actual browser captures, not generated concepts.

| View | Original | First integration | Revised framing |
| --- | --- | --- | --- |
| Forward | [before](skyline-recovery/baseline-forward.webp) | [iteration 1](skyline-recovery/first-forward.webp) | [iteration 2](skyline-recovery/revised-forward.webp) |
| Turn the camera 180° | [old fixed wallpaper](skyline-recovery/baseline-reverse.webp) | | [north skyline](skyline-recovery/revised-reverse.webp) |

In the first pass the tower sat behind the right lamp/HUD and its hill disappeared under the near roofs. The second pass moved the tower inward and lifted the green hill into view, without placing a second tower or moving any game objects. The original photographed foothill is naturally shallow; the midground remains a panoramic depth layer, not individually explorable buildings. The opposite view shows a lower urban horizon. The equirectangular layer has different depth from the apartments and responds to true camera translation.

Returned mesh/triangle counters at the fixed shot: original forward 107 / 79,006; revised 108 / 80,226. Reverse 38 / 21,559 → 39 / 22,779. Native compressed format verified at runtime (37496, RGBA_ETC2_EAC); neither run reported page errors. `pnpm check` passed on first checkpoint (129 tests). Colour/geometry counters are not FPS measurements. Revised native transfer is 1,325,137 bytes; WebP fallback is 268,508 bytes.
