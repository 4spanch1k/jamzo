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
    # Preserve the actual tower antenna above the traced rock. Against the local
    # sky it is a dark vertical silhouette, only a few source pixels wide.
    needle = snow[44:180,1218:1237].astype(float)
    sky = (snow[44:180,1213].astype(float)+snow[44:180,1241].astype(float))[:,None]/2
    needle_alpha = np.clip((sky-needle).mean(axis=2,keepdims=True)/32,0,1)
    matte[44:180,1218:1237] = np.maximum(matte[44:180,1218:1237],needle_alpha)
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
    # The original 1600x900 plate is a rectilinear photograph, not a cylindrical
    # panorama. Invert a camera projection with ONE focal length for both axes.
    # With separate yaw/elevation scales, peaks grow wide even at the optical centre.
    h, w = snow.shape[:2]
    focal = 0.75*w
    angle = np.deg2rad(np.clip(yaw,-43,43))
    south_u = .5 + focal*np.tan(angle)/w
    # The camera photo is finite. Two smaller clear-cut foothill plates bridge
    # its edges down to the city. Use rock only, not copies of the famous tower.
    wing = np.deg2rad(np.abs(yaw)-34)
    wing_u = .26 + 1.33*np.tan(np.clip(wing,-.7,.7)) * np.where(yaw>0,1,-1)
    wing_visible = smooth((.27-np.abs(wing_u-.26))/.055)[...,None]
    wing_relief = 1-.97*smooth((np.abs(yaw)-35)/9)
    shoulder = 1-.92*smooth((np.abs(yaw)-22)/12)
    south_end = smooth((.50-np.abs(south_u-.5))/.05)[...,None]
    # Wrap within the photograph; clamping the city at the ends of the old
    # 280-degree mapping smeared its last scanline through the foothills.
    north_u = .045+.91*(np.mod(yaw,360)/360)
    sky_cycle = ((yaw+132)/360+.37)%1
    sky_u = .16+.84*sky_cycle
    sky_blend = smooth((sky_u-.84)/.16)[...,None]
    for y in range(0,FAR,24):
        row = np.arange(y,min(FAR,y+24))[:,None]
        elevation = 46 - row/(FAR-1)*62
        n = sample(north, north_u, (.655 - elevation/33))
        # A camera viewing the plate from another heading must sample Z-depth,
        # not horizontal ring distance. The cosine term preserves flank perspective.
        rise = np.tan(np.deg2rad(elevation+.3))
        south_v = .615-focal*(np.maximum(rise,0)/shoulder+np.minimum(rise,0))/(h*np.cos(angle))
        s = sample(snow, south_u, south_v)
        ridge = sample(matte,south_u,south_v)
        # Only the terminal rock relief recedes. Streets and the hill below the
        # tower stay level, instead of following a warped vertical image strip.
        wing_v = .46 - (1.33*w/h)*np.tan(np.deg2rad(elevation+.35))/(wing_relief*np.cos(np.clip(wing,-.7,.7)))
        wcolor = sample(snow,wing_u,wing_v)*.67 + np.array([126,119,149])*.33
        wmask = sample(matte,wing_u,wing_v)*wing_visible*smooth((elevation-.15)/2)[...,None]
        land = ridge*south_end
        # The source ends above the ridge. Extend with an actual angular sky gradient and
        # the northern plate's cloud field, not columns of its uppermost scanline.
        zenith = np.array([91,106,160]) + 8*np.cos(np.deg2rad(yaw+88))[...,None]
        cloud_v = np.clip(.60-elevation/85,0,.60)
        cloud = sample(north, sky_u, cloud_v)*(1-sky_blend) + sample(north, np.maximum(0,sky_u-.84), cloud_v)*sky_blend
        cap = cloud*.62+zenith*.38
        north_weight = smooth((23-elevation)/4.5)[...,None]
        north_weight = north_weight * smooth(np.abs(yaw)/32)[...,None]
        n = cap*(1-north_weight)+n*north_weight
        earth = smooth((-9-elevation)/2.3)[...,None]
        n = n*(1-earth)+np.array([60,63,57])*earth
        # Low shoulders terminate in atmospheric haze, not transparent sky through solid cliffs.
        n = n*(1-wmask)+wcolor*wmask
        rgb = s*land+n*(1-land)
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
