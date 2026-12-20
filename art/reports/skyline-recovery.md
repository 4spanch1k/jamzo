# Almaty horizon recovery

Scope: the recovered image originals from checkpoint `25ed08a5`. No new generation. No changes to the race, cameras, controls, track, city meshes, lighting or other games.

* `art/source/almaty-recovered/panoramas/north-skyline.png`: distant low-slung Almaty skyline and the non-mountain directions of the dusk sky.
* `art/source/almaty-recovered/panoramas/mid-city.png`: alpha-cut residential and tree silhouettes at a genuinely nearer distance.
* Existing `apps/web/public/rush-art/almaty-dusk.webp`: the original southern snowy Alatau and the tower already standing on its hill. No duplicate tower.
* The atlas shares UV space between the far ring (3.2 km) and midground (350 m); both are static in level coordinates. The city shifts relative to the mountains as the camera translates. The center is (24, −18) in track XZ. The regular road depth range remains unchanged. The opaque, alpha-tested batch is drawn before the street, with one texture, one draw, 1,220 triangles, no lit material or live light.
* Export: Python 3, NumPy, Pillow and `etcpak==0.9.15`; run `python scripts/art/bake-rush-city-horizon.py` from repository root. No network or generative service used by the bake. Native: ETC2/EAC RGBA in KTX1, 4096×1024, 13 premultiplied-resampled mip levels, ~5.33 MiB encoded GPU blocks; gzip transfer 1,385,243 bytes. Non-ETC fallback: 3072×768 WebP (~268 KiB). The fallback's decoded storage is larger; compressed browser cache size is not VRAM.
* Two targeted tests pass: native level sizes / independent fallback and both 360° closures / relative parallax / geometry budget. Branch typecheck and Vite capture build passed. Screenshot verification tracked separately below; timing in software rendering cannot establish device FPS.
