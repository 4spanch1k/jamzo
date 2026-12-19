# Almaty v8: shadow map regeneration versus sampling

The runtime `shadows` diagnostic controls the cached 1024×1024 district sun map and its per-fragment PCF sampling together. Turning it off maintains sun/fill color and intensity, road lighting baked into the RGBA atlas, ambient occlusion baked into assets, and each vehicle's contact sprite. Unmodified gameplay uses the previous quality policy; only the opt-in benchmark forces a fixed drawing buffer. On the shipping lowest adaptive tier the map was already disabled. Do not interpret a low-tier A/B as a measurement of PCF.

## Zero-pixel-change fix: don't invalidate depth on interior color uploads

Settled initial grid in actual production `/rush`, headless Chromium 158.0.8127.0, ANGLE Vulkan SwiftShader, verified 1280×720 buffer. Both runs held just `dusk-glass.webp` until other startup work settled. Its arrival must refresh the color frame but does not change any depth caster. GLB geometry and foliage alpha changes still invalidate the map. The test counts actual WebGL draw callbacks into the district's 1024² offscreen target and separately into the default framebuffer. Only new draws *after releasing the held asset* are comparable; earlier asynchronous loads may coalesce differently. This is one controlled reproduction, not a race FPS result.

| Late texture upload | Before | After |
| --- | ---: | ---: |
| Extra shadow-map renders | 1 | 0 |
| Extra shadow draw calls | 12 | 0 |
| Color-pass draw calls | 109 | 109 |
| Page exceptions | 0 | 0 |

[Before](before.png) · [After](after.png) · [Raw before](before.json) · [Raw after](after.json). Both PNGs have SHA-256 `321b570fbc13276f6d775cd77b9fa6e999762babd0bbcb0f4f937da733cdb2ac`. This optimization removes *only* a redundant rebuild if that upload arrives in a separate frame; it does not demonstrate an FPS improvement once all assets are ready.

To reproduce, serve the pre-fix and post-fix production builds separately on localhost (normal `apps/web` Vite build and preview); run the same probe against each with Playwright Chromium installed:

```sh
HOST_URL=http://127.0.0.1:4173 OUT=test-results/shadow-load node apps/web/bench/almaty-shadow-load.mjs
```

Set `CHROMIUM` for a custom Chromium executable; set `SOFTWARE=1` only to reproduce software rendering. Use the deterministic driving benchmark for recurring frame sampling cost. That full-frame delta includes receiver shader/vertex work, not only raw texture-fetch latency. Do not add cold map-generation timings to a recurring frame budget.
