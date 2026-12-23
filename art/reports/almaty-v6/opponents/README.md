# Almaty V6: opponent controls and independent team boost

Scope: opponent branch on V5, not results for an as-yet untested merged build. No matchmaking changes, no speed advantage or rubber-banding. Multiplayer still has only real crews; empty slots do not receive bots.

## What actually changed

V5's solo rivals had fixed target speeds of 27.9/29.2/29.6 m/s; they could choose lanes but never called the human pickup, barrier, boost or lap code. All three now create ordinary racers, enter the same starting grid at the same 16 m/s as the player, and issue steering and boost requests through the same buttons and 60 Hz physics tick. The race ends at the blue driver's finish, so a trailing opponent may legitimately show no finish time.

Policies combine limited forward visibility, reachability of track rewards, relative speed and predicted clearance over 0.7 s. Red attacks gaps and can hold a shoulder in a close contest; yellow balances a charge reserve and rewards; green favours holding a defensible line and waits for more room. An already overlapping or rapidly closing car can veto a lane change regardless of reward. Distinct reaction timing includes seeded, reproducible missed decisions; no engine force or artificial contact is injected by the planner. General design precedent: [Reynolds, Steering Behaviors for Autonomous Characters](https://www.red3d.com/cwr/steer/) (separating steering from locomotion). No copied code or new library.

## Reproduce

- `node --import tsx scripts/gameplay/probe-almaty-opponents.ts`: seeded, fixed-step production physics, inert blue vs contested blue guidance. Output: [replay.json](replay.json). A pass is a change in relative longitudinal ordering; not every ordering change is a sustained overtake. Paid boosts count observed charge decreases, not free pad activations. This is **not** a GPU or rendering FPS benchmark.
- `pnpm exec vitest run games/almaty-rush/src/opponent.test.ts apps/server/tests/almaty-team-nitro.test.ts`: six controller/rule tests plus five independent WebSocket connections to a real local room. Four crew input commands debit exactly the requesting team's charge; the host and all four clients observe four active boosts together. These are software clients, not physical smartphones.
- The two production solo browser E2Es in `apps/web/e2e/rush.e2e.ts` also passed in headless Chromium 158/SwiftShader: lobby → race → keyboard controls, and emulated mobile touch → recoverable impact → finish → restart. Duration 33.9 s; this is a functional browser result, not Mac FPS.
- `pnpm check`: 226 tests at this branch, client/server builds and typecheck pass. For the existing room configuration the constructor now avoids building and dropping three throwaway solo rivals.

| Solo, coasting blue | Paid boosts | Cubes collected | Barrier hits | Finish |
|---|---:|---:|---:|---:|
| Red / aggressive | 23 | 20 | 1 | 87.116 s |
| Yellow / balanced | 19 | 17 | 1 | 88.332 s |
| Green / defensive | 19 | 17 | 1 | 89.264 s |

Blue coasted home fourth at 103.671 s. With the contested input script blue finished third at 91.377 s; all opponent policies passed someone, and red/yellow had solver-recorded physical contacts. The shared unobstructed top target was 43 m/s for everyone; V5 contact impulses can temporarily push actual speed above that (45.71 m/s for red in the contested run). Simulated seconds are not wall-clock performance.
