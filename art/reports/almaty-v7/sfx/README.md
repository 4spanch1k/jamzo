# V7 recorded race SFX

25 local mono MP3 cuts; no runtime synthesis, remote sound requests or new dependencies. Raw origins, licenses and credit are [here](../../../../apps/web/public/assets/almaty-v7/sfx/CREDITS.md); source and export SHA-256 for each clip are in the adjacent manifest.json. Authoritative pad index and barrier pre-impact speed are passed by the fair-collision module. Each team uses its own SFX path; a shared contact ID plays once. One-shot loudness varies with the impact, a continuing scrape uses a loop, and a reconnect does not replay old events. Only the confirmed winner receives the finish crowd. Midlap and lap-line marshal signals follow the existing course length; no new server checkpoint rule is introduced.

## Two browser auditions and a separate production race

1. The first Chromium **OfflineAudioContext** audition established working decode, a real switch between light polymer hits and higher-energy layered impacts, but a recorded rattle cut contained too much silence, and the heavy transient left less mix headroom. Real decoded signal: weak RMS 0.04966, hard 0.09048; peak 0.67067.
2. Recropped the two independent polymer transients and tumbling section from the real CC0 recording. Lowered the metallic layer so that the barrier reads as plastic instead of car bodywork. Applied cross-team contact-ID dedupe and victory gating. Changed no backend rules. Same exact scripted eight-second audition: weak RMS 0.04750, hard 0.12180 (2.56×), peak 0.55016. Silence did not count as a successful test: one physical contact rendered a 0.28546 peak, and the twin-car render of that same shared event had a maximum sample difference of zero. All 25 MP3s decoded; the 24 kHz test bank used 2,536,380 PCM bytes. Actual playback memory scales with the device sample rate.
3. **Production smoke**, a separate interactive game run in Chromium 158: enabled audio with the game button, started a real solo race, observed actual recorded source starts through a plastic obstacle strike, then muted using the UI. No game inputs, clock, renderer or physics positions were patched. 25/25 local asset requests succeeded, 67 live source starts, no page errors. [Observed events](production-smoke.json). The event log records the first 40 start records and the full unique filename set. This is not a frame-rate test, physical Mac/iOS test, or a complete playthrough.

[Audition MP3](audition.mp3) is **only** the isolated, controlled WebAudio output for impact, nitro, tyre and finish tuning; it is not gameplay footage or the full engine mix. The comparison is [iteration 1](iteration-1.json) / [iteration 2](iteration-2.json). All included samples are credited [here](../../../../apps/web/public/assets/almaty-v7/sfx/CREDITS.md). This edited audition mix is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Replay

From the repository root, with installed workspace dependencies and ffmpeg:
- `pnpm exec vitest run apps/web/src/rush-sfx.test.ts apps/web/src/rush-sound-design.test.ts`
- `CHROMIUM_PATH=/path/to/chromium node art/reports/almaty-v7/sfx/probe.mjs /tmp/rush-sfx`
- Against an actual running, **integrated** V7 production server: `CHROMIUM_PATH=/path/to/chromium node art/reports/almaty-v7/sfx/game-smoke.mjs 'http://127.0.0.1:3001/rush?lang=en' /tmp/game-smoke.json`.
- `prepare-samples.py` is optional source media preparation, not part of the game build.
