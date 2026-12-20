"""Rebuild the world-space horizon atlas from the recovered originals (Pillow, NumPy)."""
from pathlib import Path
import gzip
import struct
import etcpak
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art/source/almaty-recovered/panoramas'
DEST = ROOT / 'apps/web/public/rush-art'
W, H, FAR, MID = 4096, 1024, 790, 800


def smooth(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)


def sample(im, u, v):
    x = np.clip(u, 0, 1)*(im.shape[1]-1)
    y = np.clip(v, 0, 1)*(im.shape[0]-1)
    x0, y0 = x.astype(int), y.astype(int)
    x1 = np.minimum(x0+1, im.shape[1]-1)
    y1 = np.minimum(y0+1, im.shape[0]-1)
    fx, fy = (x-x0)[..., None], (y-y0)[..., None]
    return ((1-fx)*im[y0,x0]+fx*im[y0,x1])*(1-fy) + ((1-fx)*im[y1,x0]+fx*im[y1,x1])*fy


def ridge_matte(image):
    # Trace the photographed skyline, not a vertical crossfade through solid cliffs.
    # Points in half-resolution source pixels constrain the edge detector at saddles.
    pins = [(0,117),(40,107),(84,93),(124,102),(162,97),(205,82),(249,92),
            (281,84),(318,75),(355,69),(388,81),(428,69),(456,65),(482,49),
            (503,54),(539,76),(568,70),(600,78),(637,82),(674,88),(700,93),
            (728,80),(762,89),(799,95)]
    h, w = image.shape[:2]
    center = np.interp(np.arange(w)/2,*np.transpose(pins))*2
    rows = np.arange(30,280)
    rgb = image.astype(np.float32)
    change = np.sqrt(np.sum((rgb[rows+2]-rgb[rows-2])**2,axis=2))
    cost = .09*(rows[:,None]-center[None,:])**2 - np.minimum(change,100)
    path = np.zeros(cost.shape,dtype=np.int8)
    total = cost[:,0]
    for x in range(1,w):
        prior = np.pad(total,2,constant_values=np.inf)
        options = np.stack([prior[d:d+len(rows)]+abs(d-2)*2 for d in range(5)])
        choice = options.argmin(0)
        path[:,x] = choice-2
        total = cost[:,x] + options[choice,np.arange(len(rows))]
    edge = np.empty(w,dtype=int)
    j = int(total.argmin())
    for x in range(w-1,-1,-1):
        edge[x] = rows[j]
        j += int(path[j,x])
    return np.clip((np.arange(h)[:,None]-edge[None,:]+1.5)/3,0,1)[:,:,None]


