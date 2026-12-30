#!/usr/bin/env python3
"""Download free Pexels photos (Pexels License) and export responsive local WebP crops.

Original 2400px-wide JPEGs are cached in .asset-cache/originals/ (ignored by git via
.asset-cache/ and never committed). Only missing originals are downloaded from
images.pexels.com (first run needs network access; later runs reuse the cache and work
offline). Original source JPEGs are never modified.

Requirements: Python >= 3.10, Pillow >= 9.1 (uses Image.Resampling.LANCZOS, WebP support).
Reference environment: Python 3.10.6, Pillow 12.0.0.

After regenerating WebP crops, stdout prints a JSON manifest (UTF-8, LF newlines) with
file/src/width/height/bytes for each variant. WebP byte counts can shift across
Pillow/libwebp versions, so update those fields in src/lib/storyVisuals.ts to match,
then rerun scripts/generate-story-inline-visuals.py to refresh inline offline bundles.
"""

import json
import os
import urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'story-visuals')
CACHE_DIR = os.path.join(ROOT, '.asset-cache', 'originals')

PHOTOS = [
    {
        'scene': 'cover', 'id': 37323039, 'author': 'Letícia Alvares',
        'url': 'https://images.pexels.com/photos/37323039/pexels-photo-37323039/free-photo-of-open-journal-on-wooden-table-by-a-window.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'cover-journal-window',
        'desktop': (1280, 1600, 0.50, 0.56, 80),
        'mobile': (960, 1200, 0.50, 0.57, 80),
    },
    {
        'scene': 'ritual', 'id': 4997826, 'author': 'Rachel Claire',
        'url': 'https://images.pexels.com/photos/4997826/pexels-photo-4997826.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'ritual-coffee-pour',
        'desktop': (1600, 1067, 0.44, 0.50, 80),
        'mobile': (960, 1200, 0.42, 0.50, 80),
    },
    {
        'scene': 'night', 'id': 30231780, 'author': 'Olaseni Omoare',
        'url': 'https://images.pexels.com/photos/30231780/pexels-photo-30231780/free-photo-of-moody-workspace-with-laptop-and-lamp.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'night-desk-lamp',
        'desktop': (1200, 1500, 0.42, 0.68, 80),
        'mobile': (960, 1200, 0.42, 0.68, 80),
    },
    {
        'scene': 'ordinary-day', 'id': 15352508, 'author': 'Emmanuel Codden',
        'url': 'https://images.pexels.com/photos/15352508/pexels-photo-15352508/free-photo-of-a-bicycle-by-the-wall-in-town.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'ordinary-day-bicycle',
        'desktop': (1600, 1067, 0.42, 0.52, 75),
        'mobile': (960, 1200, 0.30, 0.56, 75),
    },
    {
        'scene': 'footprint', 'id': 18492252, 'author': 'Darya Grey_Owl',
        'url': 'https://images.pexels.com/photos/18492252/pexels-photo-18492252/free-photo-of-table-in-train.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'footprint-train-window',
        'desktop': (1200, 1500, 0.50, 0.56, 80),
        'mobile': (960, 1200, 0.50, 0.57, 80),
    },
    {
        'scene': 'objects', 'id': 29828535, 'author': 'Abdul basit',
        'url': 'https://images.pexels.com/photos/29828535/pexels-photo-29828535/free-photo-of-traditional-cobbler-repairing-old-shoe-in-workshop.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'objects-cobbler-repair',
        'desktop': (1440, 1440, 0.46, 0.50, 76),
        'mobile': (960, 1200, 0.48, 0.60, 80),
    },
    {
        'scene': 'rescue', 'id': 15050454, 'author': 'Eky Rima Nurya Ganda',
        'url': 'https://images.pexels.com/photos/15050454/pexels-photo-15050454/free-photo-of-ceramic-object-on-display.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'rescue-kintsugi-gold',
        'desktop': (1200, 1600, 0.52, 0.50, 80),
        'mobile': (960, 1280, 0.52, 0.50, 80),
    },
    {
        'scene': 'keep-release', 'id': 7794456, 'author': 'Monstera Production',
        'url': 'https://images.pexels.com/photos/7794456/pexels-photo-7794456.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'keep-release-drawers',
        'desktop': (1600, 1067, 0.50, 0.50, 80),
        'mobile': (960, 1200, 0.48, 0.50, 80),
    },
    {
        'scene': 'memory', 'id': 10834124, 'author': 'Nur Yilmaz',
        'url': 'https://images.pexels.com/photos/10834124/pexels-photo-10834124.jpeg?auto=compress&cs=tinysrgb&w=2400',
        'slug': 'memory-wax-seal-letter',
        'desktop': (1200, 1500, 0.42, 0.48, 75),
        'mobile': (960, 1200, 0.42, 0.48, 75),
    },
]


def cover_crop(im, tw, th, fx, fy):
    w, h = im.size
    scale = max(tw / w, th / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    cx, cy = fx * nw, fy * nh
    x0 = min(max(0, int(round(cx - tw / 2))), nw - tw)
    y0 = min(max(0, int(round(cy - th / 2))), nh - th)
    return resized.crop((x0, y0, x0 + tw, y0 + th))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(CACHE_DIR, exist_ok=True)
    result = {}
    for item in PHOTOS:
        raw_path = os.path.join(CACHE_DIR, f"{item['id']}.jpg")
        if not os.path.exists(raw_path):
            req = urllib.request.Request(item['url'], headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=60) as resp, open(raw_path, 'wb') as out:
                out.write(resp.read())
        src = Image.open(raw_path).convert('RGB')
        result[item['scene']] = {}
        for variant in ('desktop', 'mobile'):
            tw, th, fx, fy, quality = item[variant]
            cropped = cover_crop(src, tw, th, fx, fy)
            name = f"{item['slug']}-{variant}.webp"
            out_path = os.path.join(OUT_DIR, name)
            cropped.save(out_path, 'WEBP', quality=quality, method=6)
            result[item['scene']][variant] = {
                'file': f'story-visuals/{name}',
                'src': f'/story-visuals/{name}',
                'width': cropped.width,
                'height': cropped.height,
                'bytes': os.path.getsize(out_path),
            }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    import sys
    sys.stdout.reconfigure(encoding='utf-8', newline='\n')
    main()
