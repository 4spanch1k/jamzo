"""Bake the fictional four-team starting grid. Only needed when editing the artwork.

Run: python games/rocket-rush/tools/bake_apron.py (requires Pillow).
x/z are world-space metres on the static pad; no downloaded art, typefaces; seeded grain.
"""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

DEST = Path(__file__).resolve().parents[3] / "apps/web/public/rocket-rush/grid-apron.webp"
W, H = 1024, 768
rng = Random(42)
im = Image.new("RGB", (W, H), (217, 215, 209))
d = ImageDraw.Draw(im)


def pos(x, z):
    return round((x + 62.5) * W / 125), round((z + 67.5) * H / 109)


def poly(points, color):
    d.polygon([pos(x, z) for x, z in points], color)


def strip(x, z, dx, dz, color):
    d.rectangle([pos(x, z), pos(x + dx, z + dz)], fill=color)


def line(points, color, width=.17):
    d.line([pos(x, z) for x, z in points], fill=color, width=max(1, round(width * W / 125)), joint="curve")


# Cast-in-place panel variation; keep tight frequencies low enough not to shimmer.
for j in range(17):
    for i in range(18):
        t = rng.randint(-9, 9)
        x, z = -62.5 + 7 * i, -67.5 + 7 * j
        strip(x, z, 7, 7, (219 + t, 216 + t, 210 + t))
        line([(x, z), (x + 7, z)], "#abada8")
        line([(x, z), (x, z + 7)], "#b6b5ae")

# Leave headroom for bright painted numerals under the same physical lighting.
# Only the base concrete is dimmed; the racing paint is sampled independently.
im = im.point([round(v * .82) for v in range(256)] * 3)
d = ImageDraw.Draw(im)

ink, pearl, shadow = "#394855", "#ffffe6", "#677378"
teams = ["#30b5f4", "#ff675c", "#ffce42", "#63dc97"]
# Hand-lettered plackets: closed outer shapes with runway-stencil counters.
glyphs = {
    '0': [[(.25,0),(.8,0),(1,.19),(.84,.83),(.66,1),(.11,1),(0,.82),(.12,.18)],
          [(.35,.24),(.63,.24),(.56,.76),(.24,.76)]],
    '1': [[(.25,.2),(.56,0),(.84,0),(.65,1),(.32,1),(.45,.32),(.24,.46)]],
    '2': [[(.18,0),(.83,0),(1,.18),(.89,.48),(.38,.72),(.35,.75),(.83,.75),(.77,1),(0,1),(.09,.65),(.6,.4),(.68,.23),(.13,.23)]],
    '3': [[(.2,0),(.83,0),(1,.15),(.91,.42),(.75,.5),(.84,.58),(.78,.85),(.59,1),(0,1),(.05,.77),(.51,.77),(.55,.61),(.25,.61),(.3,.4),(.61,.4),(.67,.23),(.15,.23)]],
    '4': [[(.61,0),(.97,0),(.85,.59),(1,.59),(.95,.81),(.81,.81),(.77,1),(.47,1),(.51,.81),(0,.81),(.06,.58)],
          [(.56,.59),(.63,.24),(.31,.59)]],
}
for i, accent in enumerate(teams):
    x = (i - 1.5) * 10.4
    # A chamfered number board and offset twin trailing lanes guide the eye to each racer.
    poly([(x-3.48,3.45),(x+3.28,3.45),(x+3.28,7.1),(x+2.72,7.8),(x-3.48,7.8)], ink)
    poly([(x-3.48,3.45),(x-3.08,3.45),(x-3.08,7.8),(x-3.48,7.8)], accent)
    for j, digit in enumerate(('0', str(i+1))):
        for k, path in enumerate(glyphs[digit]):
            poly([(x-2.03+j*1.93+px*1.72, 3.89+pz*3.35) for px,pz in path], pearl if k==0 else ink)
    for j in range(3):
        strip(x+2.13,4.05+j*.80,.58,.30,accent)
    route = [(x-3.29,7.85),(x-3.29,11.3),(x-2.00,12.72),(x-2.00,19.5)]
    line(route, accent, .30)
    line([(a-.39,b+.08) for a,b in route], shadow,.15)
    # Lower contrast than the colored routes and readable numbers, not competing with the HUD.
    for z in (11.0,13.6):
        line([(x-.53,z+.85),(x+.27,z),(x+1.07,z+.85)], "#f9f4dc", .22)

# Grated strips outside the four launch lanes; these remain unlit when sampled at distance.
for x in (-23.5,22.8):
    strip(x,-19,.67,44,shadow)
    for j in range(56):
        strip(x+.12,-18.87+j*.78,.37,.22,ink)
# Slight grain below the paint contrast; no scratch sprites, alpha or overlay meshes.
px = im.load()
for _ in range(W*H//3):
    x,y = rng.randrange(W),rng.randrange(H)
    r,g,b=px[x,y]; n=rng.choice((-4,-3,3))
    px[x,y] = tuple(max(0,min(255,v+n)) for v in (r,g,b))
im.save(DEST, quality=88, method=6)
