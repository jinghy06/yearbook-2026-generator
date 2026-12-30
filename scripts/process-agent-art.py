"""Convert the flat painted agent-report artwork to lightweight WebP assets."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "art-src" / "flat"
DST = ROOT / "public" / "museum-art"
DST.mkdir(parents=True, exist_ok=True)

KEYS = [
    "cover", "beginning", "ritual", "night", "ordinary-day", "footprint",
    "objects", "delegation", "rescue", "keep-release", "memory", "signature",
]
# These two scenes use their data visualization as the hero; the artwork is only a small accent.
FALLBACKS = {"ritual": "beginning", "footprint": "ordinary-day"}

for key in KEYS:
    source_key = key if (SRC / f"{key}.png").exists() else FALLBACKS[key]
    image = Image.open(SRC / f"{source_key}.png").convert("RGBA")
    alpha = image.getchannel("A")
    bbox = alpha.point(lambda value: 255 if value > 8 else 0).getbbox()
    if bbox:
        left, top, right, bottom = bbox
        pad = int(max(right - left, bottom - top) * 0.035)
        image = image.crop((
            max(0, left - pad), max(0, top - pad),
            min(image.width, right + pad), min(image.height, bottom + pad),
        ))
    side = max(image.width, image.height)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
    canvas = canvas.resize((960, 960), Image.Resampling.LANCZOS)
    output = DST / f"{key}.webp"
    canvas.save(output, "WEBP", quality=84, method=6)
    print(f"{key}: {output.stat().st_size // 1024} KB (source: {source_key})")
