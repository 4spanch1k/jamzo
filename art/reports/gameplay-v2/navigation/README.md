# Navigation pass: the 1,054 m route
These are QA captures of the intermediate production build combining the minimap and the new spline, not the final all-team build or a performance benchmark.

- [Solo, 960 × 600](solo-grid.webp): actual Chromium screenshot of the starting grid; lap/distance HUD and the closed circuit remain separate.
- [Controller, 390 × 844](controller.webp): actual touch-browser screenshot after the test crews stopped. The blue ring marks this phone's team, and the keys above the map cannot be covered by it.
- [Course detail, 864 × 574](course.png): actual solo map SVG extracted from the browser and displayed at reading size; not a native gameplay screenshot. The checkered flag remains outside the opening field.

The independent Playwright run connected a host and four 390 × 844 touch contexts via the JAMZO room. All controllers saw the four server cars and precisely one own marker (blue/red/yellow/green respectively); the venue had the same teams and no own marker. AABB checks confirmed the controller keys and map did not overlap. No page exceptions. No physical phones were used. The pre-grid solo screenshot and controller screenshot predate the small additional outboard start flag.

Geometry verification (Vitest, also run on the expanded spline): test 100 actual positions and headings against the real Three.js curve, verify signed lane offsets and negative start distances, continuity across the line and through three laps, and readable markers when four teams share a point. Markers may use short callouts in a pack; the dot at the foot of each callout is the true projected car position. The display does not write to physics or game state.
