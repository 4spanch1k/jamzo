"""Adapt two credited field recordings; this script never synthesizes audio.
Usage: python prepare-team-recordings.py /path/to/downloaded-mp3s /path/to/output
Requires ffmpeg, NumPy and SciPy. Runtime clients need none of them.
"""
import hashlib
import json
from pathlib import Path
from subprocess import check_output
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SOURCE = {
    "red": ("enginemusic", "ferrari340america2.mp3", "https://freesound.org/people/enginemusic/sounds/43483/", "https://cdn.freesound.org/previews/43/43483_462458-hq.mp3", "99613b1bcd85cae1b84e661adcf7807797ef18604ad096d6a6644e008d36589a"),
    "yellow": ("Ears68", "Hot-Rod-V-8-BigSpchg-RoughIdle-RevUps-IdleDR025-30sec.wav", "https://freesound.org/people/Ears68/sounds/144454/", "https://cdn.freesound.org/previews/144/144454_2214631-hq.mp3", "99fa7f74960e3ab18c87d218565794e70e425dfb40a1879ce20fe8d4c77dd136"),
}
# Event-free stable/cruise/loaded sections. Anchors are ARTISTIC normalized
# throttle bands; the original authors did not publish source tach telemetry.
CUTS = {
    "red": [(8.28, 9.45), (3.17, 4.04), (1.40, 1.91)],
    "yellow": [(6.92, 8.23), (20.71, 21.84), (14.64, 15.57)],
}
def sha(data):
    return hashlib.sha256(data).hexdigest()

def main(source, out):
    rate = 24000
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for team, (author, title, page, preview, digest) in SOURCE.items():
        mp3 = source / (team + ".mp3")
        if sha(mp3.read_bytes()) != digest:
            raise ValueError("Source version mismatch: " + str(mp3))
        raw = check_output(["ffmpeg", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"], stderr=-1)
        pcm = np.frombuffer(raw, dtype="<f4")
        pcm = sosfilt(butter(2, 25, btype="highpass", fs=rate, output="sos"), pcm)
        for (start, end), band, anchor in zip(CUTS[team], ("low","mid","high"), (.14,.53,.88)):
            clip = pcm[round(start*rate):round(end*rate)].copy()
            # Match head/tail phase around the overlap; reduce the lurch when
            # revs vary slightly. Both sides contain only sound from this take.
            n = int(.045*rate)
            shift = max(range(0, int(.028*rate), 2), key=lambda k:
                        np.dot(clip[k:k+n], clip[-n:]) /
                        (np.linalg.norm(clip[k:k+n])*np.linalg.norm(clip[-n:])+1e-12))
            clip = clip[shift:]
            t = .5-.5*np.cos(np.linspace(0,np.pi,n))
            clip[-n:] = (1-t)*clip[-n:] + t*clip[:n]
            clip = clip[n:]
            # Rotating the closed ring does not create a new splice: its initial
            # frame now sits at a quiet continuous crossing. This protects one-
            # shot starts, short WebAudio reprimes and loop edit previews too.
            interior = np.arange(1, min(len(clip)//2, int(.11*rate)))
            diffs = np.abs(clip[interior]-clip[interior-1])
            offset = interior[np.argmin(np.abs(clip[interior]) + 2*diffs)]
            clip = np.roll(clip, -offset)
            clip *= min(.145/max(np.sqrt(np.mean(clip**2)),1e-8), .83/max(np.max(np.abs(clip)),1e-8))
            path=out / f"{team}-{band}.wav"
            wavfile.write(path, rate, np.rint(clip*32767).astype("<i2"))
            rows.append(dict(file=path.name, team=team, band=band, normalized_anchor=anchor, samples=len(clip),
                sample_rate=rate, channels=1, source_title=title, author=author, source_page=page,
                source_preview=preview, source_sha256=digest, source_interval_s=[start,end],
                license="CC-BY-3.0", license_url="https://creativecommons.org/licenses/by/3.0/",
                changes="Downmix, resample, high-pass at 25 Hz, trim, correlated wrap crossfade, near-zero rotation and gain-match.",
                sha256=sha(path.read_bytes())))
    (out/"licenses.json").write_text(json.dumps(rows, indent=2)+"\n")
if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
