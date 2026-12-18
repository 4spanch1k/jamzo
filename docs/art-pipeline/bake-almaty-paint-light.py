"""Bake the Almaty street's lighting probe, not a visible backdrop. Requires Pillow."""
from math import cos, exp, pi, sin
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

W, H = 256, 128
rng = Random(74)
probe = Image.new("RGB", (W, H))
for y in range(H):
    elevation = pi * (0.5 - (y + .5) / H)
    for x in range(W):
        azimuth = 2 * pi * ((x + .5) / W - .5)
        # The low sunset is on the same side as the scene's directional light.
        sun = max(0, cos(elevation) * cos(.35) * cos(azimuth + .93) + sin(elevation) * sin(.35))
        if elevation >= 0:
            sky = max(0, sin(elevation)) ** .6
            horizon = (241, 180, 159)
            zenith = (78, 119, 170)
            rgb = [h + (z-h)*sky + sun**14 * warm + sun**250 * 110
                   for h, z, warm in zip(horizon, zenith, (70, 49, 32))]
        else:
            road = exp(5 * elevation)
            rgb = [22 + 45*road, 20 + 32*road, 30 + 36*road]
        probe.putpixel((x,y), tuple(max(0,min(255,round(v))) for v in rgb))

d = ImageDraw.Draw(probe)
# Silhouettes separate the cool dome from the warm lit windows when reflected
# across curved glass. The edges of the panorama meet at the same open street.
for start,end in [(5,48),(110,167),(185,250)]:
    x = start
    while x < end:
        w = min(end-x,rng.randrange(6,15))
        top = rng.randrange(42,59)
        facade = rng.choice(["#444055","#383a4d","#51424b"])
        d.rectangle((x,top,x+w-1,68),fill=facade)
        d.line((x,top,x+w-1,top),fill="#a38c83")
        if w>4:
            for row in range(top+3,65,4):
                for col in range(x+2,x+w-2,4):
                    d.rectangle((col,row,col+1,row+1),fill=rng.choice(["#5e6172","#978186","#fac89a"]))
        x += w + 1

out = Path(__file__).resolve().parents[2] / "apps/web/public/rush-art/paint-reflection.webp"
probe.save(out, quality=91, method=6)
