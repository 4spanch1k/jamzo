# Almaty V7 / four-vehicle perspective

This pass supplies the acoustic *positions*, per-car profile parameters, V8/V12 field recordings and their reproducible exports. The engine bank and mix controls are separate modules. No physics/steering, visual car model, race camera, networking or other game changed here. No paid dependency, synthesis, song or generated audio was used.

## Field recordings used in the actual engine bank

| Car | Original recordist and source | Change |
|---|---|---|
| Red: high-rev supercar | [enginemusic, Ferrari 340 America V12 in Vermont](https://freesound.org/people/enginemusic/sounds/43483/) | Three tone/load ranges. Keeps the V12 pulse; not a claim that the game's model is the recorded vehicle. |
| Yellow: deep V8 | [Ears68, supercharged hot rod at Summernats](https://freesound.org/people/Ears68/sounds/144454/) | Three tone/load ranges including a rougher lower band. Trackside recording; not an isolated dyno measurement. |
| Blue: turbo coupe / Green: Japanese turbo | Separate recorded base and green banks, owned by the engine pass | This module supplies the mix-space/voicing data, not fabricated makes or cylinder counts. |

Both named authors granted **CC BY 3.0** on the original pages. Credit and license links ship in [CREDITS.txt](../../../../apps/web/public/rush/audio/v7/profiles/CREDITS.txt) and [per-file manifest](../../../../apps/web/public/rush/audio/v7/profiles/licenses.json). All 6 derivative mono WAV files are **local**, 24kHz PCM16, ready for browser decode. They do not stream Freesound. Source RPM was not measured; .14/.53/.88 are artistic normalized band anchors. Split recording dates are historical and unrelated to the game's setting.

## Positioning

We sample the rendered 3D road spline for both vehicles and multiply lane units by the same 4.3m as the scene, so opposing sides, distant switchbacks, elevation and the lap seam work naturally. No rank-based panning. Horizontal side with a near-field floor determines pan; inverse-shaped distance controls gain and a two-pole low-pass; relative radial velocity supplies bounded Doppler. The focused vehicle is centered and fixed-pitch (Doppler = 1). Solo emphasizes one's own car. Event mode admits more nearby rivals with a narrower stereo spread so off-center seats still hear them.

Two shared, damped delay taps (26ms urban / 76ms tunnel) carry finite early reflections, not an expensive convolution. They project only from non-muted vehicle voices, follow existing portal fades, and do not leak an enclosed source into an open listener. No full geometry ray-trace for occlusion; actual hall speakers and device transfer functions were not measured.

## Two measured tuning cycles

Both captures use Chromium 158.0.8127.0, actual recorded conversions, production spatial nodes and a 24 kHz stereo OfflineAudioContext. They are **component checks**, not a game capture, physical speaker measurement or FPS benchmark. Iterate with `CHROME_BIN=/path/to/chromium node scripts/almaty-audio/profile-probe.mjs` from the repository root (or omit CHROME_BIN for Playwright's installed Chromium).

| Measurement | Iteration 1 | Iteration 2 |
|---|---:|---:|
| Worst absolute loop boundary step across 6 recordings | 0.11237 (flagged) | 0.00241 FS |
| Left/right RMS ratio, close vehicle on left, solo | 7.02 | 4.31 |
| Same, shared event mode | 7.02 | 3.44 |
| Near opponent (4.30m) vs own, solo | −10.48dB | −10.48dB |
| Distant opponent (53.28m) vs own, solo | −22.88dB | −22.85dB |

Iteration 1 established the acoustic graph and real recordings. It found the yellow low loop began at a steep part of the waveform and the event panning pulled too far toward one speaker. Iteration 2 moved PCM start points to quiet continuous crossings (after correlated closure; no added material), and narrowed the side image, especially for audience mode, without increasing rival gain. The independent asset+node check now passes. Raw measurements: [1](iteration-1.json), [2](iteration-2.json). Unit coverage checks every 12.3m round the circuit plus wrapped opponents, tunnel separation, focused dominance, distance roll-off, and opposite bounded Doppler for approach/recession.
