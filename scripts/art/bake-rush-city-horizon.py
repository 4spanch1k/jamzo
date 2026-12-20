"""Rebuild the world-space horizon atlas from the recovered originals (Pillow, NumPy)."""
from pathlib import Path
import gzip
import struct
import etcpak
import numpy as np
from PIL import Image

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


def main():
    snow = np.array(Image.open(DEST / 'almaty-dusk.webp').convert('RGB'))
    north = np.array(Image.open(SRC / 'north-skyline.png').convert('RGB'))
    mid = np.array(Image.open(SRC / 'mid-city.png').convert('RGBA'))
    out = np.empty((H,W,4), dtype='uint8')
    # Give the less distant, original southern ridge 1/2 of the horizontal texels.
    yaw = np.interp((np.arange(W)+.5)/W, [0,.25,.75,1], [-180,-52,52,180])[None,:]
    # Keep southern landmarks away from the lap HUD. Place the physical hill above
    # the midground roofline rather than enlarging an antenna floating above shops.
    south_u = np.interp(yaw,[-62,-40,-25,25,47,62],[0,.13,.34,.81,.94,1])
    # One asymmetric exposure around the circuit. No reflection/reversal of the city or the sky.
    north_u = (np.mod(yaw,360)-40)/280
    sky_cycle = ((yaw+132)/360+.37)%1
    sky_u = .16+.84*sky_cycle
    sky_blend = smooth((sky_u-.84)/.16)[...,None]
    for y in range(0,FAR,24):
        row = np.arange(y,min(FAR,y+24))[:,None]
        elevation = 46 - row/(FAR-1)*62
        n = sample(north, north_u, (.655 - elevation/33))
        s = sample(snow, south_u, (.615-elevation/26))
        edge = smooth((62-np.abs(yaw))/17)[...,None]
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
        rgb = s*edge+n*(1-edge)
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
