"""Rebuild licensed field-recording edits. Inputs: preview MP3s named in SOURCES, obtained from the license ledger.
Usage: python prepare-recordings.py <source-dir> <output-dir> (requires scipy, numpy and ffmpeg).
No tone, noise or other waveform synthesis is used.
"""
from pathlib import Path
import argparse, hashlib, json, subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

SR = 24000
SOURCES = {
    "mini": ("TheLittleCrow", 669618, 5672786, "Car Engine Contact Recording-Mini Cooper S 2019.wav"),
    "shift": ("TheLittleCrow", 669623, 5672786, "Car Engine Contact Recording-Mini Cooper S 2019_Gear Shift.wav"),
    "m4": ("Andreabarata", 335345, 3157579, "AUDIO M4 WAV.wav"),
    "turbo": ("EwanPenman11", 659544, 13241413, "Turbo Spooling and Blow Off.WAV"),
}
# Automotive RPM anchors describe playback character; the recordists supplied no tachometer.
EDITS = [
    ("blue-idle", "mini", 1.52, 2.74, True, 32),
    ("blue-low", "mini", 8.10, 9.39, True, 32),
    ("blue-mid", "mini", 29.25, 30.92, True, 32),
    ("blue-high", "mini", 67.38, 68.62, True, 32),
    ("green-idle", "m4", 196.70, 198.37, True, 32),
    ("green-low", "m4", 148.98, 150.41, True, 32),
    ("green-mid", "m4", 159.58, 160.71, True, 32),
    ("green-high", "m4", 183.96, 184.63, True, 32),
    ("shift", "shift", 9.17, 9.53, False, 55),
    ("overrun", "m4", 185.50, 186.19, False, 66),
    ("intake", "mini", 66.18, 66.91, False, 650),
    ("turbo", "turbo", 0.50, 1.28, False, 950),
]
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def wrap(raw):
    cross = int(SR*.065)
    head = raw[:cross]
    # Align a matching waveform cycle before dissolving the overlap. The final
    # output wraps from the end of the blended head to the next original sample.
    def corr(pos):
        tail = raw[pos:pos+cross]
        return np.dot(head,tail) / ((np.linalg.norm(head)*np.linalg.norm(tail))+1e-12)
    pos = max(range(len(raw)-cross-int(SR*.043),len(raw)-cross),key=corr)
    k = np.sin(np.linspace(0, np.pi/2,cross))**2
    return np.concatenate([raw[cross:pos], (1-k)*raw[pos:pos+cross]+k*head])

def main(source,output):
    output.mkdir(parents=True, exist_ok=True)
    decoded,ledger = {},[]
    for file,key,start,end,loop,hz in EDITS:
        path=source/(key+".mp3")
        if key not in decoded:
            data=subprocess.check_output(["ffmpeg","-v","error","-i",str(path),"-ar",str(SR),"-ac","1","-f","f32le","-"])
            decoded[key]=np.frombuffer(data,dtype="<f4")
        x = decoded[key][round(start*SR):round(end*SR)]
        x = sosfiltfilt(butter(2,hz,fs=SR,btype="highpass",output="sos"),x)
        if loop:
            x=wrap(x)
        else:
            a,b=round(SR*.012),round(SR*.065)
            x[:a]*=np.linspace(0,1,a); x[-b:]*=np.linspace(1,0,b)
        x*=min(.125/np.sqrt(np.mean(x*x)),.84/max(abs(x)))
        target=output/(file+".wav")
        wavfile.write(target,SR,(np.clip(x,-1,1)*32767).round().astype("<i2"))
        author,id,uid,title=SOURCES[key]
        ledger.append(dict(file=target.name,title=title,author=author,
            page=f"https://freesound.org/people/{author}/sounds/{id}/",
            preview=f"https://cdn.freesound.org/previews/{id//1000}/{id}_{uid}-hq.mp3",
            license="CC0-1.0",licenseUrl="https://creativecommons.org/publicdomain/zero/1.0/",
            input=path.name,inputSHA256=digest(path),sourceRangeSeconds=[start,end],loop=loop,
            changes=f"Downmix; 24kHz; {hz}Hz highpass; "+("phase-aligned circular splice; " if loop else "short edge fades; ")+"level matched; PCM16.",
            samples=len(x),outputSHA256=digest(target)))
    (output/"licenses.json").write_text(json.dumps(ledger,indent=2)+"\n")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("output",type=Path)
    args=p.parse_args();main(args.source,args.output)
