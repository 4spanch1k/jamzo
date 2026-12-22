# Full lap — uncut browser output, Almaty Rush V5

Production source: `f0b36b244a99b253a62889c92126acb126de85a6`. All 69 built client files are byte-identical to the standalone ZIP of this revision. This is an ordinary solo /rush run with the UI and keyboard input handlers, not a deterministic replay. It does not establish performance on Mac.

- Real compositor timestamps: 63.29 seconds, 66 captured images, 65 unique image hashes. Longest gap: 9.32 seconds; no interpolation. H.264, 480×270, 63.360000 s; decoded end-to-end with FFmpeg. Silent.
- WebGL renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver); actual drawing buffer(s): 480x270, 321x180. CSS viewport 960×540, DPR 0.5.
- Grid 0 m to lap two; first authoritative solo HUD sample beyond a full lap: 1082.95 m. Last HUD sample in the recording window: 1781.63 m. Renderer sample and HUD update are distinct events; the timestamps in `full-lap.json` allow verification.
- 13 real production key handler dispatches; no captured page errors. FHD/60 FPS is not claimed; texture detail and motion are visibly limited in this software-render capture.
- Full file SHA-256: `3fb5db5ee67669822f08c0fb8c67e6231d951e1f7ef1e26540a93d3950e8619c`.
- The contact sheet shows actual unretouched images. Labels use the last HUD sample at the time of each compositor presentation, not interpolated positions. 7/8 distinct central image crops among selected moments.

The first and last encoded H.264 frames were decoded independently. The lap badge reads **1/3** on frame 0 and **2/3** on the final picture (native pixels, visual inspection and OCR). An earlier attempt was rejected because its final displayed pixels still showed 1/3 despite the DOM advancing.
