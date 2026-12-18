"""Bake JAMZO's four original midnight facade elevations. Offline only: Python + Pillow."""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CELL, W, H = 160, 640, 384
image = Image.new("RGB", (W, H))
draw = ImageDraw.Draw(image)
rng = Random(53091)
styles = [
    # spandrel, mullion, glass, west reflection, occupied office
    ((59, 61, 69), (123, 120, 112), (28, 48, 64), (126, 121, 138), (228, 175, 106)),
    ((51, 65, 68), (130, 141, 133), (25, 53, 60), (121, 154, 146), (205, 180, 129)),
    ((87, 73, 70), (152, 124, 99), (43, 54, 70), (148, 135, 147), (232, 172, 110)),
    ((59, 56, 76), (90, 91, 115), (26, 41, 58), (109, 126, 159), (214, 182, 137)),
]

def mix(a, b, weight):
    return tuple(round(x + (y - x) * weight) for x, y in zip(a, b))

for style, (frame, mullion, glass, sky, warm) in enumerate(styles):
    left = style * CELL
    draw.rectangle((left, 0, left + CELL - 1, H - 1), fill=frame)
    cols = [8, 5, 6, 10][style]
    for floor in range(16):
        y = 24 * floor
        # A cluster is a room, not a checkerboard of unrelated glowing panes.
        occupied = rng.randrange(-1, cols + 3)
        for bay in range(cols):
            x, right = left + CELL * bay // cols, left + CELL * (bay + 1) // cols
            lit = occupied <= bay < occupied + 2 and rng.random() < 0.92
            is_pier = (style == 2 and bay in (0, 3))
            if is_pier:
                draw.rectangle((x, y, x + 4, y + 23), fill=mullion)
            lip = 5 if is_pier else 2
            horizon = max(0, 1 - abs(floor - 6 + 0.25 * bay) / 12)
            base = mix(glass, sky, 0.10 + horizon * (0.45 if not lit else 0.13))
            if lit:
                base = mix(warm, (250, 215, 159), rng.uniform(0, 0.5))
            for sub in range(19):
                reflection = (1 - sub / 20) * (0.2 if not lit else 0.3)
                draw.line((x + lip, y + 2 + sub, right - 2, y + 2 + sub),
                          fill=mix(base, sky if not lit else frame, reflection))
            if lit:
                draw.line((x + lip, y + 5, right - 3, y + 5), fill=mix(base, (255, 234, 191), 0.5))
                draw.rectangle((x + lip + 2, y + 16, x + lip + 6, y + 19), fill=mix(base, frame, 0.38))
        draw.line((left, y + 23, left + CELL - 1, y + 23), fill=mix(frame, mullion, 0.62))
    for i in range(1, cols):
        x = left + CELL * i // cols
        draw.line((x, 0, x, H - 1), fill=mullion)
    # All edges fall on solid frames so filtering at atlas seams stays subtle.
    draw.rectangle((left, 0, left + 1, H - 1), fill=frame)
    draw.rectangle((left + CELL - 2, 0, left + CELL - 1, H - 1), fill=frame)
image.save(ROOT / "apps/web/public/tower-rush/skyline-district.webp", quality=88, method=6)
