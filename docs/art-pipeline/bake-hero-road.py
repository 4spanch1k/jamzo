"""Rebuild the Almaty hero road maps: python docs/art-pipeline/bake-hero-road.py.

Requires the installed workspace (Node 24 and Three), numpy, scipy and Pillow.
Works in linear track metres; it never uses camera-space or baked game frames.
"""

import argparse
import json
import re
import tempfile
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "apps/web/public/rush-art"
parser = argparse.ArgumentParser()
parser.add_argument(
    "--fixtures-only",
    action="store_true",
    help="Bake a road checkpoint without district model shadows",
)
parser.add_argument(
    "--city-root",
    type=Path,
    default=ROOT,
    help="Checkout supplying the integrated hero-city GLB and placement module",
)
parser.add_argument("--return-leg", action="store_true",
                    help="Bake the existing 61.5-m return pavement; preserve the authored hero maps.")
parser.add_argument("--output-dir", type=Path, default=ART,
                    help="Stage both atlas charts outside the shipping assets for A/B inspection.")
args = parser.parse_args()
output = args.output_dir.resolve()
output.mkdir(parents=True, exist_ok=True)
START, END = -18, 160.5
if args.return_leg:
    START, END = END, START + 240
WIDTH, HEIGHT = 384, 704 if args.return_leg else 2048
prefix = "return-tarmac" if args.return_leg else "hero-tarmac"
rng = np.random.default_rng(71420)
x = (np.arange(WIDTH)[None, :] + 0.5) / WIDTH * 14.4 - 7.2
m = (np.arange(HEIGHT)[:, None] + 0.5) / HEIGHT * (END - START) + START


def byte(a):
    return np.uint8(np.clip(np.rint(a), 0, 255))


# Preserve real aggregate in its physical scale. Bitumen seams change roughness
# as well as color; the polished wheel paths are broader and less rough.
tile = np.array(Image.open(ART / "evening-tarmac.webp")).astype(float)
ty, tx = np.broadcast_arrays(
    (-(m / 5) % 1) * tile.shape[0], (((x + 7.2) / 5) % 1) * tile.shape[1]
)
grain = np.stack(
    [map_coordinates(tile[:, :, c], [ty, tx], order=1, mode="wrap") for c in range(3)],
    axis=2,
)
patch = gaussian_filter(rng.normal(size=(HEIGHT, WIDTH)), (31, 13))
patch /= np.std(patch)
tracks = np.zeros((HEIGHT, WIDTH))
for lane in (-4.3, 0, 4.3):
    for tire in (-0.78, 0.78):
        tracks += np.exp(
            -(((x - lane - tire - 0.105 * np.sin(m * 0.12 + lane)) / 0.37) ** 2)
        )
base = (
    grain * (1.04 + np.clip(patch * 0.032, -0.085, 0.085) - 0.102 * tracks)[:, :, None]
)
rough = np.clip(
    0.83 - 0.25 * tracks + patch * 0.032 + (grain[:, :, 0] - 79) / 1050, 0.37, 0.98
)
seams = Image.new("L", (WIDTH, HEIGHT))
d = ImageDraw.Draw(seams)
for _ in range(9 if args.return_leg else 27):
    xx = rng.uniform(-6.7, 6.7)
    mm = rng.uniform(START, END)
    points = []
    for _ in range(int(rng.integers(5, 18))):
        points.append(
            (
                round((xx + 7.2) * WIDTH / 14.4),
                round((mm - START) * HEIGHT / (END - START)),
            )
        )
        xx += rng.normal(0, 0.085)
        mm += rng.uniform(0.12, 0.36)
    d.line(points, fill=int(rng.integers(95, 195)), width=int(rng.integers(1, 4)))