def main():
    snow = np.array(Image.open(DEST / 'almaty-dusk.webp').convert('RGB'))
    matte = ridge_matte(snow)
    # Sharpen the granite/snow boundaries without turning the sky into grain.
    detail = np.asarray(Image.fromarray(snow).filter(ImageFilter.UnsharpMask(2,80,3))).astype(float)
    hi = smooth((detail[:,:,0]-99)/102)
    detail[:,:,1] += hi*12
    detail[:,:,2] += 3-hi*4
    snow = np.clip(snow*(1-matte)+detail*matte,0,255)
    north = np.array(Image.open(SRC / 'north-skyline.png').convert('RGB'))
    mid = np.array(Image.open(SRC / 'mid-city.png').convert('RGBA'))
    out = np.empty((H,W,4), dtype='uint8')
    # Give the less distant, original southern ridge 1/2 of the horizontal texels.
    yaw = np.interp((np.arange(W)+.5)/W, [0,.25,.75,1], [-180,-52,52,180])[None,:]
    # Keep southern landmarks away from the lap HUD. Place the physical hill above
    # the midground roofline rather than enlarging an antenna floating above shops.
    # The unrolled sides descend into the plain, while the central range keeps
    # its scale and the real Kok-Tobe hill stays beneath its original tower.
    south_u = np.interp(yaw,[-97,-58,-26,24,62,94],[0,.08,.24,.84,.96,1])
    flank = smooth((np.abs(yaw)-30)/68)
    # Individual saddles interrupt the two shoulders; a single circular falloff
    # produces an artificial dome when approaching the lap line from the west.
    knots = [-97,-85,-77,-68,-58,-49,-38,-26,28,39,49,57,70,77,87,94]
    relief = [.06,.19,.16,.44,.52,.78,.83,1,1,.94,.69,.78,.34,.38,.13,.06]
    i = np.clip(np.searchsorted(knots,yaw)-1,0,len(knots)-2)
    bounds = np.asarray(knots)
    relief = np.asarray(relief)
    local = smooth((yaw-bounds[i])/(bounds[i+1]-bounds[i]))
    height = relief[i]*(1-local) + relief[i+1]*local
    base = -.3 - .85*flank
    # Both ends of the photographed ridge pass physically behind city roofs.
    city_recedes = smooth((96-np.abs(yaw))/19)[...,None]
    plate_sky = (1-smooth((np.abs(yaw)-23)/16))[...,None]
    # One asymmetric exposure around the circuit. No reflection/reversal of the city or the sky.
    north_u = (np.mod(yaw,360)-40)/280
    sky_cycle = ((yaw+132)/360+.37)%1
    sky_u = .16+.84*sky_cycle
    sky_blend = smooth((sky_u-.84)/.16)[...,None]
    for y in range(0,FAR,24):
        row = np.arange(y,min(FAR,y+24))[:,None]
        elevation = 46 - row/(FAR-1)*62
        n = sample(north, north_u, (.655 - elevation/33))
        altitude = elevation-base
        # Compress relief above the city datum, not the entire photograph:
        # stretching its last scanline below the skyline produced vertical bars.
        south_v = .615-(np.maximum(altitude,0)/height+np.minimum(altitude,0))/29.5
        s = sample(snow, south_u, south_v)
        ridge = sample(matte,south_u,south_v)
        # Behind the north/east-facing flats, the range becomes a distant blue
        # silhouette rather than a second semi-transparent horizon.
        distance = .44*flank[...,None]
        s = s*(1-distance) + np.array([114,109,143])*distance
        land = ridge*city_recedes
        # The source ends above the ridge. Extend with an actual angular sky gradient and
        # the northern plate's cloud field, not columns of its uppermost scanline.
        zenith = np.array([91,106,160]) + 8*np.cos(np.deg2rad(yaw+88))[...,None]
        cloud_v = np.clip(.60-elevation/85,0,.60)
        cloud = sample(north, sky_u, cloud_v)*(1-sky_blend) + sample(north, np.maximum(0,sky_u-.84), cloud_v)*sky_blend
        cap = cloud*.62+zenith*.38
        south_weight = smooth((15.95-elevation)/1.20)[...,None]
        north_weight = smooth((23-elevation)/4.5)[...,None]
        s = cap*(1-south_weight)+s*south_weight
        n = cap*(1-north_weight)+n*north_weight
        earth = smooth((-9-elevation)/2.3)[...,None]
        n = n*(1-earth)+np.array([60,63,57])*earth
        mountains = s*land+n*(1-land)
        # Keep the native southern sky (including the original antenna). The
        # feather operates above the traced rock, never across the rock face.
        rgb = mountains + (s-n)*(1-land)*plate_sky
        below = smooth((-9-elevation)/3)[...,None]
        rgb = rgb*(1-below) + np.array([60,63,57])*below
        out[y:y+len(row),:,:3] = np.rint(rgb).clip(0,255)
        out[y:y+len(row),:,3] = 255
    out[FAR:MID] = out[FAR-1]
    # Two stretches at city-block scale. Their joins are feathered in premultiplied
    # colour so transparent edge pixels don't put a dark outline around the roofs.
    mid = mid.astype(np.float32)
    mid[:,:,3] = np.clip((mid[:,:,3]-18)*255/228,0,255)
    mid[:,:,:3] *= mid[:,:,3,None]/255
    cycle = np.mod((yaw+90)/180,1)
    width = .095
    u1 = width+cycle*(1-width)
    u2 = np.maximum(0,u1-1+width)
    blend = smooth((u1-(1-width))/width)[...,None]
    v = np.linspace(300/723,1,H-MID)[:,None]
    a = sample(mid,u1,v)*(1-blend)+sample(mid,u2,v)*blend
    alpha = a[:,:,3,None]/255
    rgb = np.divide(a[:,:,:3],alpha,out=np.zeros_like(a[:,:,:3]),where=alpha>0.0001)
    # Recess the mid-plane behind the dimensional shop fronts, not in front of them.
    a[:,:,:3] = 0.80*rgb + 0.20*np.array([158,128,141])
    out[MID:] = a.clip(0,255).round().astype('uint8')
    atlas = Image.fromarray(out)
    # KTX1, native ETC2/EAC blocks, all 13 mips. Compressed textures upload bottom row first.
    identifier = bytes.fromhex('ab4b5458203131bb0d0a1a0a')
    raw = bytearray(identifier + struct.pack('<13I',0x04030201,0,1,0,0x9278,0x1908,W,H,0,0,1,13,0))
    level = atlas.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    while True:
        w,h = level.size
        padded = np.pad(np.asarray(level),((0,(-h)%4),(0,(-w)%4),(0,0)),mode='edge')
        blocks = etcpak.compress_etc2_rgba(padded.tobytes(),padded.shape[1],padded.shape[0])
        raw.extend(struct.pack('<I',len(blocks)) + blocks)
        if w==h==1:
            break
        level = level.resize((max(1,w//2),max(1,h//2)),Image.Resampling.LANCZOS)
    (DEST/'city-horizon.ktx.gz').write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    # Unsupported GPUs get a compact 3K texture, not a second panorama behind the first.
    atlas.resize((3072,768),Image.Resampling.LANCZOS).save(DEST/'city-horizon.webp',quality=87,method=6)
    print('Recovered panorama atlas:',atlas.size,'KTX',len(raw),'packed',(DEST/'city-horizon.ktx.gz').stat().st_size)


if __name__ == '__main__':
    main()
