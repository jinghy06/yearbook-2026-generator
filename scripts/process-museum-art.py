"""Normalize AI-generated museum artifact PNGs into square trimmed WebP assets.

Run from repo root after art-src/*.png are generated:
    python scripts/process-museum-art.py
Writes public/museum-art/<key>.webp (960x960 RGBA) and badge-bg.webp (1080x1620 RGB).
"""
from pathlib import Path
from PIL import Image

SRC = Path('art-src')
DST = Path('public/museum-art')
DST.mkdir(parents=True, exist_ok=True)

KEYS = ['cover', 'beginning', 'ritual', 'night', 'ordinary-day', 'footprint',
        'objects', 'delegation', 'rescue', 'keep-release', 'memory', 'signature']

for key in KEYS:
    p = SRC / f'{key}.png'
    if not p.exists():
        print(f'skip missing {key}')
        continue
    im = Image.open(p).convert('RGBA')
    alpha = im.getchannel('A')
    # threshold near-invisible pixels for cleaner bbox
    mask = alpha.point(lambda v: 255 if v > 8 else 0)
    bbox = mask.getbbox()
    if bbox:
        l, t, r, b = bbox
        w, h = r - l, b - t
        pad = int(max(w, h) * 0.035)
        l, t = max(0, l - pad), max(0, t - pad)
        r, b = min(im.width, r + pad), min(im.height, b + pad)
        im = im.crop((l, t, r, b))
    side = max(im.width, im.height)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    canvas = canvas.resize((960, 960), Image.Resampling.LANCZOS)
    out = DST / f'{key}.webp'
    canvas.save(out, 'WEBP', quality=86, method=6)
    print(key, out.stat().st_size // 1024, 'KB')

bg = SRC / 'badge-bg.png'
if bg.exists():
    im = Image.open(bg).convert('RGB')
    im.thumbnail((1080, 1620), Image.Resampling.LANCZOS)
    im.save(DST / 'badge-bg.webp', 'WEBP', quality=86, method=6)
    print('badge-bg', (DST / 'badge-bg.webp').stat().st_size // 1024, 'KB')