seam = np.asarray(seams) / 255
base *= (1 - 0.46 * seam)[:, :, None]
rough *= 1 - 0.36 * seam
# The original reflector divider is at ±2.15 m. Outside the baked section the
# same marks remain geometry. Small aggregate cutouts erode the edges of paint.
paint_noise = rng.random((HEIGHT, WIDTH))
dist = np.abs(np.abs(x) - 2.15)
dash = np.abs((m + 4) % 8 - 4)
marked = (
    (dist < 0.083 + 0.012 * np.sin(m * 12))
    & (dash < 1.65)
    & (np.rint(m / 8) * 8 > START + 1.9)
    & (np.rint(m / 8) * 8 < END - 1.9)
)
paint = (
    np.clip(
        (0.81 + 0.17 * np.sin(m * 0.4)) * (paint_noise + 0.29)
        + 0.3
        - (dist / 0.082) ** 3 * 0.47,
        0,
        1,
    )
    * marked
)
base = base * (1 - paint[:, :, None]) + np.array([196, 189, 180]) * paint[:, :, None]
rough = rough * (1 - paint) + 0.69 * paint
surface = np.dstack([byte(base), byte(rough * 255)])
def join_edges(pixels, suffix):
    if not args.return_leg:
        return
    # Both atlas charts clamp along the ribbon. Mirror a narrow apron of the
    # real neighbouring texels, then taper to the independently ray-baked strip.
    hero_path = output / f"hero-tarmac{suffix}.webp"
    if not hero_path.exists():
        hero_path = ART / hero_path.name
    hero = np.asarray(Image.open(hero_path).convert("RGBA"))[::-1]
    count = round(0.8 * len(pixels) / (END - START))
    t = np.linspace(1, 0, count)[:, None, None]
    w = t * t * (3 - 2 * t)
    pixels[:count] = byte(pixels[:count] * (1-w) + hero[:-count-1:-1] * w)
    pixels[-count:] = byte(pixels[-count:] * (1-w[::-1]) + hero[:count][::-1] * w[::-1])

join_edges(surface, "")
Image.fromarray(surface[::-1]).save(
    output / f"{prefix}.webp", quality=82, method=6, alpha_quality=68
)

# Sample the exact game curve. Cast an orthographic sun ray from each lightmap
# texel through the renderer's actual guardrails, streetlamps and horizontal arms.
W, H = 160, 528 if args.return_leg else 1536
meters = list(START + (np.arange(H) + 0.5) * (END - START) / H)
rails = list(range(0, 240, 2))
lamps = list(range(7, 240, 21))
query = 'import {circuit} from "./apps/web/src/rush-circuit.ts"; import fs from "node:fs"; const q=JSON.parse(fs.readFileSync(0,"utf8")); console.log(JSON.stringify(q.map((m)=>{const t=(((m%240)+240)%240)/240,p=circuit.getPointAt(t),v=circuit.getTangentAt(t);return [p.x,p.y,p.z,Math.atan2(-v.x,-v.z)];})))'
result = subprocess.run(
    ["node", "--input-type=module", "-e", query],
    input=json.dumps(meters + rails + lamps),
    text=True,
    capture_output=True,
    check=True,
    cwd=ROOT,
)
poses = np.asarray(json.loads(result.stdout))
pose = poses[:H]
u = ((np.arange(W)[None, :] + 0.5) / W - 0.5) * 14.4
X = pose[:, 0, None] + np.cos(pose[:, 3, None]) * u
Y = pose[:, 1, None] + 0.025
Z = pose[:, 2, None] - np.sin(pose[:, 3, None]) * u
covered = np.zeros((H, W), bool)


