"""Repack the unchanged ImageGen originals; Pillow is only used at authoring time."""
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[2]
source = root / "art/source/almaty-recovered/vfx"
out = root / "apps/web/public/rush-art"
def save(image, name, quality):
    image.save(out / ("feel-" + name + ".webp"), quality=quality, method=6)

def neutral(image):
    grey = ImageOps.grayscale(image)
    return Image.merge("RGBA", (grey, grey, grey, image.getchannel("A")))

# +V is down-track from the exhaust root: flipY on load puts the left/root
# of the original at the bottom of the texture and thus at v=0.
plume = neutral(Image.open(source / "plume.png").crop((122, 260, 2050, 460)))
jet = plume.transpose(Image.Transpose.ROTATE_90).resize((64, 384), Image.Resampling.LANCZOS)
save(jet, "jets", 87)
haze = neutral(Image.open(source / "haze.png").crop((25, 346, 1218, 966)))
# The right-hand plume is reused as a narrow hot shard in the same particle draw.
atlas = Image.new("RGBA", (384, 192))
atlas.paste(haze.resize((192, 112), Image.Resampling.LANCZOS), (0, 40))
shard = plume.resize((168, 32), Image.Resampling.LANCZOS).rotate(38, resample=Image.Resampling.BICUBIC, expand=True)
atlas.paste(shard, (192 + (192-shard.width)//2, (192-shard.height)//2))
save(atlas, "contact", 84)
pad = Image.open(source / "accelerator.png").resize((256, 384), Image.Resampling.LANCZOS)
save(pad, "accelerator", 86)
