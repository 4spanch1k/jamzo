# Almaty Rush V7 — Professional audio design & fair racing

Production runtime [`8df65008`](https://github.com/4spanch1k/jamzo/commit/8df65008ed2d3a1a7906a544e542c2ccef73c84d) on `feature/almaty-v7`, from V6 `1b1f2acaff2dbbebbb7f269f54d62dba06848689`. The owner asked to preserve steering sensitivity, lane changes, camera, route, vehicles, visual design, QR and room behavior. No deployment, no main/develop changes; the other four games' runtime files are unchanged. Steering, boost submission, target-speed and chassis drive functions are byte-identical to V6; contact, drift and vehicle dynamics modules also remain unchanged. Only obstacle processing/telemetry and its presentation are changed in the physical pipeline.

## Fair racing

The V6 solver already applied the same 35% loss to all slots. Its solo renderer only drove blue's barrier suspension and fragments, so other teams could take a penalty without visible feedback. The old center-crossing query also missed certain lateral/nose contacts. V7 sweeps the actual calibrated chassis against the board; all racers now have the same impact event and visible reaction. The weighted barrier stays in place, flexes temporarily and sheds fragments rather than becoming an invisible or inconsistently destroyed object. One penalty per absolute gate index per driver; 35% of contact-resolved speed lost, boost cleared, bounded impulse, 1.8s recovery. Interpolated projector poses and audio use the same timestamp.

- 1,152 verified same-condition contacts (36 absolute gates × 4 teams × 4 speeds × 2 lateral offsets); extra independent 48 repeated-lap entries and six wrapped-traffic decisions. Same-tick two-car, nitro, lateral sweep, no re-hit, recovery and overtaking cases pass. [Barrier details](barriers/README.md), [live authority](barriers/live-authority.json).
- Opponents see finite traffic, wait through perception/input delay, cannot know private lane targets or future pickups, and use the same boost/collision rules. Exact final 32-seed fixed-step sweep: 391 hits (67 red, 138 yellow, 186 green) out of 3,456 gate passages, compared with 122 V6; 89 recovery-window player passes versus 71 V6 (some assisted by boost). Yellow seed 0: 43 → 27.95 m/s at 143 m; blue coasted at 30 m/s and passed 17 ticks later. [Details and reproduction](opponents.md). This is not a desired universal crash percentage or human difficulty study.
- Separate real gameplay red hit 40.48 → 26.31 m/s and blue passed at 6.8 game seconds. [Native contact sheet](barriers/live-overtake-contact-sheet.jpg) and [timecodes](barriers/overtake-proof.json). The clip has eight real images over 4 seconds because the cloud renderer is slow.

## Audio

43 local licensed source cuts (18 engine WAVs, 25 SFX MP3s), no musical content, no new paid packages, no runtime synthesis or streaming service. Blue uses contact-mic turbo-coupe material, red high-rev V12, yellow V8, green distinct turbo recording; these are acoustic source profiles rather than licensed actual game car identities. No measured tachometer recordings, so labeled RPM/load bands are telemetry mappings. Original source/author/license, edit and validated SHA-256 for every shipped sound are in [AUDIO_ASSETS.md](../../../AUDIO_ASSETS.md). CC BY/SA requires preservation of attribution and corresponding license for individual adapted recordings. Source provenance checked; subjective speaker sound to be evaluated on actual venue sound equipment.

- Layered engine with idle/load bands, gear shifts, overrun, air/turbo; distance, panning, moderate Doppler and tunnel/city reflection. [Engine two-pass report and 4 WAV auditions](engine/README.md), [team spatial tests](profiles/README.md).
- Impact/scrape/barrier/tyre, nitro/pad, pickup/start/lap/finish, winner cheer. Weak/hard RMS .04750/.12180 in matching scripted auditions, exact identical output for duplicated shared physical contact ID. [SFX](sfx/README.md).
- Seven-channel persisted mixer: Master + six stems; no automatic activation on fresh browser, gesture unlock, preloads 43 files once, no sources ready idle, 100 identical frames allocate zero voices, peaks below full scale; finish/dispose output and sources zero, restart works. 39 max concurrent sources. Chromium and Linux WebKit/WPE 27.2 native graph and production audio E2E confirmed. Four independent mobile clients had 0 AudioContexts each, shared projector one. [Mixer report](mixer/README.md).
- Actual solo production capture 108.13s / 3 laps / 3162m; 437 compositor images, simultaneous native stereo mix, -7.66 dBFS peak, -28.0 dBFS RMS and no full-scale sample. A/B 15s live previews are separate races, not a perfectly matched replay. 3 independent bot collision clips plus separate overtaking recording, all with genuine game audio and real frames. No overdub, fabricated video frames or accelerated playback. Short low-frame clips reflect the actual cloud limitations, not hardware FPS. [Media hashes](mixer/evidence/final-playback.json), [AI clip timing](mixer/evidence/ai-contact-clips.json).

## Performance

Diagnostic render-only benchmark (audio not unlocked), frozen V6 full-lap pose tape, fingerprint `1b73af4d`, fixed actual drawingBuffer, same Chromium 158 SwiftShader; 3 repetitions × 4 measured poses after 2 warmups per resolution. Separate sequential runs on a shared cloud. Numbers are median trial means/rates; the sample is short and noisily software-rendered. Changes cannot be inferred as a reliable hardware FPS regression or improvement.

| Resolution | V6 FPS | V7 FPS | V6 / V7 mean ms | V6 / V7 CPU ms | V6 / V7 GPU query ms | Draw calls | Triangles V6 / V7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280×720 | 1.319 | 1.127 | 758.175 / 887.450 | 8.35 / 8.50 | 644.257 / 757.809 | 120 / 120 | 103848 / 103856 |
| 1920×1080 | .729 | .867 | 1371.725 / 1153.675 | 10.40 / 7.00 | 1179.351 / 1022.751 | 120 / 120 | 103848 / 103856 |

[Raw baseline](benchmark/v6.json), [final](benchmark/v7.json), [paired summary, p95/p99 and individual trials](benchmark/summary.json), [fixed tape](benchmark/pose-tape.json). GPU query measures SwiftShader implementation, not actual GPU. The new permanent flexible barricade remains batched. Use `pnpm benchmark:almaty` on hardware-accelerated MacBook to establish native FPS. Repeat with audio enabled using the actual playtest if assessing audio's effect on live frame timing.

## Build & verification

`pnpm check`: 275/275 tests across 64 files, TypeScript and web/server production builds, lint passed (5 pre-existing warnings, 13 pre-existing infos, plus one harmless new optional-chain style warning; no errors). Root compared V6 with exact final code to protect the steering and existing non-racing games. Exact runtime Chromium production browser gate: **5/5** passed (audio gesture/mute/setup, four-team barrier authority, decoded QR/four separate touch controllers/reconnect/full 3 laps, keyboard solo, touch solo/recovery/replay), in addition to the prior integrated candidate’s independent 5/5 run. [Final browser gate log](final-browser-gate.txt). The portable ZIP is 9,115,508 bytes, SHA-256 `283b4f5b811fe394de41716c5c32a4c020257d2eb700275ef8cc5a906e022e9f`; fresh extracted 1,045 files verified, Node 24.24.0 Linux smoke, independently joined two polling clients, exact served sample bytes. [Portable evidence](portable-verification.json). Node 22+ required, not re-tested in this revision. Run `node apps/server/dist/index.js`, then `http://localhost:3001/rush`; host `http://localhost:3001/`. For phones on same LAN, create the room using the Mac IP instead of localhost.

Physical MacBook/phone, Apple Safari, real event PA and hardware performance not certified; Linux WebKit is not macOS Safari. All-repository unit suite ran but unrelated game browser rounds were outside this V7 acceptance. Do not promote to develop/main without authorization.

## Six GPT-6.2 Astra Ultra agents

| Direction | Verified specialist tip |
| --- | --- |
| Recorded engine banks | [`6086cdef`](https://github.com/4spanch1k/jamzo/commit/6086cdef404907786ed0207b5abedcf9232d870a) |
| Individual team audio profiles | [`82d80d3`](https://github.com/4spanch1k/jamzo/commit/82d80d33b959c5d444acbd328bfb7369d5a43600) |
| Recorded SFX + production/listening checks | [`f09c326`](https://github.com/4spanch1k/jamzo/commit/f09c3265a965ff92d80f25b3042e40807cebadc4) |
| Fair barrier CCD and live multi-client evidence | [`a1249ca`](https://github.com/4spanch1k/jamzo/commit/a1249ca469370c4ae5bd099cf67f2a1aeccbb253) |
| Competitive opponents | [`77b1a1d`](https://github.com/4spanch1k/jamzo/commit/77b1a1d3f4a24a6f52e24e4d45b3324700e44945) |
| Mixer, browser QA, capture | [`d2bd3c5`](https://github.com/4spanch1k/jamzo/commit/d2bd3c5439fa5d13252abafd22ac1ee6556dc771) |

Root coordinated interfaces, validated specialist remote trees, integrated the branches and resolved room audio timestamp discrepancy, ran exact production and E2E gates, asset checksum ledger and portable packaging, and delivered real media. All significant source and evidence persisted on GitHub; clips and ZIP retained in the owner's Library.
