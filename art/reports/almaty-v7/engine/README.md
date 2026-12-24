# Almaty V7 — on-load/off-load engine voices

This is a **recorded**, not oscillator-generated, powertrain. Each team has a separate engine: a contact-mic Mini Cooper S (blue), BMW M4 (green), V12 (red) and supercharged V8 (yellow). Do not identify the in-game cars as those makes: these are the acoustic sources. The respective authors did not supply tachometer or isolated dynamometer data. RPM labels and crossovers are listening/telemetry mappings, not measured engine RPM. The transient material is shared; the fundamental recordings are not four pitches of one file.

- Twelve CC0 excerpts, 588,114 bytes of shipped mono PCM WAV including headers: [exact sources, authors, input and output hashes, edit coordinates and licenses](../../../../apps/web/public/rush/audio/v7/engine/licenses.json). Blue and green each crossfade through idle, low, mid and high loops; red and yellow have their own three bands (with lower-rate idle), [attribution and source ledger](../../../../apps/web/public/rush/audio/v7/profiles/licenses.json).
- Local playback only. The player fetches and decodes each recording once per audio context and shares buffers between voices. Fourteen continuously looping nodes across all four cars, at most two non-negligible neighboring bands per car once ramps settle. Up to three short-lived recorded accents per car. Master/venue routing and shared spatial profiles are separate.
- One-shots use a genuine mechanical up/downshift recording, engine intake contact mic, throttle-release overrun and high-passed turbo valve. Engine pitch, band levels and filters follow telemetry, not scripted playback. Spool/release is armed across multiple telemetry updates, not a one-frame crossing test.
- Excerpts are high-passed, downmixed and trimmed. Loop exports use cross-correlated phase alignment and a circular crossfade before level matching; PCM avoids lossy decoder lead-in/padding at boundaries. Original files are not shipped. The reproducible [editing recipe](prepare-recordings.py) takes locally downloaded originals as input.

## Tuning and verification

**Pass one:** actual Chromium decoder at 24 kHz with all 18 local WAV files. Initial idle RMS .0555–.0623 vs .0825–.0938 on boost. The small level difference made a coasting neighbor compete with the foreground motor.

**Pass two:** lowered idle relative to acceleration, an approximately 105-ms upshift torque cut, hysteresis for smoothly fading boost release, stop pending accents when a voice is muted. [Final Chromium measurements](browser-probe.json) and [first pass](pass1.json).

| Team | Final idle RMS | Boost RMS | Peak over audition | Quiet/disposed |
|---|---:|---:|---:|---:|
| Blue | .04222 | .07959 | .26636 | 0 |
| Red | .04208 | .08704 | .41681 | 0 |
| Yellow | .04124 | .08576 | .34977 | 0 |
| Green | .03765 | .07748 | .28899 | 0 |

Four **isolated, offline-rendered engine auditions**, same 4.5 s of deterministic RPM/load/gear telemetry, 24 kHz mono. These are WebAudio engine output, not a microphone or a live capture of a game. Play/compare: [blue](engine-audition-blue.wav), [red](engine-audition-red.wav), [yellow](engine-audition-yellow.wav), [green](engine-audition-green.wav). 0–0.5 s idle; 0.5–1.5 s pull; 1.5 s upshift; 1.75–2.28 s boost/release; 2.9 s throttle lift; 3.25 s quiet, 3.7 s restart, 4.1 s disposal. No music.

To repeat in an integrated checkout with workspace dependencies: `node art/reports/almaty-v7/engine/browser-probe.cjs /tmp/almaty-engine-audition`. Set `CHROMIUM_PATH` if the browser is installed outside Playwright's cache. Checks cover decode, bank cache, actual PCM under acceleration, mute/restart, peak headroom and disposal for all four voices. A single-motor audition is not a loudness calibration for the combined venue mix or an assertion about MacBook speakers; the integrated mixer requires separate validation. Local strict component typecheck and Biome passed.
