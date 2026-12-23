# Agent 5: contact feel and spectator feedback

Based on Almaty V5, source commits [ceea7bc](https://github.com/4spanch1k/jamzo/commit/ceea7bc02f06497aece3f7e2081b4b201548657a) and [e5f58a4](https://github.com/4spanch1k/jamzo/commit/e5f58a4066d7e598a906603cb7b2a6c9dffba3a8). No server rules, positions, rankings or inputs are invented by the renderer.

- A hit sends sparks/dust from the physical track-space patch in the reported normal direction. Strength controls count, flight, chips, impact noise and a short chassis/camera bump. Both recipients share one ID; the original burst stays put when the contact patch subsequently moves. A late join receives no invented impact at a later rub location.
- Sliding contact uses the refreshed patch clock and measured tangential slip to draw up to three trailing sparks and smoothly drive separate rail/body friction voices. A zero-slip touch is silent. The impact channel suppresses chatter inside 105 ms; contact audio expires automatically if a snapshot stream stalls. No extra collision detector, free-running synthetic shaking or additional particle draw call. Skids and tyre smoke still use measured cross-tyre slip, not a fake lateral kick.
- Each classified team's nitro badge is driven by its own active boost, not by the followed car. Position changes appear as signed, brief arrows; changing the roster, starting a new race or seeking doesn't fabricate a pass. Venue proof uncovered rows overlapping during animated swaps, fixed by retaining the change indicator while allowing the four names to move atomically.
- Unit coverage includes separated/missing touch samples, strength and slip, anchored impacts versus moving rub, pair deduplication, bounded/reduced-motion particles, and ranking lifecycle. On the source branch: **223 tests / 54 files**, TypeScript and both production builds passed. Baseline lint: 5 warnings / 13 info, no errors.
- [Matched Web Audio PCM](./scrape-audio.json): native Chromium OfflineAudioContext at 24 kHz with identical seeded noise and motor RPM for each isolated synthetic input. Difference from the dry engine: quiet contact 0 RMS; side rub 0.0183; rail rub 0.0606. After decay: 0.000022; second impact within gate vs single impulse: 0.000000002. [Four team engine samples](./audio-voices.json). This is signal testing, not a listening-room rating.
- [Real venue observations](./live-feedback.json) and [native venue screenshot](./venue-race.png). Four independently joined touch-browser clients send official Nitro actions; the host's classified row order, signed changes and active badges are checked against real server snapshots. On the final run all four badges matched active server nitro at 23.233 s; the green/blue +1/−1 change matched room order at 9.350 s. There were zero intersecting row bounds in 43 observed layout samples. The screenshot is an ordinary subsequent live frame, not an event-exact still. [First iteration room observations](./iteration-1-live.json) are retained separately. These checks do not measure physical phone feel or MacBook frame rate.
- The standalone agent branch uses the V5 server for the independent baseline room test; sustained rub/solo competitor boost only activate when the V6 contact and bot producers are present in the integrated build.

### Cross-module physical scrub

[207 consecutive physical touching samples](./real-side-rub.json). Used the production room module, [final contact solver ef6a8b1](https://github.com/4spanch1k/jamzo/commit/ef6a8b19b1ac84ea388ed38f73f2effbabc7adc6) and control fe0c71b with this feedback renderer. From a standard blue/red grid, both crews steer inward once at 8.0 s. Over ticks 616–822 (10.27–13.70 s), relative tangential speed ranged from 0.418 to 3.077 m/s. Both cars report the same contact ID throughout. Of those, 206 frames have a single shared scrape spark; 1 frames dip below the friction threshold and correctly produce neither sparks nor audible rub. Longest uninterrupted active run: 182 frames (>3 s); zero post-onset impact fragments. The [intermediate solver observation](https://github.com/4spanch1k/jamzo/blob/86c1fcf1cb9d47e5cbc530ca443e1f18efa2d30a/art/reports/almaty-v6/feedback/real-side-rub.json) is intentionally not claimed for the final solver. This is a fixed-step room-to-Three.js test with only the GPU atlas loader stubbed, not a gameplay recording or hardware benchmark. Re-run on the **integrated** branch: `pnpm exec tsx apps/web/bench/almaty-v6-side-rub.mjs`.

## Reproduce (from the repo root)

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm start
# In a second shell; point CHROMIUM at a working local Chromium if needed:
HOST_URL=http://127.0.0.1:3001 node apps/web/bench/almaty-v6-feedback.mjs
node apps/web/bench/almaty-v6-scrape.mjs
```

The browser probe accepts `SOFTWARE=1` for a headless SwiftShader environment. It does not disable effects in the game, simulate an FPS, or inject network events.
