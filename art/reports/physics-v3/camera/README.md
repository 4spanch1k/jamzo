# Almaty Rush: Physics V3 chase camera

The running Three.js camera uses a critically damped dolly, filtered track-aligned boom, separate pitch and yaw, grade-aware screen composition, fast-bend look-ahead, and a level horizon. Cruise adds up to 3.2 degrees of FOV; nitro adds 6.5 more. Reduced motion suppresses the transient effects. The venue rig gently frames nearby occupied cars; a racer disconnected or half a lap away cannot force a map-wide zoom. Neither rig changes authoritative vehicle coordinates. The tiny recoil is driven by the actual impact clock.

## Verification

* Original 26 camera tests passed after combining the camera with the new bicycle dynamics and high-slip fix (root tree 18e435e), with no sign assertions weakened. Three sector tests passed, including the new gantry-clearance test.
* Steering sweep: from 211 stations every five metres, apply each direction after a 30-tick pre-roll at approximately 30 m/s. Project the actual chassis at 1, 6 and 12 subsequent 60 Hz simulation ticks, including any live obstacle deflection, and compare **absolute screen x** with the frame just before the tap. With V3 physics plus V2 camera, 73/422, 3/422 and 0/422 shifted initially opposite the tap. With V3 physics plus the final camera: **7/422, 1/422, 0/422**. Every residual case was already under a real authoritative barricade kick; none occurred on unobstructed road. The largest opposite displacements were 0.87 px, 1.81 px and 0 at an equivalent 1920 px width. A measured counter-shift during an impact isn't control inversion. The game never repositions the car for the shot.
* On a constant 30 m/s, 1,054 m 60 Hz synthetic lap, yaw-acceleration p95 fell from 161.97 to 156.18 deg/s² and peak from 1148.01 to 1105.70 deg/s². Median rose from 21.96 to 22.59; maximum angular speed also rose from 93.52 to 97.71 deg/s. Largest sampled differences between 15 and 120 Hz were 1.36 cm of camera position and 0.05° of yaw. These are camera kinematics, **not renderer FPS**. See [raw values](rig-measurements.json).
* A real production-mode Chromium/SwiftShader web smoke sent ArrowLeft and ArrowRight to the running solo game. The HUD moved lane 2 → 1 → 2 and no uncaught page errors were observed. The hardware MacBook was not available for this test.
* The kick, camera bank, FOV and pan are presentational. The authoritative timing, position, score and reconnect fields were never rewritten to improve a screenshot.

## Finish gantry

The previous overhead beam crossed the chase lens while cars passed the finish/start district. The fix raises the existing lintel and its supporting segments; no additional meshes or dynamic lights. The regression samples nine rays through the lens, at 0.35 m intervals across the problem neighbourhood, at both a settled moving camera and an instantaneous replay cut.

[Matched real browser before/after](finish-clearance.webp). Both halves are 480×270 downscales of 960×540 actual drawing buffers. These are controlled-clock WebGL frames with the same camera/vehicle matrices, 35.667 s, 1082.105 m, FOV and replay; only the gantry dimensions differ. Each: 133 draws, 118,714 triangles, 33 textures, 102 geometries. The dark vertical bar hanging over the track at the center of the left frame is the beam at the near clip. This pair isolates geometry at I3; it does not claim to show moving I4 camera interpolation or imply a hardware frame rate. [Before metadata](before-pose.json) · [After metadata](after-pose.json).

## Code checkpoints

- [1c1e5c4](https://github.com/4spanch1k/jamzo/commit/1c1e5c4e5b9070dcaf6ea5026a934d7464e0e6a2): dolly, independent pitch/yaw, FOV, group framing, tests.
- [e412140](https://github.com/4spanch1k/jamzo/commit/e412140636d1dbebeb05857b7f5b61e136feda78): soft angular lag bound.
- [6d4902b](https://github.com/4spanch1k/jamzo/commit/6d4902b3026d03b8f900a95c0151f8d27747c595): pre-existing near-lens finish obstruction, opening-steer regressions.
- [2405da8](https://github.com/4spanch1k/jamzo/commit/2405da830fa5b2614f990fb293abea4974c37a02): final screen-space stability with integrated V3 physical axle.
