# VFX recovery — Almaty Rush
Sources: the unchanged originals from `03-race-effects.zip`, committed at
`25ed08a5`; SHA-256 and source dimensions are in `art/source/almaty-recovered/manifest.json`.
No new generated assets or third-party art. Reproduce with
`python3 scripts/art/recover-rush-vfx.py` (Pillow + WebP support).
Only the three lossily encoded WebPs ship; their source PNGs stay out of the bundle.
The plume is cropped, neutralized for team tint, rotated with root at v=0; the
contact sheet packs a smoke cloud beside a diagonal shard from the same plume.
The accelerator keeps the original three forward arrows and bolted plate.