def shadow(c, offset, y, size):
    cx, cy, cz, ang = c
    sn, cs = np.sin(ang), np.cos(ang)
    cx += cs * offset
    cz -= sn * offset
    cy += y
    # Reject only rows well beyond this box's maximum projected extent.
    horizon = 5 + max(size) + 5.5 * (cy - Y[:, 0] + size[1] / 2)
    rows = np.hypot(pose[:, 0] - cx, pose[:, 2] - cz) < np.maximum(0, horizon) + 7.2
    if not rows.any():
        return
    dx, dz = X[rows] - cx, Z[rows] - cz
    origin = [dx * cs - dz * sn, Y[rows] - cy, dx * sn + dz * cs]
    direction = [(41 * cs + 55 * sn) / 15, 1, (41 * sn - 55 * cs) / 15]
    low, high = 0.0, np.inf
    for o, v, sz in zip(origin, direction, size):
        if abs(v) < 1e-8:
            v = 1e-8
        a = (-sz / 2 - o) / v
        b = (sz / 2 - o) / v
        low = np.maximum(low, np.minimum(a, b))
        high = np.minimum(high, np.maximum(a, b))
    covered[rows] |= high >= low


for c in poses[H : H + len(rails)]:
    for side in (-1, 1):
        shadow(c, side * 7.42, 0.41, (0.15, 0.78, 2.65))
for c in poses[H + len(rails) :]:
    for side in (-1, 1):
        shadow(c, side * 7.82, 3.05, (0.13, 6.1, 0.14))
        shadow(c, side * 7.34, 5.95, (1.18, 0.12, 0.14))
# Ray-test the actual placed GLB triangles, not silhouettes guessed from its boxes.
city_root = args.city_root.resolve()
city_module = city_root / "apps/web/src/rush-hero-city.ts"
glb = city_root / "apps/web/public/rush-art/hero-city.glb"
indirect = np.zeros((H, W, 4))
indirect[:, :, 3] = 1
retail = np.zeros((H, W))
canopy = np.zeros((H, W))
if not args.fixtures_only:
    if not city_module.is_file() or not glb.is_file():
        parser.error(
            "District meshes missing. Supply --city-root pointing to the city checkout, or --fixtures-only."
        )
    site_query = "const {heroCitySites} = await import(process.argv[1]); console.log(JSON.stringify(heroCitySites));"
    sites = json.loads(
        subprocess.check_output(
            ["node", "--import", "tsx", "--input-type=module", "-e", site_query, str(city_module)],
            cwd=ROOT,
        )
    )
    result = subprocess.check_output(
        ["node", "--input-type=module", "-e", query],
        input=json.dumps([r[1] for r in sites]),
        text=True,
        cwd=ROOT,
    )
    locations = []
    for (name, _, offset, base, yaw, scale), (cx, cy, cz, ang) in zip(
        sites, json.loads(result)
    ):
        locations.append(
            [
                name,
                cx + np.cos(ang) * offset,
                cy + base,
                cz - np.sin(ang) * offset,
                ang + yaw,
                scale,
            ]
        )
    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp)
        (stage / "locations.json").write_text(json.dumps(locations))
        # Match the atlas used by the GLB runtime in the selected checkout.
        leaf_ref = re.search(r'\bconst foliage\s*=[^;]*?loadMap\(\s*"(/rush-art/[\w.-]+\.webp)"\s*,\s*true\s*\)', city_module.read_text())
        if not leaf_ref:
            parser.error("Cannot determine the runtime elm cutout atlas from the district source.")
        leaf_file = city_root / "apps/web/public" / leaf_ref[1].lstrip("/")
        if not leaf_file.is_file():
            parser.error(f"Missing runtime elm cutout atlas: {leaf_ref[1]}")
        np.save(stage / "foliage.npy", np.asarray(Image.open(leaf_file).convert("RGBA"))[:, :, 3])
        np.save(
            stage / "samples.npy",
            np.stack(np.broadcast_arrays(X, Y, Z), axis=2).astype("float32"),
        )
        # The supplemental trunks/crowns are instanced at runtime, outside the GLB.
        if (city_root / "apps/web/src/rush-bend-grove.ts").is_file():
            subprocess.run(["node", "--import", "tsx",
                str(ROOT / "docs/art-pipeline/export-grove-casters.mjs"),
                str(city_root), str(stage / "grove.json")], cwd=ROOT, check=True)
            for mesh in json.loads((stage / "grove.json").read_text()):
                if mesh["cutout"]:
                    source = city_root / "apps/web/public" / mesh["cutout"].lstrip("/")
                    np.save(stage / (source.stem + ".npy"), np.asarray(Image.open(source).convert("RGBA"))[:, :, 3])
        subprocess.run(
            [
                "blender",
                "-b",
                "-t",
                "2",
                "--python-exit-code",
                "31",
                "-P",
                str(ROOT / "docs/art-pipeline/trace-hero-city.py"),
                "--",
                str(stage),
                str(glb),
            ],
            check=True,
        )
        canopy = gaussian_filter((~covered & np.load(stage / "canopy-sun.npy")).astype(float), 0.9)
        covered |= np.load(stage / "occlusion.npy")
        retail_gi = np.load(stage / "retail.npy")
        retail = zoom(retail_gi, (H / retail_gi.shape[0], W / retail_gi.shape[1]), order=1, mode="nearest")
        gi = np.load(stage / "indirect.npy")
        indirect = zoom(gi, (H / gi.shape[0], W / gi.shape[1], 1), order=1, mode="nearest")
