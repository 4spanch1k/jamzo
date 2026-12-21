# Surveyed circuit / visual QA

The previous racing line occupied 268.36 world metres but had 240 nominal game metres. The new lap is 1053.92 world metres, 1054 server metres: three laps are 3162 metres. The original opening control points and shopping district are retained; the new return approaches the grid from the west, so matching old station numbers is not matching identical poses.

The eight districts start at 0 (shopping street), 142 (city avenue), 270 (viaduct), 377 (mountain S bends), 480 (Kok-Tobe lookout), 562 (illuminated tunnel), 638 (speed section) and 934 m (final bend). Heights, lanes, camera anchors and map use the same wrapped centreline. The room still has a 120 s hard limit, distinct from a measured finish time.

## Deck defect and verification

[Before/after inspection, 308 m](viaduct-before-after.jpg) · [Before PNG](before-308.png) · [After PNG](after-308.png). The old flat deck tops intersected the road at a continuous grade, forming broad transverse strips. Now a swept curb/side/soffit follows the racing surface, without any upper face inside the driving lanes. Paint follows the grade. Downward ray tests at 0.75 m intervals across three lanes independently confirm the separation.

Real browser screenshots of the compiled track branch, staged inspection of the exact same station, camera and vehicles. These are **not footage of an input-driven race, hardware FPS samples or integrated HUD screenshots**. The solo welcome overlay and standstill HUD belong to the fixture. The background horizon and hero models were required to finish loading. Original PNGs were not composited; the labelled side-by-side document places the originals in a vertical pair. See [native drawing buffer, camera matrices and mesh counts](proof.json).

| Fixed 308 m pose, SwiftShader | Before | After |
| --- | ---: | ---: |
| Native drawingBuffer | 854×480 | 854×480 |
| FOV | 45° | 45° |
| Draw calls | 100 | 100 |
| Triangles | 87,050 | 86,816 |

Remaining views after repair: [Kok-Tobe, 492 m](after-492.jpg) · [Tunnel, 589 m](after-589.jpg) · [Final approach, 934 m](after-934.jpg). These are JPEG encodings of the real browser PNGs. The lookout earthwork remains fairly geometric; architecture is more detailed in the original shopping district.

Branch checkpoints: [geometry and stationing](https://github.com/4spanch1k/jamzo/commit/49f3d0a9af94769af3b52630fa5280be9514ff14), [sector art and tiling](https://github.com/4spanch1k/jamzo/commit/4be91e4788ca5c911e613ccf6e2563763b77130e), [clearance and sampling](https://github.com/4spanch1k/jamzo/commit/66322027eeb47b22872df219fa4d12a14dd81087), [deck fix](https://github.com/4spanch1k/jamzo/commit/544f60d723f368d336816f887d35da8e3e7ba989).

### Reproduce the visual inspection

Check out the track branch with its evidence helper, install the pinned dependencies, then fetch the branch history and run from the repo root:

```sh
git fetch origin feature/almaty-gameplay-v2-track
pnpm exec playwright install chromium
node apps/web/bench/almaty-route-survey.mjs /tmp/almaty-route-survey 66322027eeb47b22872df219fa4d12a14dd81087
```

Use `ALMATY_CHROME=/path/to/chromium` for an already-installed browser and `ALMATY_SOFTWARE=1` for explicit SwiftShader inspection. The helper uses two isolated production builds with a fixed pose, writes PNGs plus camera/buffer/draw statistics, removes its temporary builds, and does not modify the shipped application. It swaps only the pre-repair deck assembly from the supplied commit, not the entire previous release.
