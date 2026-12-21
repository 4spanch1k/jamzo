"""Project the actual shipped WebP back onto its original photograph.
Usage from the repo root: python art/reports/physics-v3/mountains/check-optics.py [atlas]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

source = Path("apps/web/public/rush-art")
snow = Image.open(source/"almaty-dusk.webp").convert("L")
atlas = np.asarray(Image.open(sys.argv[1] if len(sys.argv)>1 else source/"city-horizon.webp").convert("L"))
h, w = atlas.shape
y, x = np.mgrid[185:355,520:1050]
sx, sy = x/(snow.width-1), y/(snow.height-1)

def energy(image):
    im = Image.fromarray(np.round(image).clip(0,255).astype("uint8"))
    small = np.asarray(im.filter(ImageFilter.GaussianBlur(1.7)),dtype=float)
    return (small - np.asarray(im.filter(ImageFilter.GaussianBlur(7)))).ravel()

reference = energy(np.asarray(snow)[y,x])
for calibration in ("legacy","square"):
    if calibration == "legacy":
        yaw = -26+(sx-.24)*50/.6
        elev = -.3+(.615-sy)*29.5
    else:
        focal = 1440
        yaw = np.rad2deg(np.arctan((sx-.5)*snow.width/focal))
        elev = -.3+np.rad2deg(np.arctan((.565-sy)*snow.height*np.cos(np.deg2rad(yaw))/focal))
    ax = (.5+yaw/208)*w-.5
    ay = ((46-elev)*789/62+.5)*h/1024-.5
    ix, iy = ax.astype(int), ay.astype(int)
    dx, dy = ax-ix, ay-iy
    patch = (1-dy)*((1-dx)*atlas[iy,ix]+dx*atlas[iy,ix+1])+dy*((1-dx)*atlas[iy+1,ix]+dx*atlas[iy+1,ix+1])
    print(f"{calibration}: {np.corrcoef(reference,energy(patch))[0,1]:.4f}")
