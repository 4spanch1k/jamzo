# Almaty Rush recovery

Accepted game baseline: `a7829811532984aa7580b5b26a1c949d786f4bb8`.
Target: `performance/almaty-v8`. Do not change `develop` or `main`.

## Durable inputs

Eight original generated PNGs are in [art/source/almaty-recovered](art/source/almaty-recovered/manifest.json).
The manifest records their source archive, dimensions and SHA-256. No images were
regenerated. The originals are outside the Vite public directory; ship optimized
derivatives only. The private visual reference is not part of this repository.

## Branch checklist

- [x] `recovery/almaty-skyline`: two skyline layers, fixed world bearing and parallax.
- [x] `recovery/almaty-architecture`: facade, pavement and building/sidewalk grounding.
- [x] `recovery/almaty-vegetation`: foliage, planted scenery and efficient placement.
- [x] `recovery/almaty-vfx`: haze, nitro and accelerator tiles tied to real game state.
- [x] `recovery/almaty-lighting`: color, continuity, light bake and performance.
- [x] `recovery/almaty-qa`: native pairs, exact replay, benchmark and full-lap footage.
- [x] Integrate tested changes into `performance/almaty-v8` without touching accepted physics,
  multiplayer, vehicle geometry or the two repaired road boundaries.

After each meaningful stage, record the reachable remote SHA and test/artifact
links here (or in the branch-specific report). Never count a local-only commit,
concept image, synthetic speed or unmeasured device as a verified deliverable.

## Verified remote checkpoints

