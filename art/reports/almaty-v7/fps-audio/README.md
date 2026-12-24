# Almaty V7: Web Audio frame cost

On every advancing audio update V7 used to cancel and re-submit targets for 5 engine-space and 8 effect gain/pan parameters per car, even when unchanged. For four cars those paths alone made 104 native calls per update. They have no future automation to cancel. The fix submits only changes in the native float target or smoothing constant. Engine gain/filter automation uses the same rule. The k-rate playback-rate path and timed SFX safety fades keep their original scheduling; deduplicating pitch too changed the phase of the recorded engine loops in a stereo null test and was rejected. Racing, assets, DSP graph and event detection are unchanged.

## ABBA on the same tape

`CHROMIUM=/path/to/chromium node apps/web/bench/almaty-audio-cost.mjs` compares this checkout to V7 `f4f85cfe` (git object must be available). Production solo simulation drives four real cars for 720 ticks (12 s). Stereo/48 kHz OfflineAudioContext renders the original recordings twice per variant in baseline/candidate/candidate/baseline order. 60 submitted frames warm up JS timing; WebGL is intentionally absent. [Data](replay-cost.json).

- Native `cancelScheduledValues` + `setTargetAtTime`: **113,084 → 52,064 (−54.0%)**. Timing and buffer lengths of all 243 source starts match.
- Sample difference: RMS 2.43×10⁻⁷ vs baseline RMS 0.0501; maximum absolute delta 0.00001142 on ±1 scale. This is an objective waveform comparison, not a listening-panel claim.
- JS mixer submission p50 0.075 ms in both baseline runs; 0.060 ms in both candidate runs. Baseline p95 0.165–0.200 ms vs candidate 0.145–0.185 ms. Small Linux Chromium timings, not total audio-thread time or Mac FPS.
- Real-time lifecycle probe: [43 files fetched once, master mute and disposal silent, restart audible, no voices left](lifecycle.json). The production `/rush` browser E2E exercised trusted unlock, live audio, mute/unmute, closing the sound context and persisted controls. `pnpm check` passed 275/275 before the added targeted scheduling regression; that extra unit test and TypeScript check also passed.

This isolates one avoidable source of main-thread and native control work. Its absolute JS cost alone does not explain sustained 40–50 FPS or establish 60 FPS on a Mac.
