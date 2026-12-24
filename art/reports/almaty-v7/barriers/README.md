# Almaty Rush V7: barrier authority and visual fairness

## What was wrong in V6

All four solo racers and all active room teams already use the same 60 Hz physics and the same 35% loss. However, the V6 solo renderer supplied a gate contact to particles and suspension **only for slot 0**. A bot could take the actual penalty with neither visible debris nor its impact bump. The rigid board never deflected. On the common screen, V6 consulted a newer server snapshot for FX, while the car was still drawn from a previous interpolated pose. Last, a gate tested only the *centre* crossing a plane against the lateral **end** of the tick, ignoring nose, yaw, sweep and corner clipping.

## V7 contract

- Fixed, weighted barriers are persistent and flexible, not destroyable. Only flakes detach. Bases/cones remain on the road, the board briefly bends then returns, and the next crew can hit it. There is no hidden, client-owned or globally removed obstacle. The decorative cones are not independent colliders.
- Physics sweeps the existing calibrated 12-point chassis against the same 2.35 × 0.52 m board as the renderer. The query includes the motion from previous to resolved position and a conservative bound on the within-tick yaw. Contacts use a common fixed step; a crew takes one penalty per absolute (gate,lap) index. Two cars hitting opposite sides in the same tick both take their own loss.
- A hit takes exactly 35% of the contact-resolved speed, clears active boost without refunding a charge, applies the existing bounded sideways impulse and ramps back to cruise over 1.8s. A speed discrepancy right after contact can reflect another car contact in the same tick, not a team-specific multiplier.
- Hit count, absolute gate, pre-impact speed, simulation timestamp and reaction side are replicated. Rendering uses the relevant car, including solo rivals, and doesn't play the FX or speed step early during interpolation. Offscreen sparks are not independent client collision events. Standing/settling gate parts stay batched with no added draw calls. Controller and host consume the same authority.
- The server records the absolute index of the most recently activated speed pad (including during existing nitro) for sound/event consumers. No client infers it from guessed speed. Steering, AI, car-to-car solver, scoring and track geometry are unchanged.

## Verification

Production build, TypeScript and **257 unit/integration tests** passed on this branch (251 prior + 6 new cases). The directed matrix represents 1,152 hits (36 absolute gates × 4 team slots × 4 speeds × 2 lateral offsets); equality across all four slots and no re-hit while clearing a gate are asserted. Additional tests cover same-tick independent contacts, a lateral within-step crossing where both endpoints miss, a nose corner near-miss, overtaking a penalized car, server views of all four teams, display snapshot ordering, and existing 1.8s recovery. The camera regression's 190 m steering-only scenario now starts in the clear adjacent lane; it previously steered during the centre-lane 189 m barrier's recoil. Its original direction assertion remains, with an additional assertion that the steering fixture did not hit anything.

A real Chromium run of the production build used the venue and four separate touch browser contexts. All five observed identical first hit records. The following speeds are the server's pre-impact readings; exit values follow the verified ×0.65 rule.

| Team | Absolute gate index | Race clock (s) | Entry (m/s) | Exit (m/s) |
|---|---:|---:|---:|---:|
| Blue | 1 | 2.983 | 43.000 | 27.950 |
| Red | 2 | 4.650 | 35.417 | 23.021 |
| Yellow | 1 | 3.233 | 43.000 | 27.950 |
| Green | 2 | 4.900 | 35.417 | 23.021 |

The disconnected green browser returned to the same room/team and read the same subsequent hit (#3, gate 7, 17.483s) as the projector. [Raw observations](./live-authority.json) · [actual 550 × 310 venue canvas](./projector-after-barrier.webp). These were browser clients, not physical phones; the software canvas capture is not an FPS benchmark. A small within-tick yaw bound can conservatively report an extremely close grazing hit; the lateral cone markings remain decorative.

Reproduce: `pnpm check`, then `CAPTURE_PORT=3274 SOFTWARE=1 CHROMIUM=/path/to/chromium pnpm exec playwright test -c apps/web/e2e/native-capture.config.ts almaty-barriers`. This phase used V6 base `1b1f2ac`, remote gameplay commit `a7c0cf04ae2e6998520c539781429bf2fff1c61d`. No deploy or change to other games.
