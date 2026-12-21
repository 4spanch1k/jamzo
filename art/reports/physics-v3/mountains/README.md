# Alatau: restoring the photograph's proportions

The 1,054 m circuit exposes more side views than the old route, but the horizon texture, UV geometry and baker at Gameplay V2 (`7bf748a`) were identical to the cinematic pass (`8c24e5b7`). An even earlier build (`dd887e5`) drew the 1600×900 photograph with CSS `cover`: it preserved aspect but stayed on the screen when the car turned. Restoring that CSS would not fix a world-space skyline.

The V2 baker assigned separate horizontal and vertical optical scales. A central source-pixel step covered 83.33°/1600 horizontally but only 29.5°/900 vertically, a **1.59:1 stretch** before lens projection. Near the ends, the same few pixels were spread farther while relief was compressed. The city photograph was also clamped out of bounds there.

V3 reprojects the original photograph using a single 1,440-pixel virtual focal length, square source pixels, and camera heading and elevation. This is an artistic calibration, **not** measured camera EXIF or surveyed geography. The hero ridge stays photographic. Across the sides it gives way to smaller atmospheric shoulders; the original antenna is retained above the rock silhouette. The city and range keep their existing world-anchored 350 m / 3,200 m layers. Optical calibration is limited to the central photograph; terminal foothills remain an artistic reconstruction.

The first correct-aspect calibration (f=1,200) placed the tallest peaks above the viewport and exposed an implausibly steep cut near the tower. The next pass moved the optical datum and changed the focal length to 1,440; a last adjustment continued the true photographed left shoulder onto the flanks and blended the lower terrain into the city rather than into sky. The final opening retains sky around the logo, natural-width peaks and the original tower standing on its own hill.

[Full opening comparison: V2 on top, corrected panorama below](opening.webp) · [Around the route](route.webp) · [Measured capture poses](poses.json)

Checking central rock detail against the **delivered WebP** rather than the input script: after undoing the new projection, bandpass correlation with the original photograph is **0.9889** (V2: **0.0126**). Undoing the legacy warp instead matches V2 at **0.9836** (V3: 0.0360). Measurement uses source x=520–1049, y=185–354, resampled sky atlas luminance, Gaussian difference σ=1.7 and 7 px. Actual unmodified 1600×900 southern, 2172×724 northern and 2172×724 mid-city sources reused; no generated replacement.

Same render pipeline, mesh, material and texture count. Native 4096×1024 ETC2 (13 mips) transfer 1,349,212 → 1,289,480 bytes gzip; WebP 294,552 → 290,910 bytes. These are payload sizes, not measured frame rate or VRAM.

Capture against the opt-in native capture build using `node apps/web/evidence/physics-panorama.mjs LOCAL_CAPTURE_URL OUTPUT_DIR [V2_ASSETS_DIRECTORY]`; the optional baseline folder contains only the old city-horizon KTX and WebP, so all other code, scene, camera and controls match. No inspection hooks ship in the normal build. Sparse stepped shots show real frames and are not performance measurements or continuous sessions.

### Reading the images

The route sheet compares the top 300 pixels of the **full 960×540 in-game frames** on each side; these are not generative images. The opening, hill from the side at 389 m, tunnel approach at 524 m and tunnel exit at 644 m show the east/south shoulders receding naturally without a vertical photo edge. The reverse inspection at 524 m points into the northern city: the mountains are not attached to the screen. Outbound and return views from the avenue still show their own directions. Nearby city volume, vehicles, race state and HUD remain independent of the distant photographic layer. These samples do not guarantee every intermediate game tick or establish the camera's real-world intrinsics.

Both halves at 1,082 m intentionally show an inherited finish-gantry camera obstruction, reproduced with the **unmodified V2 geometry and camera**. This isolates the panorama variable; the fix belongs in the camera branch. Full-frame foreground agreement for all eleven V2/V3 pairs (RGB, y=300..509) is within a mean absolute 0.01 code values / 255. No actual frame rate is implied by controlled-clock screenshots.

[Additional aspect-ratio checks](aspects.webp): the portrait page is 390×844 but embeds a real 390×540 game surface; ultrawide is a genuine 1050×450 game surface. Both passed drawingBuffer/CSS/canvas agreement at DPR 1 and loaded the native compressed atlas without page errors. The two route-specific mip/parallax tests passed. Hardware speed on a MacBook was not measured in this pass.
