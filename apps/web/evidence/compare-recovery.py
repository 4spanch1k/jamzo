"""Verify Almaty gallery pose/size/hash alignment and emit real unretouched frame pairs.

Requires Python 3, Pillow; no reference image or generated art is republished.
"""
import argparse, hashlib, json, math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageStat

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("before", type=Path)
p.add_argument("after", type=Path)
p.add_argument("out", type=Path)
a = p.parse_args()
a.out.mkdir(parents=True, exist_ok=True)
sources = [json.loads((d / "gallery.json").read_text()) for d in [a.before, a.after]]
before, after = (s["samples"] for s in sources)
assert set(before) == set(after) and len(before) >= 1, "supply two matching nonempty galleries"
assert not any(s["errors"] for s in sources), "gallery contains failed requests or page errors"
results = {}
for pose in sorted(before):
    rows = [before[pose], after[pose]]
    images = []
    for source, sample in zip([a.before, a.after], rows):
        path = source / (pose + ".png")
        assert hashlib.sha256(path.read_bytes()).hexdigest() == sample["sha256"], str(path)
        img = Image.open(path).convert("RGB")
        assert img.size == (1920,1080) and sample["drawingBuffer"] == list(img.size)
        images.append(img)
    b, n = rows
    for key in ["view", "metres", "seconds", "turbo", "fov", "rivalDistances", "playerX"]:
        assert b[key] == n[key], f"{pose} mismatch in {key}: {b[key]} vs {n[key]}"
    for key in ["cameraWorld", "vehicleWorld"]:
        assert len(b[key]) == len(n[key]) == 16
        assert all(math.isclose(i,j,abs_tol=1e-6,rel_tol=1e-7) for i,j in zip(b[key], n[key])), f"{pose} {key} differs"
    diff=ImageChops.difference(*images)
    results[pose]={"metres":n["metres"],"meanAbsoluteRGBDifference":ImageStat.Stat(diff).mean,
                   "draws":[b["calls"],n["calls"]],"triangles":[b["triangles"],n["triangles"]]}
    if pose.startswith("m") or pose in ["01-grid","03-active-nitro","05-turn","12-architecture","13-reverse-panorama"]:
        canvas=Image.new("RGB",(1920,562),"#121317")
        draw=ImageDraw.Draw(canvas)
        for i,(label,img) in enumerate(zip(["BEFORE","AFTER"],images)):
            canvas.paste(img.resize((960,540),Image.Resampling.LANCZOS),(960*i,22));draw.text((10+960*i,5),f"{label}   {pose}   {n['metres']:.3f} m", fill="white")
        canvas.save(a.out/(pose+"-pair.jpg"),quality=90,subsampling=0)
# Same original camera eye, rotated 180° horizontally in the diagnostic view.
# This central region is above buildings and outside the gameplay UI in baseline.
box=(420,120,1420,310)
for label, directory in [("before",a.before),("after",a.after)]:
    if "04-panorama" not in before or "13-reverse-panorama" not in before:
        continue
    views=[Image.open(directory/(n+".png")).convert("RGB").crop(box) for n in ["04-panorama","13-reverse-panorama"]]
    results[label+"ReverseSkyROI"]={"bounds":box,"meanAbsoluteRGBDifference":ImageStat.Stat(ImageChops.difference(*views)).mean}
(a.out/"match.json").write_text(json.dumps({"matchedPoses":len(before),"revisions":[s["revision"] for s in sources],"notes":"Image differences are not a quality score. All camera, hero and rival poses checked before comparing pixels.","results":results},indent=2))
print(f"{len(before)} camera/vehicle poses and original native PNG hashes matched.")
