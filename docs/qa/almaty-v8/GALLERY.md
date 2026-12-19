# Almaty Rush: the tested 200 m hero district

[BEFORE · native PNG](before/opening-1920x1080.png) | [AFTER · native PNG](after/opening-1920x1080.png) | [Side-by-side](after/before-after.jpg) | [Six-view sheet](after/six-views.jpg) | [Continuous gameplay MP4](after/gameplay.mp4)

[**1 Grid**](after/01-grid.jpg) · [**2 Opening straight**](after/opening-1920x1080.png) · [**3 Nitro active**](after/03-active-nitro.jpg) · [**4 Turn**](after/04-turn.jpg) · [**5 Car, inspection angle**](after/05-car-detail.jpg) · [**6 Architecture, inspection angle**](after/06-architecture.jpg). The PNGs are original; other linked full-size frames are JPEG convenience copies. All six original PNGs were also saved in the user's file delivery.

![Six views, last row uses inspection angles](after/six-views.jpg)

[Public RC source](https://github.com/4spanch1k/jamzo/commit/384702e89d588c5f30175229a0a7c9d60599b427) has the same tree (6eaf9b5c06e376cc62a73337e7c720a97efe01c4) as the tested local RC 22bc2c4. Baseline is dd887e5. Intro blue car matched at 7.623611 m / 0.366667 s. Camera and legitimate rival formation changed. On each exact frame the PNG header, CSS viewport, canvas backing dimensions and WebGL drawingBuffer were asserted at 1920×1080 before save. [Baseline proof](before/native-proof.json) and [RC proof](after/native-proof.json). The instrument is opt-in and absent in the ordinary build.

## Iteration evidence

| Gate / local source | Correction and observation | Matched straight: draws / triangles |
|---|---|---:|
| Baseline dd887e5 | Initial compressed city; blue car's saturated silhouette width ~219 px. | 96 / 73,244 |
| 1 1478b4f | Compact grid, chase easing, retail architecture and sun shadow. Real view revealed rig pulling too far back: 146 px blue car, checker stripe dominant. | 101 / 77,428 |
| 2 5b1ff8b | Planted promenade, seated people, facade accents, responsive vehicle/suspension and reflections. Street reads, but small body and dark glazing persist. | 121 / 84,758 |
| 3 86c19cb | Close chase after sparse-frame lag fix (~205 px hero, four physical racers still visible); glass sign and actually furnished retail interiors, nitro core/shadows. Wheel batching still costly. | 122 / 85,186 |
| 4 22bc2c4 | Bake matched final trees and mesh, shadow fill lifted, cheaper wheel grouping and cohesive pavement. Compared with gate 3: 15 fewer draw calls; geometry +1,536 triangles. | 107 / 86,722 |

Measured count is per shot, not a universal race cost. Frame texture payload estimate ~24.22 MB of scene-reachable mips and faces. Not total allocated GPU memory; GPU framebuffer, geometry, swapchain and drivers aren't included. The film is an uninterrupted 3.44-second real-time segment captured at 768×432, no interpolation; 14 actually presented frames, one terminal muxer duplicate. Whole source run advanced 0–204 m.

## Visual and release verdict

Scores below are human judgement against the supplied reference (5/5 would meet it), not a mathematical image-similarity estimate. The reference is not re-published.

- **Lighting 2→3/5:** real shade and warm/cool separation; lacks the reference’s far-reaching golden wash/reflected color.
- **Materials 2→3/5:** highlights track the car, contact reads better and asphalt has grain; the finish is still stylized, not photo-real.
- **Architecture 2→3/5:** layered, lit stores rather than a single flat facade; long-view city scale and density are lower.
- **Foliage 2→3/5:** more depth from actual trees, shade, people and plantings; species and crown silhouettes repeat.
- **Composition 2→3/5:** four cars, blue centered and mountains prominent; reference still has larger hero and denser foreground.
- **Native software performance 1→1/5:** closed 6.5-second host trials on ANGLE SwiftShader showed 2.15 vs 1.23 FPS; p50/p95 frame time 439/868 vs 778/1484 ms. Do not mistake short software trials for Mac results. 60 FPS not confirmed.

Full normal build passed 104 project tests. Four independent touch-browser clients used the real server; steering/nitro, identity-preserving reconnect and all four displayed authoritative scores (292/623/578/623) verified. 216 snapshots, 21.667-second round. Projector QR successfully decoded; not a physical smartphone/GPU validation. **Technical evidence accepted; reference realism and performance release gate not accepted. Do not extend track based on this preview.**

## Confirmatory shipping benchmark

Three warm paired trials in actual shipping builds on the same cloud SwiftShader at **1286×723** internal, **1920×1080** fullscreen, four independent socket controllers: median **4.14 → 1.69 FPS**, trial-median p95 **605 → 1150 ms**. All three comparisons were slower in the candidate despite alternating run order. In a *separate* cold solo navigation the first default draw was submitted 151.5/192.5 ms after navigation; on the candidate the first observed 1024² shadow-pass proxy measured 33.87 ms by asynchronous GPU query (second 11.10 ms). That does **not** assign the steady-state slowdown to shadow generation: regular-frame shader sampling, scene detail and driver scheduling differ. [Exact measurements and limitations](performance/shipping-paired.json).
