"""Edit licensed recorded effects; never synthesizes audio. Usage: python prepare-samples.py SOURCE_DIR OUTPUT_DIR.
SOURCE_DIR contains stk-raw/*.ogg; stunt and ad folders from sparse clones listed in CREDITS.md.
Needs numpy and ffmpeg with libmp3lame. No network, randomness, or game build dependency."""
import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np

source, target = map(pathlib.Path, sys.argv[1:])
target.mkdir(parents=True, exist_ok=True)
stk = "stk-raw/"
stunt = "stunt/data/sounds/crash/"
ad = "ad/binaries/data/mods/public/audio/ambient/weather/"
# name, source, cut start, seconds, highpass Hz, lowpass Hz, intended RMS, loop
clips = [
    ("body-a", stunt+"02.wav", 0, .31, 37, 7500, .18, False),
    ("body-b", stunt+"03.wav", 0, .34, 40, 7900, .18, False),
    ("body-c", stunt+"04.wav", 0, .27, 36, 8000, .18, False),
    ("barrier-a", stk+"crash.ogg", 0, .36, 33, 9500, .24, False),
    ("barrier-b", stk+"crash2.ogg", 0, .24, 38, 9300, .24, False),
    ("barrier-c", stk+"crash3.ogg", 0, .26, 34, 9800, .24, False),
    ("plastic-a", "plastic-tube.wav", .038, .31, 38, 7200, .20, False),
    ("plastic-b", "plastic-tube.wav", .833, .31, 49, 8200, .20, False),
    ("rattle", "plastic-tube.wav", .146, .23, 195, 7700, .15, False),
    ("rail-hit", stk+"metal_clang.ogg", 3.15, .22, 440, 7400, .19, False),
    ("nitro-bed", stk+"nitro.ogg", 1.0, 2.7, 130, 4500, .18, True),
    ("nitro-tail", stk+"nitro.ogg", 6.5, .54, 120, 4900, .15, False),
    ("scrape", stunt+"scrap.wav", .12, 1.83, 200, 3500, .17, True),
    ("rail", stunt+"screech.wav", .4, 2.54, 495, 6300, .18, True),
    ("tyres", stk+"skid.ogg", 0, 3., 270, 5300, .19, True),
    ("air", ad+"wind_11.ogg", 63, 6.2, 140, 2800, .14, True),
    ("nitro", stk+"nitro.ogg", .04, .84, 80, 6500, .21, False),
    ("pad", stk+"nitro.ogg", 3.56, .45, 380, 7300, .22, False),
    ("pickup", stk+"plopp.ogg", .07, .24, 160, 8200, .19, False),
    ("tick", stk+"pre_start_race.ogg", 0, .20, 220, 6800, .17, False),
    ("go", stk+"start_race.ogg", 0, .54, 165, 7400, .20, False),
    ("checkpoint", stk+"metal_clang.ogg", 3.05, .36, 960, 6800, .15, False),
    ("final-lap", stk+"metal_clang.ogg", 1.69, .65, 510, 7300, .18, False),
    ("finish", stk+"start_race.ogg", 0, .88, 115, 7900, .22, False),
    ("crowd", stk+"gp_end.ogg", .34, 3.2, 145, 6200, .21, False),
]
sr = 44100
report = []
for name, filename, start, seconds, hp, lp, rms, loop in clips:
    src = source / filename
    out = target / (name + ".mp3")
    audio = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(start),
        "-i", str(src), "-t", str(seconds), "-af", f"highpass=f={hp},lowpass=f={lp}",
        "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"]), dtype="<f4").copy()
    if loop:
        # End blends into the original beginning, then resumes at that exact cut.
        n = int(min(.12, seconds / 8) * sr)
        a = np.linspace(0, 1, n)
        audio[-n:] = audio[-n:] * (1-a) + audio[:n] * a
        audio = audio[n:]
    else:
        n = int(min(.025, seconds / 8) * sr)
        audio[-n:] *= np.linspace(1, 0, n)
        audio[:32] *= np.linspace(0, 1, 32)
        if name == "crowd": audio[-sr:] *= np.linspace(1, 0, sr)
    audio *= min(rms / max(1e-6, np.sqrt(np.mean(audio**2))), .84 / max(1e-6, abs(audio).max()))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ac", "1", "-ar", str(sr),
        "-i", "-", "-map_metadata", "-1", "-codec:a", "libmp3lame", "-b:a", "80k",
        "-write_xing", "1", str(out)], input=audio.astype("<f4").tobytes(), check=True)
    report.append(dict(file=out.name, source=filename, source_sha256=hashlib.sha256(src.read_bytes()).hexdigest(),
        exported_sha256=hashlib.sha256(out.read_bytes()).hexdigest(), bytes=out.stat().st_size))
(target / "manifest.json").write_text(json.dumps(report, indent=2) + "\n")
