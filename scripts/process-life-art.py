"""Trim the four generated life illustrations and map them to stable scene assets."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'public' / 'museum-art-src'
TARGET = ROOT / 'public' / 'museum-art'
TARGET.mkdir(parents=True, exist_ok=True)
MAPPING = {
    'consumption': 'beginning',
    'exercise': 'ritual',
    'travel': 'footprint',
    'learning': 'rescue',
}

for source_name, scene_key in MAPPING.items():
    image = Image.open(SOURCE / f'{source_name}.png').convert('RGBA')
    alpha = image.getchannel('A').point(lambda value: 255 if value > 8 else 0)
    box = alpha.getbbox()
    if box:
        left, top, right, bottom = box
        pad = int(max(right - left, bottom - top) * 0.035)
        image = image.crop((max(0, left - pad), max(0, top - pad), min(image.width, right + pad), min(image.height, bottom + pad)))
    side = max(image.size)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
    canvas = canvas.resize((960, 960), Image.Resampling.LANCZOS)
    output = TARGET / f'{scene_key}.webp'
    canvas.save(output, 'WEBP', quality=86, method=6)
    print(f'{source_name} -> {scene_key}: {output.stat().st_size // 1024} KB')
