"""Export the two archived image originals into lightweight, mip-friendly street textures."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
import json, math, random, subprocess

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "art/source/almaty-recovered"
OUT = ROOT / "apps/web/public/rush-art"
facade = Image.open(SRC / "architecture/apartment-facade.png").convert("RGB")
facade.resize((512, 512), Image.Resampling.LANCZOS).save(OUT / "apartment-bays.webp", quality=82, method=6)
stone = Image.open(SRC / "materials/granite-pavers.png").convert("RGB")
# The archive contains seven staggered courses. Keep six so repeating the tile
# continues the bond and doesn't put two short headers on the same corner.
stone = stone.crop((1, 4, 1253, 1167)).resize((512, 512), Image.Resampling.LANCZOS)
stone = ImageEnhance.Contrast(stone).enhance(.72)
stone.save(OUT / "promenade-granite.webp", quality=80, method=6)

# Orthographic parcelling for the existing lower-city plane (420 m square).
# The race runs above this level. Pavement grain comes from the real atlas;
# there are no illustrated building faces or fake panorama on the floor.
rng = random.Random(512)
size = 1024
base = Image.new("RGB", (size, size), (95, 96, 86))
d = ImageDraw.Draw(base)
xs = [-60, 68, 158, 284, 397, 537, 642, 746, 852, 979, 1090]
ys = [-24, 94, 219, 314, 436, 556, 670, 798, 890, 1002, 1100]
for i,(x,e) in enumerate(zip(xs,xs[1:])):
    for j,(y,b) in enumerate(zip(ys,ys[1:])):
        # Quiet internal streets, granite curb, forecourt, planting/perimeter paths.
        d.rectangle((x+8,y+7,e-8,b-7), fill=(152,140,127))
        park = (i+j*3)%5 == 1
        d.rectangle((x+11,y+10,e-11,b-10), fill=(92,106,78) if park else (122,117,106))
        if park:
            d.line((x+12,y+22,e-12,b-29), fill=(152,146,121),width=3)
            for k in range(10):
                xx,yy=rng.randint(x+17,e-20),rng.randint(y+17,b-20)
                r=rng.randint(3,9)
                d.ellipse((xx-r+2,yy-r+1,xx+r+3,yy+r+1),fill=(76,86,68))
                d.ellipse((xx-r,yy-r,xx+r,yy+r),fill=rng.choice([(89,101,69),(99,111,75),(94,107,78)]))
        else:
            d.rectangle((x+16,y+13,e-16,y+29), fill=(92,93,88))
            for xx in range(x+19,e-17,7):
                d.line((xx,y+15,xx,y+24),fill=(150,146,128))
            d.rectangle((x+14,b-23,e-16,b-12), fill=(100,112,81))
        d.line((x+14,y,e-14,y), fill=(130,126,111),width=1)
        d.line((x,y+18,x,b-18), fill=(128,126,113),width=1)
grain = ImageEnhance.Contrast(stone.convert("L").resize((256,256))).enhance(0.75)
for x in range(0,size,256):
    for y in range(0,size,256):
        piece=base.crop((x,y,x+256,y+256))
        base.paste(Image.blend(piece,grain.convert("RGB"),.07),(x,y))
# Ground the new two-wing buildings in the *rendered* district layout. Raster
# space is the 420 m plane centred at (15,-28), with north at the top. No
# simulated houses or duplicates on the floor: only paths, gardens and shade.
layout = """
import {circuit} from "./apps/web/src/rush-circuit.ts";
import {heroCitySites} from "./apps/web/src/rush-hero-city.ts";
console.log(JSON.stringify(heroCitySites.filter(s=>s[0]==="AlmalyMews").map(([,m,o,h,y,k])=>{
 const p=circuit.getPointAt(m/240),d=circuit.getTangentAt(m/240),a=Math.atan2(-d.x,-d.z);
 return [p.x+Math.cos(a)*o,p.z-Math.sin(a)*o,a+y,k];})));
"""
homes=json.loads(subprocess.check_output(
    ["node","--import","tsx","--input-type=module","-e",layout],cwd=ROOT))
soft=Image.new("L",base.size); proximity=Image.new("L",base.size)
shade,contact=ImageDraw.Draw(soft),ImageDraw.Draw(proximity)
for i,(px,pz,angle,scale) in enumerate(homes):
    def plan(x,z,height=0):
        gx=px+scale*(x*math.cos(angle)+z*math.sin(angle))
        gz=pz+scale*(-x*math.sin(angle)+z*math.cos(angle))
        # Downsun: exactly the fixed golden-hour key used by district lighting.
        return ((gx-height*scale*41/15+195)*size/420,(gz+height*scale*55/15+238)*size/420)
    def yard(x0,z0,x1,z1,ink):
        d.polygon([plan(x0,z0),plan(x1,z0),plan(x1,z1),plan(x0,z1)],fill=ink)
    yard(-8.2,-5.9,8.0,7.1,(148,143,125))
    yard(-7.82,-5.52,7.62,6.72,(105,118,87))
    yard(-7.75,4.48,7.7,5.55,(168,152,129)) # common walk and front stoops
    yard(-.54,5.03,.54,9.7,(155,146,127))
    for h in range(4):
        # Raised planting courts laid out beside, not through, each footprint.
        yard(-7.52,-4.8+h*2.22,-6.95,-3.02+h*2.22,
             [(104,114,75),(139,128,83),(102,115,90)][(h+i)%3])
    for x,z,w,dep,floors in [(-2.5,-.8,8.4,6.5,4),(3.15,2.45,6.1,5,3)]:
        corners=[(x-w/2,z-dep/2),(x+w/2,z-dep/2),(x+w/2,z+dep/2),(x-w/2,z+dep/2)]
        low=[plan(xx,zz) for xx,zz in corners]
        upper=[plan(xx,zz,floors*2.56+.37) for xx,zz in corners]
        shade.polygon(upper,fill=175);contact.polygon(low,fill=190)
        for j in range(4):
            k=(j+1)%4
            shade.polygon([low[j],low[k],upper[k],upper[j]],fill=175)
# Two independent frequencies: broad sky occlusion at the bases and a softly
# penumbral cast shadow. Both live in the existing single mipmapped texture.
def tint_map(im,factors):
    return Image.merge("RGB",tuple(c.point(lambda v:v*f) for c,f in zip(im.split(),factors)))
base=Image.composite(tint_map(base,(.74,.78,.83)),base,soft.filter(ImageFilter.GaussianBlur(2.8)))
base=Image.composite(tint_map(base,(.72,.78,.80)),base,proximity.filter(ImageFilter.GaussianBlur(2.2)))
base.save(OUT / "district-courts.webp", quality=80, method=6)
# A single shared material for recessed retail and residential windows: no
# draw call per tenant. Sampling stays inside each tile.
atlas = Image.new("RGB", (1024,512))
retail = Image.open(ROOT / "art/source/cinematic-architecture/retail-interiors.png").convert("RGB").resize((512,512),Image.Resampling.LANCZOS)
atlas.paste(retail,(0,0))
atlas.paste(facade.resize((512,512),Image.Resampling.LANCZOS),(512,0))
ImageDraw.Draw(atlas).rectangle((1005,0,1023,18),fill=(255,255,255))
atlas.save(OUT / "street-windows.webp",quality=81,method=6)
