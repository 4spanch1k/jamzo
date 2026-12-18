# Tower placement feedback

The renderer shows the retained roof footprint, not the full width of the slab that just fell. Accepted placements briefly show four surveyor's corner marks. A miss never draws an acceptance mark. Four pairs of planar quads replace a six-by-48-segment torus (16 instead of 576 triangles, one existing draw while visible). Reduced motion suppresses the transient 3D effect as before.

The audience scoreboard distinguishes server-confirmed release (arrow), exact placement (check), trimmed floor (cut slab), and miss (cross). Icons have translated words alongside; a separate ruler shows retained floors relative to the actual round target. Outcomes stay legible for 2.6 seconds unless superseded. Dropping never awards a floor and a miss never increases the ruler. The ruler uses a transform, no per-frame DOM work, and no transition when reduced motion is requested.

## References applied

- [W3C: Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html): a colored accent alone cannot communicate a meaningful distinction. Team names, outcome icons, and localized verbs remain visible independently of hue.
- [Chrome team: high-performance CSS animations](https://web.dev/articles/animations-guide): the only new animated property is transform on a four-card progress indicator, rather than animating layout width on each frame.
- [Three.js: BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html): the octet of corner segments is one static position buffer per existing pulse; material, depth testing, lifetime, size updates and disposal remain on the current scene path.

## Verified in the production game

![Four live towers, two trims, one team dropping and one miss](landing-feedback.jpg)

This is an uncomposited Chromium WebGL host capture while four independent Socket.IO clients repeatedly sent real drop inputs (24 accepted commands). In this frame Blue and Red have six retained floors, Yellow zero, Green two. The same round subsequently reported 6/6/0/2 from the server. A separate reduced-motion run matched all four HUD results and heights against authoritative snapshots, including a miss at zero; all four ruler transition durations were zero. Neither run logged a page error. No sustained-FPS or physical-phone claim is made by these captures. All 49 unit tests, type checking, and both production builds passed. Source of truth for drop physics and scoring was not modified.