else:
    print("Requested roadside fixtures only; no district mesh shadows.")
light_sun = 1 - gaussian_filter(covered.astype(float), 0.9) * 0.94
M = np.array(meters)[:, None]
warm = np.zeros((H, W))
for lm in lamps:
    local = lm - 240 if lm >= 240 + START else lm
    if not START + 4.5 < local < END - 4.5:
        continue
    distance = (M - local) / 3.4
    warm += np.exp(-(distance**2) - ((np.abs(u) - 5.7) / 1.3) ** 2) * 0.84
cool = np.zeros((H, W))
# The actual purple chevron panels are placed by addRushWayfinding (see marker contract).
for lm in range(3, 240, 16):
    local = lm - 240 if lm >= 240 + START else lm
    cool += np.exp(-(((M - local) / 1.95) ** 2) - ((np.abs(u) - 6.94) / 1.15) ** 2)
# Pack diffuse bounce, visible sky and pools in linear irradiance. Square root
# encoding retains detail in low-light asphalt at eight bits per channel. Alpha
# isolates the low sun so paint/aggregate highlights also disappear in shade.
sky = indirect[:, :, 3, None] * np.array([0.32, 0.47, 0.79])
bounce = indirect[:, :, :3] * np.array([1.55, 0.81, 0.42])
# Backlit leaf masses soften the cold cast with diffuse green-gold scatter;
# unlike changing the direct-sun alpha this never restores a hard solar glint.
bounce += (canopy * indirect[:, :, 3])[:, :, None] * [0.15, 0.17, 0.045]
pools = warm[:, :, None] * [0.85, 0.34, 0.095] + cool[:, :, None] * [0.38, 0.12, 0.93]
# One warm showroom term replaces the former hand-painted shop station
# masks. Keep the violet rail shoulders narrow; neither needs a runtime light.
pools += retail[:, :, None] * [10.5, 4.7, 1.55]
if not args.return_leg and not args.fixtures_only:
    rail_spill = np.exp(-((np.abs(u) - 6.73) / 0.60) ** 2) * cool
    apron = np.clip(np.minimum(M - START, END - M) - 1.0, 0, 1)
    pools += (rail_spill * apron)[:, :, None] * [0.20, 0.05, 0.39]
packed = np.sqrt(np.clip((sky + bounce + pools) / 2, 0, 1))
light = np.dstack([byte(packed * 255), byte(light_sun * 255)])
join_edges(light, "-light")
Image.fromarray(light[::-1]).save(
    output / f"{prefix}-light.webp", lossless=True, method=6
)
print(
    f"direct-sun occlusion {(1 - light_sun).mean():.3f}; roughness {rough.min():.3f}–{rough.max():.3f}"
)
