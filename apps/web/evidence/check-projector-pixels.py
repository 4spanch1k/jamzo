"""Reject single-colour/blank game canvas under a functioning HTML HUD."""
import json
import sys
from math import log2
from PIL import Image, ImageStat

image = Image.open(sys.argv[1]).convert("RGB")
w, h = image.size
# These samples stay away from the score tower, minimap and corner badges.
areas = [(0.38, 0.24, 0.65, 0.45), (0.36, 0.53, 0.61, 0.75)]
stats = []
for bounds in areas:
    crop = image.crop(tuple(round(v * (w if i % 2 == 0 else h)) for i, v in enumerate(bounds)))
    hist = crop.convert("L").histogram()
    n = sum(hist)
    entropy = -sum(k/n*log2(k/n) for k in hist if k)
    rgb_std = ImageStat.Stat(crop).stddev
    stats.append({"bounds": bounds, "lumaBits": round(entropy, 3), "rgbStd": [round(x, 2) for x in rgb_std]})
print(json.dumps({"size": image.size, "regions": stats}))
if not all(r["lumaBits"] > 3 and max(r["rgbStd"]) > 10 for r in stats):
    raise SystemExit("No credible scene detail in the central projector regions; inspect the saved PNG.")
