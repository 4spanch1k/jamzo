# Driving feedback (V3)

Only presentation and the Almaty-specific controller UI change. The gameplay server remains authoritative.

- Tyre scrub uses the component of velocity across the body's tyre heading: `abs(sin(slipAngle)) × speed`. Tyre hiss, road contact traces and smoke share this signal. The old telemetry fallback is retained for V2 replays without a heading.
- Marks follow the rear axle including body yaw. Hard reversals can release short, detached wisps (onset about 2.53 m/s of transverse slip, life 0.28 s, at most 3 per car). Settling into a normal lane change should not leave a permanent trail. Four cars use the existing contact atlas/draw; reduced motion suppresses tyre smoke.
- Existing barrier-hit sparks and local contact shadows stay; passing close to a guardrail is not a collision. No fictitious rail impacts or new server collision rules. Grounded wheel rotation/steering, grip angles and suspension belong to the corresponding vehicle modules.
- Opt-in audio uses six gears, wheel radius and final drive for pitch. Hysteresis and a short gain dip distinguish shifts from speed noise. The engine gets a filtered 57 ms first reflection only inside the 562–638 m tunnel (7 m portal crossfades). No new audio contexts, buffers or nodes per video frame.
- Haptics have a separate opt-in on supported mobile browsers. Only a newly accepted own-team boost or hit produces an event pattern. Pressing a command cannot manufacture an impact. Quiet on stale samples, team changes, hidden pages and reduced motion. Unsupported devices retain all controls.

## Verification

- Branch unit suite: 176 tests passed; production web/server build and type-check succeeded. Targeted coverage includes free grip vs slip, link between world-space rear marks and ground, bounded smoke that remains where emitted, reduced motion, RPM shifts with hysteresis, tunnel portals on all three laps and haptic event deduplication.
- Production Chromium 158 via SwiftShader, `/rush?lang=en`: existing Playwright audio test observed Web Audio samples only after opt-in and race start; muting closed the context (20.6 s test). This is digital output verification, not a microphone recording or a listener review.
- Separate production browser room accepted two clients. On a touch-emulated controller with a recorded Vibration API sink, no pulse before opt-in; one 19 ms confirmed nitro pulse, then the server-confirmed first barrier produced [30,18,20], switching off cancelled output (5.0 s). The test uses real room snapshots, not synthetic server inputs. No physical phone/haptic motor was measured.
- GPU timing is not claimed here. The browser audio test had WebGL enabled; the phone haptic test did not need a 3D projector render. Full-V3 captures/performance are tracked by integrated QA.
