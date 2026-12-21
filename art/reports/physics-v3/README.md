# Almaty Rush · Physics V3

[Gameplay V2 comparison baseline](https://github.com/4spanch1k/jamzo/commit/7bf748ada130b04548b3096d4a80590b1bdfb488).
The runtime stays in `feature/almaty-physics-v3`. The 1054 m route, three
laps, mini-map, phone controls, boost, QR and server authority carry over.
No new modes, power-ups, other games or heavy physics engine.

## Iteration 1

[Integrated checkpoint 63d5559](https://github.com/4spanch1k/jamzo/commit/63d555950453b10ca0a6ca6a21419d153bc2960e)
combines the steering rack, lateral inertia, tyre motion telemetry, mesh
contacts, sprung chassis, chase rig and driving feedback. No changes to the
production camera were needed to fix the authority's fixed-tick count.
The V2 solo clock could advance 59 steps at exactly 1 s at one display cadence
and 60 steps at another. V3 counts elapsed steps from the clock origin, then
interpolates only the presentation. The host still accepts server-authoritative
position and does not predict a vehicle's actual position on its own.

`pnpm check` on this combined tree passed 189 tests across 48 files and built
the web client and server. At 30 m/s a full-lane step changed from roughly
0.35 s and 18.9 m/s peak sideways travel in V2 to 0.72 s and about 10 m/s
in V3. The car now turns into its travel direction and unwinds into the lane,
instead of translating a fixed heading. The input target remains immediate;
opposite inputs do not require waiting for the last lane change to finish.

## Verification and performance

See the [independent QA results](qa/README.md) and the
[driving feedback checks](driving-feedback.md). Compare short vs. expanded
track using the same opening ticks and verified 1280×720 buffer. Their camera
fingerprints differ because the track geometry and art differ. Software and
hardware figures are not interchangeable. Capture playback (including
intentionally slowed suspension inspection) is not a performance measurement.

To measure a full lap on a hardware renderer with the existing harness:

```sh
pnpm benchmark:almaty --all-on --through-lap --modes=1080p
```

Verify the renderer and effective buffer in the emitted HTML/JSON. Record
the browser, renderer and power conditions alongside frame times.

## Iteration 2 and integration fixes

The tyre positions now come from the actual rendered road triangles instead of
a roughness function confined to the opening district. Independent per-wheel
ray probes across grades and both seams agreed with the fast lookup to
0.2 mm. V2 patch offsets had a +22.85 mm median in the same lap study.
Full-lap peak sprung roll moved from ±5.67° to approximately ±4.85°, and
peak nose-up on boost from 4.44° to 3.04°.

The same aggressive alternating-input tape spent a continuous 0.33 s
above 12° slip in iteration 1 and 0.17 s after tuning. A blocked adjacent
lane still blocks motion but no longer leaves the chassis permanently yawed
toward the other car. See [dynamics detail](dynamics/README.md).

Camera aim and rail use independent springs; the second pass eased angular
limits and kept camera pan from appearing to reverse the first frame of
lane input. Near the repeat start, a finish-gantry crossbar could enter the
lens on an alternate route height/position. Its clearance regression
is covered by real mesh raycasts, without shrinking the roadway or moving cars.

## Release build

Production candidate: [10c5e84](https://github.com/4spanch1k/jamzo/commit/10c5e846b1f0c9e316548dd0283c55731e97c205).
The independent runtime capture checkout `25f8c9d` has the same game code
and assets; the published tree also carries evidence and capture helpers.
Final `pnpm check`: 194 tests in 48 files, typecheck and both builds.
The release ZIP was unpacked in a clean directory and checked at `/health`,
`/rush` and the Engine.IO polling handshake. Its SHA-256 is
`0dad85236644935dd4c3da423bbaa1d10e77f200589ae4c6150dd581096fe0ac`.

The new skyline uses the original Alatau plate with shared focal scaling on
both axes. A separate art pass lowered it beneath the upper HUD and feathered
the mountain shoulders into the original foothills. The Kok-Tobe tower and
city layers were retained. No new texture fetch or render pass was added;
the compressed ETC2 plate decreased from 1,349,212 to 1,289,480 bytes.

On the first concurrent browser pass, steering and opt-in haptics passed;
the full-room test timed out waiting for four projector markers even though
its immediate diagnostic then saw all four with no page error.
Separate replay and actual controller transport tests passed. Cloud
scheduling and wall-clock captures must not be mistaken for hardware FPS.

### What the benchmark says

In the exclusive V3 full-route pass, the actual 1280×720 render on Chromium
158 SwiftShader ran at **0.582 FPS** across 16 timed positions, p50 1,259 ms,
p95 3,433 ms and p99 4,714 ms. Median 122.5 draw calls and 94,971 triangles;
median JavaScript submit time 10.8 ms, software render query 783.6 ms.
The final measured route point was 1,054.160 m. This was a performance
replay, not a continuous video. JavaScript overhead is small relative to the
software-render time on this machine.

The opening sweep's candidate sample (0.689 FPS, p95 2,969 ms) began during
other diagnostic capture shutdown and the new steering tape ended at
122.6 m versus V2's 136.3 m. It is exploratory, not a demonstrated speedup.
At that V3 sample endpoint Three submitted 166 of 355 allocated meshes and
3,598 instances on 96 materials. Culling already removes geometry; one frame
does not show whether changing batch granularity would help. Keep fidelity
and profile an Apple GPU before optimizing for a number on SwiftShader.
Mac hardware FPS was not measured; the connected machine was read-only.

### Visual evidence

- [Lane change, actual before/after frames](dynamics/matched-lane.jpg).
- [Four-corner suspension](suspension/suspension-pair.jpg).
- [Alatau panoramas at the start](mountains/opening.webp) and
  [around the circuit](mountains/route.webp).
- [Finish-gantry clearance](camera/finish-clearance.webp).
- [Uncut lap timestamp ledger](qa/final-live-lap.json). Actual 480×270
  framebuffer capture, 0–1,058.229 m in 35.78 s, 52 unique source frames,
  maximum gap 2.10 s. Clip excerpts retain original wall timing. No
  interpolation, simulated speedup or edits to hide stalls.
- The suspension inspection is a separate 3× slow-motion export:
  49 consecutive real render samples at a controlled 30 Hz simulation
  cadence, played at 10 FPS. Matched nitro stills differ by 0.67 ms of
  simulation, 17 mm along-track, with the same unexpired nitro time.

### Final QR round

The exclusive production Chromium rerun passed (about 1.8 minutes):
the actual projector QR was decoded, four independent touch browsers
joined and boosted, and a returning player retained the same identity.
All four crews completed three laps; controller scores matched the server.
The venue showed four world markers, and each controller's own minimap
marker and official route position were validated. This was a local WebSocket
suite with emulated touch browsers, not physical phones or venue Wi-Fi.
