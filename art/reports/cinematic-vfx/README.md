# Race energy / cinematic pass

A collectible has three different depths: the rotating beveled lens with a
legible symbol, the violet haze behind its opaque face, and a pool on the
road below. Its haze and pool disappear with the authoritative collected ID.
The metal accelerator still uses the recovered artwork. Its perimeter throws
cyan onto the adjacent asphalt and intensifies only while a boosted car
crosses its own lane. The deck strips follow the actual curved, sloping lane.
At close range the light is broken up by the existing asphalt normal tile
at the road's UV coordinates; its existing mip chain filters the grain at
distance. The diagnostic flat material does not fetch this map.

Two crossed jet fins and a broader dry-asphalt return share each car's original
exhaust draw. The four actual team colors have different plume lengths, aperture
spread and cell spacing; only the exhaust root is white-hot. Body optics use the
two nearest existing lamp positions with a softer specular shoulder, not extra
lights or a cubemap update. No global bloom, screen overlay, camera shake,
new asset download or physics/network changes. Kept the measured camera's
smooth nitro FOV change (+6.5° maximum; disabled for reduced motion).

## Iterations

- I: restored frame -> optical spill. The original faces and tiny cubes were
  dim and did not illuminate the lane; the nitro appeared pasted on top of the
  road. Added the one shared depth-tested batch (62 triangles; no render target).
- II: whole-game replay from identical positions. The symbol could still look
  printed and the jet core traveled too far. Added a low-segment beveled casing
  with a darker inset, a contrasting letter and a warm face glint; its position,
  collision and pickup radius are untouched. Shortened the white core and
  deepened the four distinct exhaust colors. Broke up the soft deck glow
  with the existing pavement normals. No additional draw over I.

Use `node apps/web/evidence/recovery-gallery.mjs <out>` after installation.
`CHROMIUM` selects the browser; use `SOFTWARE=1` only for explicit SwiftShader
tests. This is the actual playable renderer with fixed native buffer, controlled
time and real solo controls; no CPU/GPU speed inference from screenshots. The
test build exposes capture controls; the normal production build does not.
`pnpm check` passed 138 tests, typecheck, frontend and server production builds
in both passes. Collection visibility and per-pad intensity are tested against
the projected physical deck. Review the integrated replay, multiplayer and
paired benchmark separately. Real Mac GPU frame rates remain unmeasured.

## Evidence

[Three-iteration crop sheet](vfx-iterations.webp) shows the same native pixels
across baseline/I/II, without synthesized frames. [Retail straight](02-retail-straight.webp)
and [accelerator approach](04-panorama.webp) are uncropped 1920×1080 transcodes
of final browser PNGs. [Comparison JSON](comparison.json) contains each source
PNG's SHA-256, render calls, triangles, camera/state checks and measured texture
inventory. The original baseline gallery was captured at ec09f877; the sole
difference in web source, public assets, gallery and Almaty game versus the
recovered 9b58b688 baseline is one planted-verges test file, not a runtime change.

Limitation: the pickup is a solid arcade crystal with a depth-tested soft halo,
not ray-marched volumetrics or transmissive glass. The asphalt response below
each exhaust is a bounded local approximation, not a reflected or mirrored
scene. The full environment and lighting are reviewed with the other teams'
work; these standalone frames keep the restored city for a controlled A/B.

I completed 13/13 full-HD poses with zero asset/JS/shader-console errors. Seven
II poses were captured with identical displayed distances, native buffer size,
and no logged shader errors. The next Chromium call failed with
`Page.captureScreenshot: Unable to capture screenshot` during shared cloud
load; the final full-lap QA is independent. In the seven directly observed
II frames the measured cost over restored baseline is exactly **one draw** and
**62–254 triangles** depending on the visible reward count. No new map was
created in II; asphalt detail reuses the road's sampler. Blue nitro goes from
a white root to a cyan tail; the pad remains transparent beyond its steel rim.
