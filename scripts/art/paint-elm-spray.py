"""Original seeded broadleaf spray atlas for the folded limbs of the SteppeElm.
No source photos or external assets. Run with Pillow; units below are final pixels.
"""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw

rng = random.Random(7305)
w, h, aa = 320, 214, 3
canvas = Image.new("RGBA", (w*aa, h*aa))
brush = ImageDraw.Draw(canvas)
def line(p, q, width, color):
    brush.line([(int(x*aa), int(y*aa)) for x,y in (p,q)], fill=color, width=max(1,int(aa*width)))
def leaf(x, y, a, length, width, tint):
    ux,uy=math.cos(a),math.sin(a)
    def p(t,s):
        return (int((x+length*t*ux-width*s*uy)*aa),int((y+length*t*uy+width*s*ux)*aa))
    # Two facets, serrated profile, curved midrib; no flat rectangular boundary.
    top = [p(0,0),p(.24,.53),p(.31,.44),p(.43,.85),p(.5,.70),p(.63,.77),p(.71,.55),p(1,.06)]
    bot = [p(.72,-.52),p(.63,-.64),p(.56,-.54),p(.41,-.64),p(.28,-.35)]
    brush.polygon(top+bot,fill=tint)
    brush.polygon(top+[p(.56,.075),p(0,0)],fill=tuple(min(255,round(c*k+v)) for c,k,v in zip(tint,[1.05,1.07,.99],[9,6,2])))
def mix(a,b,t):
    return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
# Wide asymmetric bough; draw far branches first. Each point ring has uneven
# gaps, so multiple independent folded sprays retain holes and lateral depth.
line((150,205),(152,66),2.5,(90,85,49))
for i in range(23):
    side=-1 if i%2 else 1
    tier=i//2
    root=(148+rng.uniform(-12,12),181-tier*7+rng.uniform(-10,10))
    end=(root[0]+side*(52+82*math.sin((tier+1)*math.pi/13))+rng.uniform(-9,9),
         root[1]-34-rng.uniform(0,39))
    line(root,end,1.45,(83,82,52))
    for j in range(12):
        f=.1+.88*j/12
        px=root[0]+(end[0]-root[0])*f
        py=root[1]+(end[1]-root[1])*f
        tx=px+side*rng.uniform(6,18)
        ty=py+rng.uniform(0,24)*(1 if j%2 else -1)
        line((px,py),(tx,ty),.8,(104,105,61))
        for k in range(5):
            lx=tx+rng.uniform(-4,4); ly=ty+rng.uniform(-5,5)
            a=rng.uniform(-2.9,2.8)
            sun=max(0,min(1,.15+(175-ly)/200*.65+lx/w*.19+rng.uniform(-.26,.2)))
            base=mix((44,76,54),(164,174,71),sun**1.25)
            leaf(lx,ly,a,rng.uniform(9,19),rng.uniform(3.0,6),base)
# An uneven central leader joins the forks, with a sparse feathered tip.
for i in range(12):
    rx=152+13*math.sin(i*.72)
    ry=181-i*12
    for j in range(5):
        qx=rx+(-1 if j%2 else 1)*(5+j*1.8)
        qy=ry-rng.uniform(3,15)
        line((rx,ry),(qx,qy),.7,(93,102,64))
        for _ in range(3):
            leaf(qx,qy,rng.uniform(-3,2.8),rng.uniform(9,17),rng.uniform(3,5),
                 mix((65,88,51),(158,171,80),rng.random()*.8))
canvas.resize((w,h),Image.Resampling.LANCZOS).save(
    Path(__file__).resolve().parents[2]/"apps/web/public/rush-art/hero-elm-sprays.webp", quality=90, method=6)
