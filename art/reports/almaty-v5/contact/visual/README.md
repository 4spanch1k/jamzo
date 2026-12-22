# Almaty Rush V5: contact proof on the released candidate

**Candidate:** `f0b36b244a99b253a62889c92126acb126de85a6`. **Test:** controlled local replay of ordinary team inputs in the production Game SDK, rendered by the real production Three.js Circuit. The server's default starting grid, transforms, speeds, steering, track and collision solver were not edited or injected. This is not a live websocket game capture, a hardware performance test, or proof of physical phones.

| Input | What the candidate actually did | Original raster |
| --- | --- | --- |
| Blue right + red left at 0.200s | Side contact `38:0-1` at 0.633s; the visible bodies still read as separated | [Side](side-first-hit.jpg) |
| Yellow boost from row two at 0.100s | Rear contact `62:0-2` at 1.033s | [Rear](rear-first-hit.jpg) |
| Yellow + green boost at 0.100s; four steer inward at 0.600s | Two side contacts at 1.000s followed by two boosted rear contacts at 1.017s and 1.083s. No teleports or changed transforms | [Pack](pack-first-hit.jpg) |
| Four teams boost at 0.100s | All four authority slots report boost simultaneously, rendered with different team exhaust colors | [Jets](four-team-nitro.jpg) |

**A visible limitation:** oriented rectangular gameplay hulls respond before the curved body corners appear to touch on the diagonal approaches. At the first pair-only side event the horizontal convex envelopes of the actual GLBs were **0.629 m** apart in the post-solver snapshot. On the four-car run the side pairs measured **0.661 / 0.670 m**; rear-only had overlapping top-down envelopes. These are near-LOD model measurements, not pixel distances or precise surface contact. [Method, limits and all reported events](mesh-footprints.json). No physics change was made in this evidence pass.

**How these clips were made.** The QA adapter uses two additional *exports* on a disposable copy of the exact final client bundle and reads the game module from the normal server bundle, without starting its HTTP server. This exposes the shipping renderer, component mounting API, and shipping snapshot projection. It holds real snapshots from a 60Hz room simulation rather than letting the slow cloud renderer skip impacts. The existing chase camera follows the yellow car and includes the whole pack; only the 3D scene and normal scene markers are captured, without the venue HUD. No rendered pixels come from generated or painted footage. Chromium 158 / SwiftShader at a 704×396 viewport. Each image has its captured drawing buffer dimensions; no Full HD or MacBook FPS claim. Raw captures, model and wall timestamps inside the ZIPs. MP4s run at **one-third of model speed** and contain no interpolated images or recorded gameplay audio.

**Repeat from a disposable copy of the final portable ZIP** (SHA256 `1c3c5c0b85a57f35eaa5ff6e39d40be20007c2a1c192bcd1562fd743de4cdfe3`):

```sh
node prepare.mjs /path/to/extracted/JAMZO-Almaty-Rush-V5
python capture.py ./frames --chromium /path/to/chromium --web /path/to/extracted/JAMZO-Almaty-Rush-V5/apps/web/dist
for mode in side rear pack; do python encode.py ./frames ./videos "$mode"; done
```

Python Playwright/Pillow and FFmpeg are required. The small HTTP server is loopback-only. For geometry measurements, bundle `measure-footprints.ts` from this path in the candidate checkout (Node ESM/esbuild, resolve the web package's Three.js), then run it with the GLB path and the generated web directory as arguments. The staged ZIPs contain original browser JPEG bytes and the full capture log, not the distributed game.

