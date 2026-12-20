# VFX recovery — Almaty Rush
Sources: the unchanged originals from `03-race-effects.zip`, committed at
`25ed08a5`; SHA-256 and source dimensions are in `art/source/almaty-recovered/manifest.json`.
No new generated assets or third-party art. Reproduce with
`python3 scripts/art/recover-rush-vfx.py` (Pillow + WebP support).
Only the three lossily encoded WebPs ship; their source PNGs stay out of the bundle.
The plume is cropped, neutralized for team tint, rotated with root at v=0; the
contact sheet packs a smoke cloud beside a diagonal shard from the same plume.
The accelerator keeps the original three forward arrows and bolted plate.

## Runtime
Replaces the analytic exhaust texture on the existing two crossed exhaust fins;
broadens the dry-deck spill in the same draw. Sprung core, unsprung spill, four
team tints and car GLBs stay intact. Boost face follows the same curve and lane
frame as the road through four longitudinal segments. Its trigger/turbo duration
are unchanged. The existing pad draw changes color on crossing.

One bounded instanced contact sheet serves all four cars: zero draws while idle,
at most one additional transparent draw during authoritative gate/pickup feedback;
capped at 48 quads/96 triangles for simultaneous contact and pickup. Contact haze
and sparks are anchored at each gate; pickup glints use the confirmed collectible ID.
No render target, screen overlay, dynamic light, network message, or physics change.
Reduced-motion mode reduces both burst counts. On reconnect remaining event timers
expire naturally; old collectibles alone cannot start a burst.

`pnpm check`: build/typecheck/tests passed (129 tests, including 2 event tests);
existing lint notices and bundler chunk-size warning remain. No hardware FPS inferred.

## Visual review and replay
First playtest: the three chevrons are readable from approach, two jets retain
separate exhaust roots, but the metal barrier masks the first low sparks and
the coupe can obscure pickup glints. Second pass moved the sparks to the
incoming face, slightly raised their fan, spread the tire mist and widened the
collectible glints. It did not change item/gate placement or add draws.

Reproduce after `pnpm build`: start `pnpm start`, then run
`node apps/web/bench/almaty-vfx-capture.mjs`. It uses only the real Start,
steer and boost controls and a controlled browser clock. Use `HOST_URL`
for a nondefault local server, `CHROMIUM` for a specific executable,
`SOFTWARE=1` only when explicitly testing SwiftShader. The script samples
actual instanced draw counts, verifies gameplay HUD/asset responses and records
the renderer and the backing buffer for each JPG. Clock stepping is not a
frame-rate test. Full-lap benchmarks and real GPU checks are separate.

[Five gameplay captures and GPU observation](./vfx-captures/) are from
the production solo route, not production-embedded debug canvases. The
assets are faithful to the recovered originals, but these isolated captures
still show the baseline city; review the integrated build for overall artwork.

Both runs observed all three textures and zero HTTP, JS or shader-console
errors. Captured true gameplay at 12 m (nitro), 36 m (first pickup), 54 m
(first hit), 65 m (plate approach), 75 m (post-trigger nitro). Actual event
instancing was 4 pickup quads, 8 on fresh impact, then 3 haze quads; idle zero.
The screenshots are 960×540 (WebP transcodes of page JPGs); adaptive **3D**
buffers were 960×540, 796×448 and 643×361 as recorded. These frames are not
native 1080p or evidence of hardware 60 FPS. In the close comparison the left
crop is the first pass and the right crop is the second; the subtle contact
event should not read like an explosion or cover the driver's silhouette.
