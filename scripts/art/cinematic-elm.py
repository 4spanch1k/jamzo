"""Photographic crown lobes, sampled from the archived elm; no image regeneration."""
from pathlib import Path
import hashlib, math, random
import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import distance_transform_edt
root = Path(__file__).resolve().parents[2]
src = root / "art/source/almaty-recovered/vegetation/elm-bough.png"
assert hashlib.sha256(src.read_bytes()).hexdigest()=="f446469e98b76f129e931a4b9171e59c29f3322eaa6671581f18db00b55f3ca9"
base = Image.open(src).convert("RGBA").rotate(36, Image.Resampling.BICUBIC, expand=True)
base = base.crop(base.getchannel("A").point(lambda a: 255 if a>32 else 0).getbbox())
rng=random.Random(31917)
out=Image.new("RGBA",(768,768))
# Back branches first. Narrow sunlit extremities break the silhouette; deep
# individually exposed boughs give a mass with actual air holes between them.
for tier,n in enumerate([11,15,10]):
    for j in range(n):
        a=2*math.pi*(j+rng.uniform(-.3,.3))/n
        r=rng.uniform(.58,.86) if tier==0 else rng.uniform(.3,.7) if tier==1 else rng.uniform(.18,.62)
        cx=384+math.cos(a)*r*214
        cy=400+math.sin(a)*r*266
        h=rng.randint(205,288) if tier else rng.randint(270,329)
        w=round(h*base.width/base.height*rng.uniform(.78,1.17))
        twig=base.resize((w,h), Image.Resampling.LANCZOS)
        if j%2: twig=ImageOps.mirror(twig)
        twig=twig.rotate(-math.degrees(math.atan2(cx-384,464-cy))*.72+rng.uniform(-20,20),Image.Resampling.BICUBIC,expand=True)
        rgba=np.array(twig); rgb=rgba[:,:,:3].astype(np.float32)/255
        light=.76+(.17 if tier else 0)+.12*rng.random()+.10*(520-cy)/380
        # Preserve actual photographic shadows but bring back midtones; the texture
        # receives a separate spatial sky/sun grade on the fixed 3D leaf clusters.
        rgb=(rgb**.80)*light*np.array([1.07,1.12,.98])
        rgba[:,:,:3]=np.clip(rgb*255,0,255).astype('uint8')
        out.alpha_composite(Image.fromarray(rgba),(round(cx-twig.width/2),round(cy-twig.height/2)))
out=out.crop(out.getchannel("A").point(lambda a:255 if a>35 else 0).getbbox())
out.thumbnail((502,502),Image.Resampling.LANCZOS)
tile=Image.new("RGBA",(512,512)); tile.paste(out,((512-out.width)//2,(512-out.height)//2))
arr=np.array(tile);i,j=distance_transform_edt(arr[:,:,3]<60,return_distances=False,return_indices=True)
mask=arr[:,:,3]<60;arr[mask,:3]=arr[i[mask],j[mask],:3]
dest=root/"apps/web/public/rush-art/elm-canopy.webp"
Image.fromarray(arr).save(dest,quality=87,alpha_quality=93,method=6,exact=True)
print(dest, dest.stat().st_size)
