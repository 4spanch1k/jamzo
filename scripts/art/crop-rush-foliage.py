"""Build a canopy spray from the project's existing generated tree cutout."""
from pathlib import Path
from PIL import Image
import math

art = Path(__file__).resolve().parents[2] / "apps/web/public/rush-art"
im = Image.open(art / "tree-1.webp").convert("RGBA").crop((12, 0, 263, 182))
out = Image.new("RGBA", im.size)
for y in range(im.height):
    for x in range(im.width):
        r, g, b, a = im.getpixel((x, y))
        u, v = (2*x/im.width-1), (2*y/im.height-1)
        phi = math.atan2(v,u)
        edge = .94 + .075*math.sin(5*phi) + .042*math.cos(9*phi)
        weight = max(0,min(1,(edge-math.hypot(u,v))*4.8))
        # Preserve twig silhouettes while lifting green midtones out of the shaded crown.
        out.putpixel((x,y),(min(255,int(r*1.13+12)), min(255,int(g*1.16+12)),min(255,int(b*1.15+6)),round(a*weight)))
out.thumbnail((224,160))
out.save(art / "hero-elm.webp",quality=90,method=6)
