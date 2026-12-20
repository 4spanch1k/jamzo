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
