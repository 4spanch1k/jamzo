# Almaty Rush: local acceptance and comparison

From the repository root, install the locked dependencies and build with `pnpm install --frozen-lockfile && pnpm build`. Install the project's Playwright Chromium if not already present. Run on a dedicated local server; these tests create a temporary room and do not contact the deployed service.

```sh
JAMZO_HERO_CAPTURE=1 pnpm exec playwright test almaty-room.e2e.ts almaty-frame.e2e.ts --workers=1 --reporter=html
```

- **Room (live clock):** one real host creates a room and four independent touch-enabled browser contexts join through the actual join UI. The blue crew steers and boosts; the green client leaves, then restores its existing identity on a new connection. Each phone's final score must agree with the host's server result and distance. With hero capture enabled the test also saves the visible projector QR, the unscaled 1920×1080 broadcast during the real round and its server-time capture window; it does not claim a physical camera scan.
- **Opening (controlled solo clock):** the normal `/rush` entry point advances its own fixed-step physics to the same opening position. The 1920×1080 screenshot includes the stage, HUD and four projected vehicle markers. Use only for side-by-side art review, never for FPS. The idle and racing PNGs, projected marker coordinates, loaded art paths and JSON pose are attached to the Playwright report. Inspect the pixels as well as the marker assertions: a visible marker alone does not establish model quality or eliminate occlusion.

Baseline before the hero rebuild: `291658f`. Keep results from this revision separate from new integrated screenshots.

For a short **real-time** solo clip (not the controlled comparison), run the built local server, then `node apps/web/bench/almaty-clip.mjs`. This uses Chromium's presented JPEG frames and FFmpeg to write a variable-frame-rate MP4 without interpolation. Output defaults to `test-results/almaty-clip/`; set `OUT`, `HOST_URL` or `CHROMIUM` as needed. Use `SOFTWARE=1` only to identify an explicitly requested software-renderer run. It exports only a single continuous section (minimum three seconds), without cuts inside it, and records any larger stalls from the entire capture plus the excerpt offsets in JSON. Inspect the clip before delivery; the capture cadence is not hardware FPS.
