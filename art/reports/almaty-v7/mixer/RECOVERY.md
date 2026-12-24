# V7 audio integration & verification

Base: feature/almaty-v6 at 1b1f2ac. No changes to the engine simulation or networking.

* Preserved V6 before any V7 integration: real production Chromium solo, ordinary keyboard input, a simultaneous unprocessed tap of the Web Audio speaker mix and actual CDP output frames. No audio replacement, virtual time, interpolated animation, or claims of Mac hardware FPS. See evidence/v6-before.{json,mp4}; AAC 48kHz, −28.2 dB mean, −13.8 dB peak. Longest presented-frame gap ~3.08 s on software SwiftShader.
* Mixer contract: six stem buses (Engine, Opponents, Collisions, Environment, Nitro, Interface) into Master and an output limiter. Solo and audience scene receive all eligible cars; the mobile controller does not mount the audio graph. Playback banks and engine/SFX artwork are separate agent modules.
* Media procedure: start the checked-out production server and run `CHROMIUM=/path/to/chromium SOFTWARE=1 node apps/web/bench/almaty-v7-live-audio.mjs` against localhost (`HOST_URL`, `OUT` optional; `FULL=1` records through finish). Measurements of Chromium/SwiftShader are not Safari or Mac GPU acceptance.
* Completed runtime remotely: 4144ecbf4cdee930371e3f659074df3d4bf9145f (tree d3406031d64831164df11690793ac292670eb7c8).
* Completed production/browser/fairness verification; see README.md and evidence/final-playback.json. Published separately: V6 before, V7 after, V7 full 3,162 m race, green/red/yellow AI clips; no pending code changes in this branch. Physical MacBook/iPhone/Safari and PA acceptance remain unverified.
