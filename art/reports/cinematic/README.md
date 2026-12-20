# Almaty Rush · cinematic visual pass

Frozen production baseline: [9b58b68](https://github.com/4spanch1k/jamzo/commit/9b58b6883d159363a012695b4e3ce337fb38d8cf).
[Integration I1](https://github.com/4spanch1k/jamzo/commit/77f158487abdd0f9a543b47ca666e83aaaa475d6)
ran all five art directions together. The private original concept was used as
an art reference, not included in the game or repository.

I1 review: the skyline shoulder at 204–228 m no longer shows the original
washed-out vertical blend. At low altitude and looking back, the lower district
is populated rather than an empty slab. The standalone camera diagnostic was
corrected so culling always uses the inspected pose; it was not treated as
evidence of a production camera bug. The upper ARQA showroom was readable, but
the lower occupied retail gallery was too dark and the new court windows looked
flat. I2 addresses those specific problems rather than changing exposure for
the whole scene.

| Direction | Verified branch result |
| --- | --- |
| Skyline / Alatau | [1da130b](https://github.com/4spanch1k/jamzo/commit/1da130b5b1a9abe980d35e88e6c03b1cc5b0dcc6); photograph shoulder shaping, corrected north / south transition, unchanged depth hierarchy. |
| Architecture | [bcbb97c](https://github.com/4spanch1k/jamzo/commit/bcbb97c3240d6d9ca537353e977e7f1542ac50ca); roof/retail rework, one new courtyard batch, lit texture recesses and baked garden ground. |
| Cinematic light | [ca1f551](https://github.com/4spanch1k/jamzo/commit/ca1f5513586d53377fcd0d79251b0aff3fca098f); world-anchored key, warmer actual windows and fresh static canopy/architecture shadow bake. Both asphalt-chart edges match byte for byte. |
| Urban planting | [1bbc25b](https://github.com/4spanch1k/jamzo/commit/1bbc25b2779030ad58440a81a579864b6638b461); stronger avenue canopy, region flags, pedestrian and LOD corrections. |
| Track feedback | [8164847](https://github.com/4spanch1k/jamzo/commit/816484737cc6ec2358920984491cf33eeca17ea8); faceted reward lenses, localized asphalt glow, boost panels, distinct team exhaust. No changes to gameplay triggers. |
| Independent QA | [4c323fb](https://github.com/4spanch1k/jamzo/commit/4c323fb1231b3f34b61c18d37b239f316c94bd91); native frozen pose manifests, actual gameplay capture and compared software run harness. |

The integrated root pass lifts only the occupied lower ARQA window vertices
using the existing emissive material and draw, keeping the glazing, tower
signage, and upper display color unchanged. No server, rules or vehicle asset
changes. Full pass limitations and measurements are recorded below.

## I2 checkpoint: three matched performance pairs

These long runs are for I2, before the fixture-clearance fix. [Raw long-run QA results](https://github.com/4spanch1k/jamzo/blob/9adad20c9fb7a81fcb52eb5c2086169fab7fc2df/art/reports/cinematic-qa/benchmark-README.md).

Chromium 158.0.8127.0; ANGLE Vulkan **SwiftShader**, not Apple GPU. All effects
on; 1920×1080 drawing buffer, DPR 1 and adaptive resolution disabled. Same
`a145dd18` pose fingerprint, 243.304524 m, 72 valid measured GPU queries per run
after warmup; one A2 run was rejected for activity in the asset-loading manager,
then repeated and independently validated. CPU/GPU are medians in milliseconds,
not whole-process CPU utilization or physical Apple GPU.

| Pair | A FPS | B FPS | Mean ms A→B | p95 ms A→B | CPU median A→B | Software GPU A→B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1.03 | 0.98 | 969.40→1016.93 (+4.9%) | 1569.74→1713.20 | 6.95→5.15 | 822.76→853.00 |
| 2 (reverse order) | 1.23 | 1.22 | 811.53→820.73 (+1.1%) | 1361.14→1206.06 | 3.65→3.70 | 636.00→686.31 |
| 3 | 1.24 | 1.26 | 809.22→793.23 (−2.0%) | 1266.38→1033.20 | 4.20→3.70 | 684.15→663.77 |

Stable software load was not equivalent across repeats. These pairs do not
show a repeatable performance win or a consistent slowdown at this resolution.
Median calls were 103.5→106.5 and triangles 73,873→74,058 at matched poses.
Frame delivery in this environment is not smooth. MacBook Air hardware FPS
was not measured; the local `pnpm benchmark:almaty --all-on --through-lap`
should be run on a supported headed hardware renderer before making a 60 FPS claim.

## Nine-position visual review and corrective pass

The scripted captures sample a real solo lap at the closest available
simulation ticks, preserving camera and vehicle poses across builds. The
majority of the imagery is rendered 3D; only distant skyline layers are
flat textures. The reference is an art target, not a rendering or FPS baseline.

The integrated visual inspection showed a serious near-camera obstruction
at 60.035 m and an oversized foreground arm at 210.031 m. Both reproduced
in the original baseline. The original camera clearance only covered the
lamp housings and lenses. Ray reconstruction identifies the 49 m lamp
upright at the 60 m sample, 0.104–0.110 m away along the selected rays,
and the 196 m support arm at the 210 m sample, approximately 2.48 m away.
The corrective pass fades the entire lamp fixture in concert, using its
world footprint and an opaque dithered fade local to the camera. It leaves
fixture placement, road light pools and camera / vehicle trajectories intact.
This is a cosmetic fix, not a collision or racing-physics change.

The final scene is still a stylized real-time arcade scene, not photorealistic.
The distant apartments and paving are less varied than the concept, some
mid-distance ground shows through the city blocks, and the reflections are
tighter and simpler than the reference. The nine fixed views are not by
themselves a proof that a transient LOD problem never occurs between them.

| Requested m | Actual m | Review of final I3 frame |
| ---: | ---: | --- |
| 0 | 0.000 | Start, Alatau and the tower are in view; runners and team colors read against the track. |
| 30 | 29.868 | Lit storefronts, street flag, cyan exhaust and purple pickup are distinct. |
| 60 | 60.035 | The near mast no longer cuts through the skyline, pavement and rail. |
| 90 | 89.803 | Panoramic shoulder gives way to the city; barriers remain readable. Some lower façades remain simple. |
| 120 | 119.803 | Courtyard edge, denser city, planted verge and luminous pickup are legible. |
| 150 | 149.803 | Warm tree crowns and the uphill city layer frame a clearly separated pad and obstacle. |
| 180 | 179.998 | Denser framing and clear lead-car nitro; some pale planar surfaces still appear between mid-distance blocks. |
| 210 | 210.031 | The oversize nearest fixture arm is gone and the mountain edge enters the return view. |
| 243 | 242.805 | Second lap flag visible; skyline, track and storefronts are readable together on the return to the line. |

[Matched camera pairs](nine-stations.jpg) · [Camera-clearance before/after](camera-clearance.jpg) · [Exact ticks and render counts](circuit-poses.json).
All 18 images were captured with a **1920×1080 WebGL drawing buffer**, adaptive
scale off, and matched pose data. In isolated I2 → I3 comparison, removing the
street fixtures covered 4.24% and 3.71% of pixels at the two affected poses.
The other seven were unchanged except up to two pixels over a 3/255 RGB
threshold. Static pane/fixture density is therefore not reduced through the
whole course. No page, shader or failed asset-request errors during capture.

Estimated texture mip/face payload: 48,179,056 → 49,577,156 bytes, 26 → 27
textures. This is not actual driver VRAM and excludes render targets,
geometries and driver overhead.

The exact runtime passed `pnpm check`: 143 tests in 38 files and both client
and server production builds. The standalone archive was extracted to a clean
folder and checked at /health, /rush and via a Socket.IO polling handshake.
Archive SHA-256:
`fc9e4a51d3af4b4932e79536e27d56af2df7576939a9f591afb2870986963504`.
It was built from tree `be65fa66a9cdf4075900649482d09623cbce5612`.

## Final I3 rerun

An independent new set of three A/B pairs used cold processes in
A1 / B1 / B2 / A2 / A3 / B3 order; each passed 12 warmup and 36 measured
samples, with fingerprint `7d9a7811` and end pose 243.304524 m.
Same Full-HD SwiftShader setup, all eight features enabled. Percentages
compare elapsed frame times, so higher is slower.

| Pair | FPS A → B | Mean ms A → B | p95 ms A → B |
| --- | ---: | ---: | ---: |
| 1 | 1.14 → 1.10 | 875.08 → 907.84 (+3.7%) | 1681.23 → 1183.53 |
| 2, reverse order | 1.15 → 0.99 | 872.26 → 1012.44 (+16.1%) | 1128.20 → 1841.62 |
| 3 | 1.21 → 1.27 | 824.47 → 786.97 (−4.5%) | 1230.72 → 1048.42 |

Median change in mean time: +3.7%; median draw calls 103.5 → 106.5,
median triangles 74,083 → 73,982. The software runs do not demonstrate a
reliable speedup. Do not interpret their CPU or GL timer data as Apple GPU
performance. On the available cloud computer no hardware GPU was reported,
and the MacBook Air was offline. For hardware verification use the benchmark
from a source checkout on the Mac, with Chrome, no software renderer override,
and confirm both its WebGL renderer and actual drawing buffer:

```sh
pnpm benchmark:almaty --all-on --through-lap --modes=1080p --warmup=30 --frames=120 --repeats=3
```

[Independent visual audit in Russian](https://github.com/4spanch1k/jamzo/blob/52fb7ef56b01c6ee81238eceac756404b926ede2/art/reports/cinematic-qa/sector-audit-ru.md).

## Lobby, projector and controller validation

Three production browser scenarios passed on the exact I3 runtime: lobby to
desktop solo with keyboard, standalone touch steering/replay, and a local
multiplayer room. The graphic projector QR was decoded; four independent
390×844 touch-browser clients joined four teams and fired nitro. The green
controller reconnected with the original ID. There were 211 authoritative
snapshots across 21.233 s and the clients agreed with the server on
292 / 623 / 578 / 623 points. The scenario concluded on eliminations, not four
individual lap completions. Projector drawing buffer 1098×618. These are local
browser clients, not physical phones or an Internet load test.

The full-lap film is an uninterrupted controlled-clock export of the actual
game with its HUD: 129 distinct frames at 960×540 from 0 to 243.305 m, 8.6 s at
15 frames per second for playback. The media decoded end-to-end with zero
game errors. This is not an edited concept animation or a wall-clock FPS
result. MP4 SHA-256:
`42512f5d0a0899f36b92252556d786624206e569c648cd2e99d9cebaeda9ad86`.
