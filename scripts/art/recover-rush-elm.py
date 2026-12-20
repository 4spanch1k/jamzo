"""Game texture from the recovered ImageGen original; do not regenerate. Pillow, NumPy, SciPy."""
from pathlib import Path
import hashlib
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
root = Path(__file__).resolve().parents[2]
src = root / 'art/source/almaty-recovered/vegetation/elm-bough.png'
im = Image.open(src).convert('RGBA')
assert im.size == (1254, 1254)
# Turn the diagonal stem upward so its base lies at the centre of the original
# folded GLB cards. Retain a little negative space for branch silhouettes.
im = im.rotate(36, Image.Resampling.BICUBIC, expand=True)
bbox = im.getchannel('A').point(lambda a: 255 if a > 30 else 0).getbbox()
im = im.crop(bbox)
im.thumbnail((502, 500), Image.Resampling.LANCZOS)
canvas = Image.new('RGBA', (512,512))
canvas.paste(im, ((512-im.width)//2, 507-im.height))
a = np.array(canvas)
assert np.mean(a[:,:,3]>115) > .25
# Straight-alpha transparent texels have zero RGB. Extend actual nearby leaf
# colours through them, not black/white/bright green, before encoding/mipping.
i, j = distance_transform_edt(a[:,:,3]<75, return_distances=False,return_indices=True)
mask=a[:,:,3]<75
a[mask,:3]=a[i[mask],j[mask],:3]
out = root/'apps/web/public/rush-art/elm-recovered.webp'
Image.fromarray(a).save(out, quality=91,alpha_quality=98,method=6,exact=True)
print(hashlib.sha256(src.read_bytes()).hexdigest(), out.stat().st_size)
