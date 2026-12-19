"""Rebuild the Almaty hero road maps: python docs/art-pipeline/bake-hero-road.py.

Requires the installed workspace (Node 24 and Three), numpy, scipy and Pillow.
Works in linear track metres; it never uses camera-space or baked game frames.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "apps/web/public/rush-art"
START, END = -18, 160.5
WIDTH, HEIGHT = 288, 2048
rng = np.random.default_rng(71420)
x = (np.arange(WIDTH)[None, :] + .5) / WIDTH * 14.4 - 7.2
m = (np.arange(HEIGHT)[:, None] + .5) / HEIGHT * (END - START) + START

def byte(a):
    return np.uint8(np.clip(np.rint(a), 0, 255))

# Preserve real aggregate in its physical scale. Bitumen seams change roughness
# as well as color; the polished wheel paths are broader and less rough.
tile = np.array(Image.open(ART / "evening-tarmac.webp")).astype(float)
ty, tx = np.broadcast_arrays((-((m - START) / 5) % 1) * tile.shape[0], (((x + 7.2) / 5) % 1) * tile.shape[1])
grain = np.stack([map_coordinates(tile[:, :, c], [ty, tx], order=1, mode="wrap") for c in range(3)], axis=2)
patch = gaussian_filter(rng.normal(size=(HEIGHT, WIDTH)), (31, 13))
patch /= np.std(patch)
tracks = np.zeros((HEIGHT, WIDTH))
for lane in (-4.3, 0, 4.3):
    for tire in (-.78, .78):
        tracks += np.exp(-((x-lane-tire-.105*np.sin(m*.12+lane))/.37)**2)
base = grain * (1.04 + np.clip(patch*.032, -.085, .085) - .102*tracks)[:,:,None]
rough = np.clip(.83 - .25*tracks + patch*.032 + (grain[:,:,0]-79)/1050, .37, .98)
seams = Image.new("L", (WIDTH, HEIGHT))
d = ImageDraw.Draw(seams)
for _ in range(27):
    xx = rng.uniform(-6.7,6.7); mm=rng.uniform(START,END)
    points=[]
    for _ in range(int(rng.integers(5,18))):
        points.append((round((xx+7.2)*WIDTH/14.4), round((mm-START)*HEIGHT/(END-START))))
        xx += rng.normal(0,.085); mm+=rng.uniform(.12,.36)
    d.line(points, fill=int(rng.integers(95,195)), width=int(rng.integers(1,4)))
seam = np.asarray(seams)/255
base *= (1-.46*seam)[:,:,None]
rough *= 1-.36*seam
# The original reflector divider is at ±2.15 m. Outside the baked section the
# same marks remain geometry. Small aggregate cutouts erode the edges of paint.
paint_noise = rng.random((HEIGHT,WIDTH))
dist = np.abs(np.abs(x)-2.15)
dash = np.abs((m+4)%8-4)
marked = (dist < .083 + .012*np.sin(m*12)) & (dash < 1.65) & (np.rint(m/8)*8 > START+1.9) & (np.rint(m/8)*8 < END-1.9)
paint = np.clip((.81 + .17*np.sin(m*.4)) * (paint_noise+.29) + .3 - (dist/.082)**3*.47, 0, 1) * marked
base = base * (1-paint[:,:,None]) + np.array([196,189,180])*paint[:,:,None]
rough = rough*(1-paint) + .69*paint
surface = np.dstack([byte(base), byte(rough*255)])
Image.fromarray(surface[::-1]).save(ART / "hero-tarmac.webp", quality=82, method=6, alpha_quality=68)

# Sample the exact game curve. Cast an orthographic sun ray from each lightmap
# texel through the renderer's actual guardrails, streetlamps and horizontal arms.
W,H = 160,1536
meters = list(START+(np.arange(H)+.5)*(END-START)/H)
rails = list(range(0,240,2)); lamps=list(range(7,240,21))
query = 'import {circuit} from "./apps/web/src/rush-circuit.ts"; import fs from "node:fs"; const q=JSON.parse(fs.readFileSync(0,"utf8")); console.log(JSON.stringify(q.map((m)=>{const t=(((m%240)+240)%240)/240,p=circuit.getPointAt(t),v=circuit.getTangentAt(t);return [p.x,p.y,p.z,Math.atan2(-v.x,-v.z)];})))'
result = subprocess.run([ "node","--input-type=module", "-e", query], input=json.dumps(meters+rails+lamps),
                        text=True,capture_output=True,check=True,cwd=ROOT)
poses = np.asarray(json.loads(result.stdout))
pose = poses[:H]
u = ((np.arange(W)[None,:]+.5)/W-.5)*14.4
X = pose[:,0,None]+np.cos(pose[:,3,None])*u
Y = pose[:,1,None]+.025
Z = pose[:,2,None]-np.sin(pose[:,3,None])*u
covered=np.zeros((H,W),bool)
def shadow(c, offset, y, size):
    cx, cy, cz, ang = c
    sn, cs = np.sin(ang), np.cos(ang)
    cx += cs*offset; cz -= sn*offset; cy += y
    # Reject only rows well beyond this box's maximum projected extent.
    horizon = 5+max(size)+3.8*(cy-Y[:,0]+size[1]/2)
    rows = (np.hypot(pose[:,0]-cx,pose[:,2]-cz)<np.maximum(0,horizon)+7.2)
    if not rows.any(): return
    dx, dz = X[rows]-cx, Z[rows]-cz
    origin=[dx*cs-dz*sn, Y[rows]-cy, dx*sn+dz*cs]
    direction=[(41*cs+55*sn)/25, 1, (41*sn-55*cs)/25]
    low, high=0.,np.inf
    for o,v,sz in zip(origin,direction,size):
        if abs(v)<1e-8: v=1e-8
        a=(-sz/2-o)/v; b=(sz/2-o)/v
        low=np.maximum(low,np.minimum(a,b)); high=np.minimum(high,np.maximum(a,b))
    covered[rows] |= (high>=low)
for c in poses[H:H+len(rails)]:
    for side in (-1,1): shadow(c,side*7.42,.41,(.15,.78,2.65))
for c in poses[H+len(rails):]:
    for side in (-1,1):
        shadow(c,side*7.82,3.05,(.13,6.1,.14))
        shadow(c,side*7.34,5.95,(1.18,.12,.14))
light_sun = 1-gaussian_filter(covered.astype(float),.82)*.83
M=np.array(meters)[:,None]
warm=np.zeros((H,W))
for lm in lamps:
    local=lm-240 if lm>=240+START else lm
    if not START+4.5<local<END-4.5: continue
    distance=(M-local)/3.4
    warm+=np.exp(-distance**2-((np.abs(u)-5.7)/1.3)**2)*.84
cool=np.zeros((H,W))
# The actual purple chevron panels are placed by addRushWayfinding (see marker contract).
for lm in range(3,240,16):
    local=lm-240 if lm>=240+START else lm
    cool += np.exp(-((M-local)/1.95)**2-((np.abs(u)-6.99)/.78)**2)
light = np.dstack([byte(light_sun*255),byte(warm*255),byte(cool*255)])
Image.fromarray(light[::-1]).save(ART / "hero-tarmac-light.webp", lossless=True, method=6)
print(f"direct-sun occlusion {(1-light_sun).mean():.3f}; roughness {rough.min():.3f}–{rough.max():.3f}")
