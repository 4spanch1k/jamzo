"""Isolate the existing settlement and wooded hill; leave the Alatau and tower in place."""
from pathlib import Path

import numpy as np
from PIL import Image

assets = Path(__file__).resolve().parents[2] / "apps/web/public/rush-art"
photo = Image.open(assets / "almaty-dusk.webp").convert("RGBA")
w, h = photo.size
assert (w, h) == (1600, 900)

# Trace the inhabited foothills rather than the mountains. Follow the tree line
# *under* the TV tower: lifting the whole photograph would produce a second mast.
crest = [(0,462),(55,458),(130,461),(218,446),(350,451),(505,442),
         (620,437),(700,433),(785,427),(860,427),(932,420),(1025,405),
         (1090,397),(1145,385),(1190,388),(1227,394),(1287,373),
         (1345,367),(1390,367),(1423,369),(1492,386),(1548,393),(1599,391)]
y = np.arange(h)[:, None]
line = np.interp(np.arange(w), *zip(*crest))
# Lift the ridge, then converge to the unmodified lower city before the plate
# fades. Crossfading two differently positioned rows would double every window.
t = np.clip((y - 350) / 288, 0, 1)
source_y = (y + 67 * (1 - t*t*(3 - 2*t)))[:, 0]
rgb = np.array(photo)[:, :, :3]
lo = source_y.astype(int)
mix = (source_y - lo)[:, None, None]
warped = rgb[lo] * (1 - mix) + rgb[np.minimum(lo + 1, h - 1)] * mix
coverage = np.clip((source_y[:, None] - line) / 6, 0, 1) * np.clip((665 - y) / 24, 0, 1)
out = Image.fromarray(warped.astype("uint8")).convert("RGBA")
out.putalpha(Image.fromarray(np.uint8(coverage * 255)))
# Cover/portrait crops match the original image; the optically distant layer
# needs half resolution only, and never touches the mountain summits.
out.resize((800, 450), Image.Resampling.LANCZOS).save(
    assets / "koktobe-foothills.webp", quality=82, method=6, alpha_quality=94)