| Stage | Durable ref / commit | Status |
| --- | --- | --- |
| Source recovery | [25ed08a](https://github.com/4spanch1k/jamzo/commit/25ed08a5b115f3f19ccfe9296be075a530276e96) | Eight original files, verified in a fresh checkout. |
| First integration + light/VFX | [09011ec](https://github.com/4spanch1k/jamzo/commit/09011ec7650c91b04035e44ea4a72a1c326ef8e5) | 134 tests, production client/server build; first two comparison stages below. |
| Skyline | [e4d5088](https://github.com/4spanch1k/jamzo/commit/e4d5088dc3956848cda59b7e71dce4ee42dfa181) | Both recovered plates, the mountain ridge, grounded tower and reverse-view checks. |
| Architecture | [0b70f82](https://github.com/4spanch1k/jamzo/commit/0b70f82594a8bcf6e7cd9e9ff6a5e2ccaed0f3e3) | Grounded granitic walks, stairs/railings and restored window material. |
| Vegetation | [4c3cd33](https://github.com/4spanch1k/jamzo/commit/4c3cd339c6d7bbb2bd4c6af430e75e0679d938f4) | Textured elms, planter beds, canopy shelters and licensed rigged walkers. |
| Effects | [cf09bc9](https://github.com/4spanch1k/jamzo/commit/cf09bc94f72110f08de58b1f044394f884acae2e) | Three recovered assets; verified nitro, pickup, collision and pad events. |
| Lighting | [a4337da](https://github.com/4spanch1k/jamzo/commit/a4337da092b74669a08ee1859a2f55f516a2549d) | Matched evening road light, warm practicals and native comparisons. |
| Independent QA | [1700041](https://github.com/4spanch1k/jamzo/commit/1700041edb3d682347305cb44e6e71bf39401739) | Baseline and I1/I2 gallery, camera/vehicle pose checks and metadata. |

Git history now preserves the inputs and every component's work. The high-resolution
source PNGs stay outside the client build. Durable component galleries are under
[art/reports](art/reports/); the production package, actual frames, four-checkpoint comparison and measured timing
are summarized in the [final recovery report](art/reports/jamzo-recovery-final/README.md). Use the active review/QA branch for any missing artifacts, not
an assumption that a temporary cloud path will be available after the turn.

## Cinematic overhaul

Frozen production baseline: [9b58b68](https://github.com/4spanch1k/jamzo/commit/9b58b6883d159363a012695b4e3ce337fb38d8cf).
[Baseline transition audit and evidence](art/reports/cinematic/baseline.md).
Six parallel protected work refs: `cinematic/almaty-skyline`,
`cinematic/almaty-architecture`, `cinematic/almaty-lighting`,
`cinematic/almaty-vegetation`, `cinematic/almaty-vfx`, `cinematic/almaty-qa`.
The preceding recovery build's independent rerun passed all three browser
scenarios, including decoded projector QR, four touch clients, reconnect with
the original ID and four server scores.

[I1 integrated checkpoint](https://github.com/4spanch1k/jamzo/commit/77f158487abdd0f9a543b47ca666e83aaaa475d6).
[I3 runtime checkpoint](https://github.com/4spanch1k/jamzo/commit/0fae8099ecfc0c561f825648cf1b97e527b4009f)
contains the assembled cinematic changes and a verified close-camera lamp
fix found during the inspection of all nine requested lap stations.
[Cinematic report, screenshots, and basic production verification](art/reports/cinematic/README.md).

## Gameplay v2

Working branch: `feature/almaty-gameplay-v2`. Its confirmed starting point is
[8c24e5b on develop](https://github.com/4spanch1k/jamzo/commit/8c24e5b7dc8e3da620fb8e59398d63f92c787b39),
the already integrated cinematic build. Its
[independent audit](https://github.com/4spanch1k/jamzo/blob/2d4efd8cf4da480fd2faf097bbbaeb9b8dae9028/art/reports/cinematic-qa/results.md)
supersedes the preliminary recovery QA. Hardware performance is unverified.

Keep `main`, `develop`, and the other four games unchanged during this work.
The original 240 m build remains the short-track comparison point. Validate
steering and barrier behavior there before integrating the expanded loop.

### Short-track gate

The first gameplay checkpoint retains the 240 m route. The old steering
integrator could move briefly in the previous direction after a reversal,
and the 12-tick vote bucket coalesced taps even for a single controller.
The old barricade handler damped every hit toward 13 m/s and ended the
run after the third hit. The checkpoint keeps track-left coordinates,
stops opposite lateral drift on reversal, handles single-driver taps as
they arrive, and retains one vote per person per window for larger crews.
An authoritative barricade hit is counted once, cuts current speed by 35%,
and recovers over 1.8 s rather than eliminating the car. At this gate,
`pnpm check` passed 155 tests across 40 files and built client and server.

### Expanded-route integration

The tested runtime is [93f09de](https://github.com/4spanch1k/jamzo/commit/93f09de6f5a0f72aadf15cd13edad0122f79181a).
The branch integrates steering, contact, 1054 m spline and shaped road deck,
minimaps, camera, and audio. Three laps and reconnect were verified with four
independent Chromium controllers. The [gameplay report](art/reports/gameplay-v2/README.md)
links staged commits and separates software timing from Mac hardware.

## Vehicle Dynamics & Driving Feel v3

Frozen baseline: [Gameplay V2 in develop](https://github.com/4spanch1k/jamzo/commit/7bf748ada130b04548b3096d4a80590b1bdfb488).
Integration: `feature/almaty-physics-v3`. Keep `main`, `develop`, the four
other games and Almaty's 1054 m layout unchanged.

| Workstream | Protected working branch | Acceptance before integration |
| --- | --- | --- |
| Vehicle dynamics | `feature/almaty-physics-v3-dynamics` | Fixed-step authority, responsive reversal, no drift or regression of lane/nitro/crash rules |
| Suspension | `feature/almaty-physics-v3-suspension` | Four road-relative wheel contacts and bounded, damped weight transfer |
| Camera | `feature/almaty-physics-v3-camera` | No snap on reversals or corner entry, legible projector group and stable horizon |
| Mountain panorama | `feature/almaty-physics-v3-panorama` | Correct ridge aspect and continuity on the full route with the original plates |
| Driving feedback | `feature/almaty-physics-v3-feedback` | Physics-linked feedback, no fictitious contacts or always-on haptics |
| Independent QA | `feature/almaty-physics-v3-qa` | Matched V2/V3 replays, actual browser and controller coverage, separated software/hardware metrics |

No V3 runtime is passed at this checkpoint. Publish branch checkpoints after
tests, retain the two tuning iterations' comparison evidence, and record
actual renderer, drawing buffer and timing with each performance claim.

### Integrated V3 checkpoints

- [Iteration 1](https://github.com/4spanch1k/jamzo/commit/63d555950453b10ca0a6ca6a21419d153bc2960e):
  189 tests, authoritative driving at 15/30/60/120 Hz, first uncut live lap.
- [Iteration 2](https://github.com/4spanch1k/jamzo/commit/16656d7ea0357c9f3668938008fbe5751c7e3516):
  191 tests, actual road contact and four-corner load tuning, camera damping,
  first projection-corrected Alatau atlas. Its opening shot was found to clip
  mountain peaks; the final camera and panorama checks supersede it.
- [Dynamics tuning](https://github.com/4spanch1k/jamzo/commit/f37a36a35ab31cc3e046e011f678ca68dd2d53fb):
  no yaw buildup when the adjacent lane is blocked and shorter excess slip.
- [Suspension tests](https://github.com/4spanch1k/jamzo/commit/8df96f6086dbedf0f43c724ff6a85d01d094eaa2):
  ray-checked tyre contact on the real surface and full-lap weight-transfer results.
- [Camera and gantry](https://github.com/4spanch1k/jamzo/commit/6d4902b3026d03b8f900a95c0151f8d27747c595):
  camera feedback corrections and protection against the finish beam entering the lens.
- [Driving feedback](https://github.com/4spanch1k/jamzo/commit/17c04566bb1d82647278d28ee8f161c973d5f1bd):
  real-room opted-in haptics and verified synthesized engine and tyre audio.
- [Independent first sweep](https://github.com/4spanch1k/jamzo/commit/b4b1502e9a12abd650da12de577fbc73d5a93e78):
  short/long SwiftShader baseline and V2/I1 network and handling diagnostics.

[Physics V3 release evidence](art/reports/physics-v3/README.md).


## Almaty Rush V5 — Contact Racing, Vehicles, VFX & Professional HUD

Baseline: `b50043aa2fdedefe8dec65068d5b13caf2169385` includes Steering V4 `d29bfded8fb4873b18f41ea54d4430e4599cd654` and HUD Neon. Verified `develop` remains `8223ba574e3bc2dd247d85a3345225ee957c0486` and `main` remains `b7fcac0c9b7c8e3b39ddc7b9b94ae925d6b5e6c9`. No deployment or changes to the other games. Integration: `feature/almaty-v5`.

| Workstream | Branch | State |
| --- | --- | --- |
| Contact authority | feature/almaty-v5-contact | in progress |
| Four vehicles | feature/almaty-v5-vehicles | in progress |
| Neon and particles | feature/almaty-v5-vfx | in progress |
| Professional HUD | feature/almaty-v5-hud | in progress |
| Drift and drive feel | feature/almaty-v5-feel | in progress |
| Independent QA | feature/almaty-v5-qa | baseline checks |

Preserve the existing 1054 m layout, three laps, mobile controls and race authority. Checkpoint after each completed integration; only verified commits are integrated. V5 acceptance not yet performed; hardware FPS unknown.

### Integration iteration 1 (work in progress)

- Authoritative start, 3-second held grid and 120-second racing timer: `4cfc6b9ceb7c8805431ba1ca5588eeca310f0ccd` (198 tests).
- Drift + initial replay/1440p: `d81ff84a4260e1d9dd2080ceb401b9e8626e39c3` (201 tests).
- VFX: `cdea30172b02fef2292fd6dff8a2ef3543babe34` (203 tests).
- SAT contact physics merged with drift: `e8acf274579d54729f6049ce0c78f03f2418daa1` (208 tests).
- Four vehicle models and distinct audio: `9573423f8257b3c1db58cf3e09c22c8c4d3d016a` (211 tests, client/server built). Vehicles/HUD/contact polish and browser verification remain unfinished; this is NOT final acceptance.
- Baseline independent 197 tests and 1000/1000 lane commands: `900e33d3b4b8d49e9f429002c8502df562f8bdaa` in QA branch. The software benchmark is not hardware FPS.

### Integration iteration 2 — candidate for final acceptance

Runtime `f0b36b244a99b253a62889c92126acb126de85a6`, tree `ef1a0c37dd146370eef5173bfcc94ad98bacff60`: 218 tests across 53 files; normal and opt-in benchmark builds, typecheck and baseline-only 5 lint warnings/13 infos. Contact tuning, four polished bodies/podium assets, finalized professional HUD, team audio and drift integrated. All six branches published and checked. User-facing final media and independent full-room/network/paired benchmark gates remain in progress. No deployment or merge to develop/main.

| Workstream | Integrated verified commit |
| --- | --- |
| Contact | `976f79631cc1b31cbe7a29ed0e91fa26f1a30e3e` |
| Vehicles | `1e749a4502214140aca3eb567f038b0e323e9320` |
| VFX | `a6ca105c406410d3011411188e71a07a3b534044` |
| HUD | `cd4fd39d7a2623485adaba5b802ab175eec1d812` |
| Driving feel | `de10dbb91a2191a3dc043c6ad212e5f327a1fcd5` |
| QA | `43a5514dff1d92982cd06d9dcc45939db15aedcb` (runtime-independent diagnostic follow-up `b73b9a3063decf2b911a9b75f47e560de8dd46dc` pending final results) |

### Recovery after agent preview limit, 22 Dec

All implementation branches and portable production build were already preserved. Recovery merged post-implementation contact license + four-phone/stock authority evidence (`ee89f6d`), 76-frame 640×360 model inspection of drift (`2564c4a`, I1 scene, not real-time FPS), and deterministic/CPU/tape QA (`4327655`) into `126bd20e77da28fea8a6e6fe38ef8d513494d4d8`. Only QA scripts, evidence and SAT license notice changed since the tested runtime. Temporary cloud directories from the first pass disappeared; the portable archive and GitHub work survived. The missing wall-clock lap, visible contact clips and independent raw render benchmark/QR final gate are resumed from the tested f0b36b2 runtime. Hardware FPS remains unverified. Do not deploy or merge into develop/main without Aspan's separate authorization.
## Contact proof recovery (V5 final runtime f0b36b2)

The exact V5 production server authority and browser renderer were recovered from the portable archive (SHA256 1c3c5c0b85a57f35eaa5ff6e39d40be20007c2a1c192bcd1562fd743de4cdfe3). The isolated capture adapter and first visually verified nonblank four-car frame are in art/reports/almaty-v5/contact/visual. Controlled replay is not a live session or a frame-rate measurement. Main, develop and integration branches were not moved.

Contact/VFX proof complete for f0b36b2: 84 real 704×396 browser rasters (three 27-pose collision runs; three all-team nitro poses), raw bytes and metadata in art/reports/almaty-v5/contact/visual. Three 5.0s controlled slow-motion MP4s decoded end to end and delivered separately. Side-envelope mismatch found and measured (0.63–0.67m on diagonal entry); independent refinement belongs in a separately retested candidate. Source capture checkpoint ede3b5498795ba6a5d0cfc9b315772b60c29d340 and initial archives/measurement cfff3ff18948ee7c7d68bf26db589f33ab7114d4 were remote-verified.
### Almaty V5: fitted common contact hull
Remote runtime `8ae86d705f358016f36365b2933c430e1765e524` on `feature/almaty-v5-hull-fit`, based on `f0b36b2`. The four hero bodies use one measured 12-vertex authoritative outline. 219 tests and production builds passed; independent stock and crowded drive replays completed. [Signed mesh-clearance results, costs and commands](art/reports/almaty-v5/hull/README.md). Remaining: review actual final collision footage; hardware FPS is not established by CPU-only contact tests.

Matched 12-frame side proof for the separately verified candidate 8ae86d7 is in art/reports/almaty-v5/contact/visual/hull-comparison; changed physics was not applied on this evidence branch. Full-frame source bytes and timestamps retained; the matched 3D capture shows the early visible side gap reduced. Previous proof checkpoint: 6da237225247996dd2ee5179006e98dba279f6b4.

### Final V5 acceptance and package — 22 Dec

The integrated calibrated runtime is `e34cc49903c78cd14286c00a770d84f29d462176`. Root independently passed 219 tests/53 files and both normal builds; all four QR browser controllers passed the authoritative three-lap retest against the identical hull-bearing runtime `8ae86d7` (103.333 s, 3162 m each, same-ID resume). Paired contact footage, raw benchmark and room proof are durable. Final ZIP SHA256 2d473c26c80853c9857897ef993917acc7453b7a4e1808e6dadc85af2d2da82a checked after fresh extraction on Node 22/24. The full lap and original three contact clips are from f0b36b2, with a distinct matched hull comparison for 8ae86d7. [Final report and remaining hardware/broad E2E limitations](art/reports/almaty-v5/README.md). Do not alter main/develop or deploy without a separate approval.

### Almaty Rush V6 — 23 Dec 2026 (integration started)

Remote base: `9d4c1fda93e56b5be5baa275ed9c25f8eb0e4c33` (final integrated V5). Main remains `b7fcac0c9b7c8e3b39ddc7b9b94ae925d6b5e6c9`; develop remains `8223ba574e3bc2dd247d85a3345225ee957c0486`. The V6 target is `feature/almaty-v6` only. Six independent implementation/QA streams: `feature/almaty-v6-contact`, `feature/almaty-v6-control`, `feature/almaty-v6-bots`, `feature/almaty-v6-nitro`, `feature/almaty-v6-feedback`, `feature/almaty-v6-qa`.

Requirements: low restitution, angular and frictional contact impulses, physical control recovery, fair AI opponents and individual turbo, contact/VFX/audio/HUD, diagnostics and at least 1000 deterministic contact scenarios, matched browser clips/benchmarks, production build. No completion, new runtime tests or hardware FPS claimed yet; checkpoint only. Publish each independently checked stage, then integrate and re-test. No other games, main/develop or deployment changes.

### V6 integration stage 1 — 23 Dec

Integrated initial bots `4b7eb8fc4d56c7ec7b637829a8555f4a153056d4`, collision feedback `ceea7bc02f06497aece3f7e2081b4b201548657a`, nitro `f1dfee39b0b076a39ae93ce93764961d791f1eaa`. Merged shared scene/audio preserving per-car boost and actual contact impulse feedback. Root typecheck and 227 tests/55 files passed; production build pending at this checkpoint. This is not the V6 physics candidate: contact solver and control tuning, follow-up VFX and independent acceptance remain in progress. Baseline fixed-step 219 tests passed; independent baseline 1280 scenarios showed median straight rear rebound 18.8% and boosted 51.8%. No hardware FPS or final delivery claimed.

Stage 1 follow-up included bots evidence `82b03a1`, feedback readability/accessibility `e5f58a4`, pooled wake `149f8d7` and independent baseline auditor `9c7c1ae`. Root `pnpm check` passed (235 tests, 57 files; client/server builds); one new non-null warning in nitro tests pending agent's already requested fix (6 warnings / 13 infos). Physics and final validation remain in progress.

### V6 runtime candidate — 23 Dec

Final contact implementation `ef6a8b19b1ac84ea388ed38f73f2effbabc7adc6`; control `45ae938279575c913bbde49c532ccc3987b501a3`; diagnostic QA `46df8313a9283d40842e3409f8a287795bea1ce2`; nitro lint `1968299a149fb5d3479f6f6d3fbc120aff2b7a43`; feedback proof `29c4f2e7f439ba64412f38842deb9dde59f095f2`. Shared chassis dimensions/inertia and corrected QA fixture: both opponents have the same cruise target, so a clean pass tests earned turbo before the next barrier instead of an artificial speed advantage. Runtime tree unchanged from local `ede463c7` except regression test and documentation. Root complete `pnpm check`: 251/251 tests, 59 files, baseline 5 warnings/13 infos, typecheck and both production builds passed. Independent 1280-case audit, 1000 energy cases and final paired control sweeps have passed; browser recordings/QR/long-run and final measured benchmark still underway. No main/develop or deployment modifications.

### V6 final acceptance — 23 Dec

Verified runtime and ZIP `0dbbc004ce7d7e5b149923c6cb1d26415409ea8b`. Six specialists' remote evidence branches merged; final independent QA `3869b813db7bf124f81cd627a509fea553924686` is reproducible. 251 tests/59 files, 1280 actual contact cases and separate 1000-case solver energy audit, two QR room E2E passes, 4 clients/3 laps/103.333 s/reconnect, 24/24 latency-injected touch commands, full browser solo recording and four controlled contact clips delivered. Render benchmark SwiftShader 720p median 1.18→1.18 FPS, 1080p 0.69→0.65; not Mac hardware FPS. Package SHA-256 `5d8baee4e6ed11790f5d21b15e9ef66295a1e03fc7eb994eb92e5eb19796ca8a`; fresh extraction and server launch checked. [Integrated report](art/reports/almaty-v6/README.md). Main/develop unchanged; full broad E2E and physical Mac/phone validation remain separate limitations. Owner received ZIP, true wall-clock race and labelled diagnostic clips.

## Almaty Rush V7 — Professional audio & fair racing (2026-12-24)

- Baseline `feature/almaty-v6` = `1b1f2acaff2dbbebbb7f269f54d62dba06848689`. V6 runtime and all evidence preserved; V7 integration branch created from this exact tip.
- Protected branches at start: `main` `b7fcac0c9b7c8e3b39ddc7b9b94ae925d6b5e6c9`, `develop` `8223ba574e3bc2dd247d85a3345225ee957c0486`. No deployment. Other games and handling/camera/track unchanged.
- Baseline `pnpm check` passed 251 tests across 59 files, production builds and typecheck; pre-existing 5 warnings/13 infos.
- Specialist branches: `feature/almaty-v7-engine`, `feature/almaty-v7-profiles`, `feature/almaty-v7-sfx`, `feature/almaty-v7-fair`, `feature/almaty-v7-bots`, `feature/almaty-v7-mixer`. Six Astra 6.2 Ultra agents active. Integrate only validated changes.
- Initial audit: same speed penalty already applied server-side, but historical solo render selected barrier response only for blue; gate crossing was center-only at end-of-tick lateral coordinate and barrier VFX lacked per-car authority. Fairness work addresses actual contact and synchronized presentation. Bots review perceived pending lane commands and visibility range. Audio replacement will use verified commercial-use nonmusical recordings.
- Pending: all specialist commits, merge, licenses, 1000+ barrier cases, browser/audio/network acceptance, paired benchmark, actual recorded media and portable production archive.

V7 integrated specialist code, 2026-12-24:
- Opponents: `77b1a1d3f4a24a6f52e24e4d45b3324700e44945`; fair barrier runtime/test/evidence `3007f023676b01b9c02531853afd63e243fea01c`; tuned spatial/profile recordings `82d80d33b959c5d444acbd328bfb7369d5a43600`.
- Recorded engine bank `6086cdef404907786ed0207b5abedcf9232d870a`; mixer and projector-time alignment `4144ecbf4cdee930371e3f659074df3d4bf9145f`; final SFX runtime `deffaeb3b04affab0bbaa3b21822d8792e704434`.
- Per-file `AUDIO_ASSETS.md` and original source manifests verified against all 43 runtime file hashes. No remote audio runtime, no paid dependencies. Retain CC BY/SA attribution and same licenses for adapted individual audio clips.
- Preliminary integrated Chromium tests: full `pnpm check` 267 tests and production builds; five browser cases pass (audio, all-team barriers, QR four touch clients/reconnect/full race, two solo). Final exact runtime QA and portable archive pending; do not conflate previous capture with hardware FPS.

V7 final runtime `8df65008ed2d3a1a7906a544e542c2ccef73c84d` verified exact tree `3c304c2169b8d5e120e7438d6aeacc9423e92ea1`: 275/275 tests, 5/5 actual Chromium production browser cases including decoded QR/four touch users/reconnect and all-team barriers; Linux WebKit/WPE native + production audio passed on mixer branch. The recorded solo full race/sound, A/B clips, four engine WAVs, three bot hits and overtaking clip were delivered. Runtime ZIP 9,115,508 bytes SHA-256 `283b4f5b811fe394de41716c5c32a4c020257d2eb700275ef8cc5a906e022e9f`; fresh extraction 1,045 manifest files checked, real server/join/asset smoke. Six specialist branches verified: engine 6086cdef; profiles 82d80d3; SFX f09c326; fair a1249ca; bots 77b1a1d; mixer d2bd3c5. Final evidence merge is reports and optional bench scripts only, same production code/assets as 8df65008. `art/reports/almaty-v7/README.md` is the final acceptance report; `benchmark/summary.json` paired software measurement (720p 1.319→1.127 FPS, 1080p .729→.867). No hardware or Apple Safari claim. Main/develop retained; no deploy.

## Almaty Rush V7 — Mac frame-time investigation (2026-12-24)

User observed 40–50 FPS on Mac. Freeze V7 at `f4f85cfe6cc56d6fd17345a00f469f4d2cdf0d9d` (runtime `8df65008ed2d3a1a7906a544e542c2ccef73c84d`). Work on `performance/almaty-v7-fps`, preserving V7, develop, main, other games, racing rules and audio assets.

- Separate investigations: `performance/almaty-v7-audio`, `performance/almaty-v7-render`, `performance/almaty-v7-cpu`, `performance/almaty-v7-qa`.
- Baseline production check passed 275 tests; building and packaging a portable archive verified startup and local asset serving.
- Actual Apple M4 hardware (ANGLE Metal, isolated Chromium) initially sustained 60 FPS at 2304×1440 with audio both off and on on the 199–650 m section. This does not reproduce the reported issue in the user's original browser/compositor. Full-lap/native and exact before/after measurement remain required.
- Known control gap: existing adaptive quality responds to >36 ms (under 28 FPS), missing sustained 40–50 FPS. Investigate adaptive response separately from fixed-buffer render optimization. Do not claim a measured pixel-for-pixel speedup from resolution reduction.
- Remote evidence and accepted runtime integration checkpoints will be linked below.
