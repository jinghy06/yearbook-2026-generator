#!/usr/bin/env python3
"""Generate original Pillow/numpy story artworks and paper texture into public/story-visuals/.

Pure procedural drawing (no image model, no network access, no third-party image input).
Requirements: Python >= 3.10, Pillow >= 9.1 (uses Image.Resampling.LANCZOS, WebP support),
numpy. Reference environment: Python 3.10.6, Pillow 12.0.0, numpy 2.2.6.

Fixed random seeds are used for all 3 scene artworks (desktop/mobile) and the paper
texture, so layouts repeat deterministically on the same Pillow/numpy/libwebp stack.
WebP file bytes can still vary slightly across Pillow/libwebp versions; if you regenerate,
sync the width/height/bytes fields in src/lib/storyVisuals.ts and rerun
scripts/generate-story-inline-visuals.py.

Paper texture note: mottle/fbm noise is Fourier-filtered periodic noise, so the tonal
mottle repeats seamlessly at 1024x1024 borders, but fiber strokes are drawn on a flat
overlay without wrapping across edges; a 2D tile grid can show faint fiber breaks at
seams. The texture asset is registered in STORY_VISUAL_TEXTURES; the React UI and
story HTML currently render solid paper colors (#F4F0E6 / #FAF7F0) rather than tiling it.

Stdout manifest is UTF-8 JSON with LF newlines.
"""

import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'story-visuals')
os.makedirs(OUT_DIR, exist_ok=True)

PAPER = (244, 240, 230)
PAPER_WARM = (240, 233, 218)
INK = (23, 25, 22)
GREEN = (29, 78, 69)
RED = (200, 62, 43)


def tileable_noise(w, h, sigma, rng):
    n = rng.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    filt = np.exp(-(fx * fx + fy * fy) / (2 * sigma * sigma))
    out = np.fft.irfft2(np.fft.rfft2(n) * filt, s=(h, w))
    out -= out.mean()
    std = out.std()
    return out / (std if std > 1e-8 else 1.0)


def fbm(w, h, rng, scales=(40, 14, 4, 1.2), weights=(0.55, 0.25, 0.13, 0.07)):
    acc = np.zeros((h, w), dtype=np.float64)
    for s, wt in zip(scales, weights):
        acc += wt * tileable_noise(w, h, s / min(w, h), rng)
    return acc


def make_paper(w, h, base, rng, strength=1.0, fibers=True):
    mottle = fbm(w, h, rng)
    fine = rng.standard_normal((h, w))
    arr = np.zeros((h, w, 3), dtype=np.float64)
    shade = 1.0 + (0.028 * mottle + 0.012 * fine) * strength
    for c in range(3):
        arr[:, :, c] = base[c] * shade
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')
    if fibers:
        overlay = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(overlay)
        for _ in range(int(w * h / 650)):
            x = rng.uniform(0, w)
            y = rng.uniform(0, h)
            length = rng.uniform(6, 26)
            ang = rng.uniform(0, math.pi * 2)
            dx, dy = math.cos(ang) * length, math.sin(ang) * length
            col = (120, 104, 78, int(rng.integers(8, 20))) if rng.random() < 0.7 else (255, 252, 242, 22)
            d.line([(x, y), (x + dx * 0.5, y + dy * 0.5 + rng.uniform(-2, 2)), (x + dx, y + dy)], fill=col, width=1)
        img = Image.alpha_composite(img.convert('RGBA'), overlay).convert('RGB')
    return img


def rough_poly(pts, rng, step=14.0, jitter=1.4):
    out = []
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        dist = math.hypot(x1 - x0, y1 - y0)
        segs = max(1, int(dist / step))
        nx, ny = (-(y1 - y0) / dist, (x1 - x0) / dist) if dist > 1e-6 else (0, 0)
        for s in range(segs):
            t = s / segs
            off = rng.uniform(-jitter, jitter)
            out.append((x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off))
    return out


def cubic_bezier(p0, p1, p2, p3, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def apply_ink(paper, mask, color, rng, mottle_strength=0.16, blur=0.7):
    w, h = paper.size
    noise = fbm(w, h, rng, scales=(18, 6, 1.5), weights=(0.5, 0.3, 0.2))
    density = np.clip(0.93 + noise * mottle_strength * 0.5, 0.68, 1.0)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), dtype=np.float64) / 255.0
    alpha = np.clip(m * density, 0, 1)[:, :, None]
    p = np.asarray(paper, dtype=np.float64)
    c = np.array(color, dtype=np.float64)[None, None, :]
    out = p * (1 - alpha) + c * alpha
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def save_webp(img, name, quality=80):
    path = os.path.join(OUT_DIR, name)
    img.save(path, 'WEBP', quality=quality, method=6)
    return {'file': f'story-visuals/{name}', 'src': f'/story-visuals/{name}', 'width': img.width, 'height': img.height, 'bytes': os.path.getsize(path)}


def leaf_mask(w, h, base_pt, tip_pt, width, bend, rng):
    bx, by = base_pt
    tx, ty = tip_pt
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    nx, ny = -uy, ux
    mx, my = bx + dx * 0.5 + nx * bend, by + dy * 0.5 + ny * bend
    left_c1 = (bx + dx * 0.18 + nx * (width * 0.9), by + dy * 0.18 + ny * (width * 0.9))
    left_c2 = (tx - dx * 0.28 + nx * (width * 0.55), ty - dy * 0.28 + ny * (width * 0.55))
    right_c1 = (tx - dx * 0.32 - nx * (width * 0.48), ty - dy * 0.32 - ny * (width * 0.48))
    right_c2 = (bx + dx * 0.22 - nx * (width * 0.85), by + dy * 0.22 - ny * (width * 0.85))
    side1 = cubic_bezier(base_pt, left_c1, left_c2, tip_pt, 50)
    side2 = cubic_bezier(tip_pt, right_c1, right_c2, base_pt, 50)
    poly = rough_poly(side1 + side2[1:-1], rng, step=12, jitter=1.6)
    m = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(m)
    d.polygon(poly, fill=255)
    # carved midrib and veins (negative space)
    spine = cubic_bezier(base_pt, (mx - nx * width * 0.1, my - ny * width * 0.1), (mx + nx * width * 0.12, my + ny * width * 0.12), tip_pt, 40)
    vein_w = max(3, int(width * 0.065))
    d.line(spine[:-4], fill=0, width=vein_w)
    for t_idx in (10, 18, 26):
        px, py = spine[t_idx]
        for sign in (1, -1):
            end_x = px + dx * 0.11 + nx * sign * width * 0.42
            end_y = py + dy * 0.11 + ny * sign * width * 0.42
            d.line([(px, py), (end_x, end_y)], fill=0, width=max(2, int(vein_w * 0.65)))
    return m


def gen_beginning(w, h, seed, name):
    rng = np.random.default_rng(seed)
    paper = make_paper(w, h, PAPER, rng)
    S = min(w, h)
    cx = w * 0.50
    horizon_y = h * 0.72

    # faint risograph background wash block (soft warm tint rectangle with rough edge)
    wash = Image.new('L', (w, h), 0)
    wd = ImageDraw.Draw(wash)
    wash_pts = [(w * 0.12, h * 0.11), (w * 0.88, h * 0.10), (w * 0.89, horizon_y - 6), (w * 0.11, horizon_y - 4)]
    wd.polygon(rough_poly(wash_pts, rng, step=18, jitter=2.0), fill=46)
    paper = apply_ink(paper, wash, RED, rng, mottle_strength=0.3, blur=1.2)

    # vermilion sun disc + registration offset halo
    sun_cx, sun_cy = cx + (w * 0.04), h * 0.30
    sun_r = S * 0.185
    halo = Image.new('L', (w, h), 0)
    ImageDraw.Draw(halo).ellipse([sun_cx - sun_r + 7, sun_cy - sun_r + 5, sun_cx + sun_r + 7, sun_cy + sun_r + 5], fill=95)
    paper = apply_ink(paper, halo, GREEN, rng, mottle_strength=0.2)

    sun = Image.new('L', (w, h), 0)
    ImageDraw.Draw(sun).ellipse([sun_cx - sun_r, sun_cy - sun_r, sun_cx + sun_r, sun_cy + sun_r], fill=255)
    paper = apply_ink(paper, sun, RED, rng, mottle_strength=0.18)

    # carved sun rays (short irregular dashes around disc)
    rays = Image.new('L', (w, h), 0)
    rd = ImageDraw.Draw(rays)
    for i in range(28):
        ang = i * (2 * math.pi / 28) + rng.uniform(-0.03, 0.03)
        if 1.05 < ang < 2.05:  # leave breathing room below near sprout tip
            continue
        r0 = sun_r * rng.uniform(1.18, 1.24)
        r1 = r0 + S * rng.uniform(0.025, 0.055)
        p0 = (sun_cx + math.cos(ang) * r0, sun_cy + math.sin(ang) * r0)
        p1 = (sun_cx + math.cos(ang) * r1, sun_cy + math.sin(ang) * r1)
        rd.line([p0, p1], fill=210, width=max(3, int(S * 0.006)))
    paper = apply_ink(paper, rays, RED, rng, mottle_strength=0.2)

    # soil / ground carved horizontal strokes
    ground = Image.new('L', (w, h), 0)
    gd = ImageDraw.Draw(ground)
    band_pts = [(w * 0.08, horizon_y), (w * 0.92, horizon_y - 3), (w * 0.90, horizon_y + h * 0.055), (w * 0.10, horizon_y + h * 0.058)]
    gd.polygon(rough_poly(band_pts, rng, step=10, jitter=2.2), fill=255)
    # carved hatch gaps inside ground band
    for _ in range(42):
        gx = rng.uniform(w * 0.1, w * 0.88)
        gy = rng.uniform(horizon_y + 8, horizon_y + h * 0.045)
        gl = rng.uniform(18, 70)
        gd.line([(gx, gy), (gx + gl, gy + rng.uniform(-2, 2))], fill=0, width=max(2, int(S * 0.003)))
    paper = apply_ink(paper, ground, INK, rng, mottle_strength=0.15)

    # red horizon accent line below ground
    red_line = Image.new('L', (w, h), 0)
    ImageDraw.Draw(red_line).line([(w * 0.14, horizon_y + h * 0.082), (w * 0.86, horizon_y + h * 0.079)], fill=235, width=max(4, int(S * 0.006)))
    paper = apply_ink(paper, red_line, RED, rng, mottle_strength=0.18)

    # stem
    stem_base = (cx, horizon_y + h * 0.012)
    stem_top = (cx - w * 0.012, h * 0.43)
    stem_pts = cubic_bezier(stem_base, (cx + w * 0.025, h * 0.63), (cx - w * 0.04, h * 0.52), stem_top, 60)
    stem_mask = Image.new('L', (w, h), 0)
    sd = ImageDraw.Draw(stem_mask)
    sd.line(stem_pts, fill=255, width=max(10, int(S * 0.024)), joint='curve')
    r_stem = max(5, int(S * 0.012))
    sd.ellipse([stem_top[0] - r_stem, stem_top[1] - r_stem, stem_top[0] + r_stem, stem_top[1] + r_stem], fill=255)
    paper = apply_ink(paper, stem_mask, GREEN, rng, mottle_strength=0.16)

    # two big leaves + small unfurling top leaf
    leaf_l = leaf_mask(w, h, stem_pts[30], (cx - w * 0.27, h * 0.40), S * 0.085, -S * 0.05, rng)
    leaf_r = leaf_mask(w, h, stem_pts[36], (cx + w * 0.26, h * 0.35), S * 0.09, S * 0.05, rng)
    paper = apply_ink(paper, leaf_l, GREEN, rng, mottle_strength=0.17)
    paper = apply_ink(paper, leaf_r, GREEN, rng, mottle_strength=0.17)

    leaf_t = leaf_mask(w, h, stem_top, (cx + w * 0.075, h * 0.34), S * 0.052, S * 0.02, rng)
    paper = apply_ink(paper, leaf_t, GREEN, rng, mottle_strength=0.16)

    # small scattered print speckles
    speck = Image.new('L', (w, h), 0)
    spd = ImageDraw.Draw(speck)
    for _ in range(60):
        x = rng.uniform(w * 0.1, w * 0.9)
        y = rng.uniform(horizon_y - h * 0.06, horizon_y + h * 0.1)
        r = rng.uniform(1.2, 3.0)
        spd.ellipse([x - r, y - r, x + r, y + r], fill=int(rng.integers(60, 180)))
    paper = apply_ink(paper, speck, INK, rng, mottle_strength=0.2)
    return save_webp(paper, name, quality=84)


def gen_delegation(w, h, seed, name):
    rng = np.random.default_rng(seed)
    paper = make_paper(w, h, PAPER, rng)
    S = min(w, h)

    # halftone dot patch in top-left and bottom-right corners for screenprint character
    ht = Image.new('L', (w, h), 0)
    hd = ImageDraw.Draw(ht)
    step = max(10, int(S * 0.018))
    for yy in range(int(h * 0.08), int(h * 0.42), step):
        for xx in range(int(w * 0.06), int(w * 0.34), step):
            dist = math.hypot((xx - w * 0.06) / w, (yy - h * 0.08) / h)
            r = max(0.0, (0.22 - dist) * S * 0.045)
            if r > 0.8:
                hd.ellipse([xx - r, yy - r, xx + r, yy + r], fill=150)
    paper = apply_ink(paper, ht, GREEN, rng, mottle_strength=0.2)

    layer_size = int(max(w, h) * 1.3)
    lw, lh = layer_size, layer_size

    n_bands = 6
    band_w = int(S * 0.105)
    gap = band_w * 0.42
    total_span = n_bands * band_w + (n_bands - 1) * gap
    start = (lw - total_span) / 2

    weave_layer = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))

    # Direct full-size band mask approach for clean geometry
    def band_rgba_full(vertical, pos, color):
        mask = Image.new('L', (lw, lh), 0)
        md = ImageDraw.Draw(mask)
        ext = total_span + S * 0.06
        if vertical:
            md.rectangle([pos, (lw - ext) / 2, pos + band_w, (lh + ext) / 2], fill=255)
        else:
            md.rectangle([(lw - ext) / 2, pos, (lw + ext) / 2, pos + band_w], fill=255)
        # horizontal texture lines in band (carved darker/lighter stripes via alpha)
        tex = Image.new('L', (lw, lh), 0)
        td = ImageDraw.Draw(tex)
        for k in range(18):
            off = band_w * (k + 0.5) / 18
            if vertical:
                td.line([(pos + off, (lh - ext) / 2), (pos + off, (lh + ext) / 2)], fill=255, width=2)
            else:
                td.line([((lw - ext) / 2, pos + off), ((lw + ext) / 2, pos + off)], fill=255, width=2)
        m_arr = np.asarray(mask, dtype=np.float64) / 255.0
        t_arr = np.asarray(tex, dtype=np.float64) / 255.0
        noise = fbm(lw, lh, rng, scales=(14, 4, 1.3), weights=(0.5, 0.3, 0.2))
        alpha = m_arr * (0.94 - 0.12 * t_arr) * np.clip(1 + noise * 0.08, 0.8, 1.05)
        # frayed thread lines sticking out from ends
        fray_im = Image.new('L', (lw, lh), 0)
        fd = ImageDraw.Draw(fray_im)
        for k in range(13):
            off = band_w * (k + 0.5) / 13
            fl1 = rng.uniform(S * 0.02, S * 0.055)
            fl2 = rng.uniform(S * 0.02, S * 0.055)
            if vertical:
                y_top = (lh - ext) / 2
                y_bot = (lh + ext) / 2
                fd.line([(pos + off, y_top), (pos + off + rng.uniform(-4, 4), y_top - fl1)], fill=235, width=3)
                fd.line([(pos + off, y_bot), (pos + off + rng.uniform(-4, 4), y_bot + fl2)], fill=235, width=3)
            else:
                x_l = (lw - ext) / 2
                x_r = (lw + ext) / 2
                fd.line([(x_l, pos + off), (x_l - fl1, pos + off + rng.uniform(-4, 4))], fill=235, width=3)
                fd.line([(x_r, pos + off), (x_r + fl2, pos + off + rng.uniform(-4, 4))], fill=235, width=3)
        alpha = np.maximum(alpha, (np.asarray(fray_im, dtype=np.float64) / 255.0) * 0.95)
        out_arr = np.zeros((lh, lw, 4), dtype=np.uint8)
        out_arr[:, :, 0], out_arr[:, :, 1], out_arr[:, :, 2] = color
        out_arr[:, :, 3] = np.clip(alpha * 255, 0, 255).astype(np.uint8)
        return Image.fromarray(out_arr, 'RGBA'), mask

    # Composite weave on textured paper with checkerboard over-under
    # Convert red & green full layers once, then paste intersection cells in alternating order
    red_layers = []
    green_layers = []
    for i in range(n_bands):
        y = start + i * (band_w + gap)
        r_img, _ = band_rgba_full(False, y, RED)
        x = start + i * (band_w + gap)
        g_img, _ = band_rgba_full(True, x, GREEN)
        red_layers.append(r_img)
        green_layers.append(g_img)

    # Merge each color's bands into single image (non-overlapping)
    red_all = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
    green_all = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
    for r_img, g_img in zip(red_layers, green_layers):
        red_all = Image.alpha_composite(red_all, r_img)
        green_all = Image.alpha_composite(green_all, g_img)

    comp = weave_layer
    # draw horizontal red strips first then vertical green strips -> alternate intersections redrawn
    comp.alpha_composite(red_all)
    comp.alpha_composite(green_all)
    # Now red bands that should pass OVER at cells where (i+j)%2==1: redraw red strip within intersection box (+ margin)
    for i in range(n_bands):
        for j in range(n_bands):
            if (i + j) % 2 == 1:
                y = start + i * (band_w + gap)
                x = start + j * (band_w + gap)
                # slightly smaller than full cell to leave crisp seam, with tiny paper gap
                box = (int(x - 4), int(y - 4), int(x + band_w + 4), int(y + band_w + 4))
                patch = red_layers[i].crop(box)
                # paper separator halo behind patch edges
                comp.paste((244, 240, 230, 0), box)
                comp.alpha_composite(patch, (box[0], box[1]))
    # Re-draw thin paper gap lines around over-passing strips for woven clarity
    cd = ImageDraw.Draw(comp)
    gap_col = PAPER + (255,)
    for i in range(n_bands):
        for j in range(n_bands):
            y = start + i * (band_w + gap)
            x = start + j * (band_w + gap)
            if (i + j) % 2 == 1:
                # red over: vertical paper seam lines just outside red band on left/right
                cd.line([(x - 4, y), (x - 4, y + band_w)], fill=gap_col, width=4)
                cd.line([(x + band_w + 4, y), (x + band_w + 4, y + band_w)], fill=gap_col, width=4)
            else:
                # green over: horizontal paper seam lines just above/below green band
                cd.line([(x, y - 4), (x + band_w, y - 4)], fill=gap_col, width=4)
                cd.line([(x, y + band_w + 4), (x + band_w, y + band_w + 4)], fill=gap_col, width=4)

    angle = -16 if w > h else -12
    rotated = comp.rotate(angle, resample=Image.BICUBIC, center=(lw / 2, lh / 2))
    paste_x = int((lw - w) / 2)
    paste_y = int((lh - h) / 2)
    paper_rgba = paper.convert('RGBA')
    cropped = rotated.crop((paste_x, paste_y, paste_x + w, paste_y + h))
    final = Image.alpha_composite(paper_rgba, cropped).convert('RGB')
    return save_webp(final, name, quality=84)


def gen_signature(w, h, seed, name):
    rng = np.random.default_rng(seed)
    paper = make_paper(w, h, (245, 240, 227), rng, strength=1.35, fibers=True)
    S = min(w, h)

    # subtle vermilion wash accent bar / collector rule
    wash = Image.new('L', (w, h), 0)
    ImageDraw.Draw(wash).line([(w * 0.12, h * 0.80), (w * 0.88, h * 0.80)], fill=90, width=2)
    paper = apply_ink(paper, wash, RED, rng, mottle_strength=0.25)

    # Sumi ink dry-brush open enso-like arc (abstract circle, slightly open at top-right)
    arc_layer = Image.new('L', (w, h), 0)
    ad = ImageDraw.Draw(arc_layer)
    cx, cy = w * 0.47, h * 0.47
    rx, ry = S * 0.245, S * 0.255
    # bristle strokes along arc
    n_bristles = 110
    for b in range(n_bristles):
        off = (b / (n_bristles - 1) - 0.5) * 2  # -1..1 across brush width
        a_start = math.radians(-58 + rng.uniform(-2.5, 2.5) + off * 4)
        a_end = math.radians(262 + rng.uniform(-8, 8) - abs(off) * 22)
        steps = 120
        pts = []
        for s in range(steps + 1):
            t = s / steps
            ang = a_start + (a_end - a_start) * t
            # taper thickness profile: thick at start, medium body, tapered tail
            prof = math.sin(math.pi * min(1, t * 1.15)) ** 0.55
            half_w = S * 0.036 * prof
            rr_x = rx + off * half_w + math.sin(ang * 3.1) * 2.0
            rr_y = ry + off * half_w + math.cos(ang * 2.7) * 2.0
            x = cx + math.cos(ang) * rr_x
            y = cy + math.sin(ang) * rr_y
            pts.append((x, y))
        val = int(rng.integers(165, 250))
        bw = max(1, int(S * 0.0016))
        ad.line(pts, fill=val, width=bw)
    paper = apply_ink(paper, arc_layer, INK, rng, mottle_strength=0.22, blur=0.5)

    # long signature flourish underline stroke with dry-brush taper
    fl_layer = Image.new('L', (w, h), 0)
    fd = ImageDraw.Draw(fl_layer)
    p0 = (w * 0.20, h * 0.785)
    p1 = (w * 0.40, h * 0.745)
    p2 = (w * 0.60, h * 0.785)
    p3 = (w * 0.82, h * 0.735)
    curve = cubic_bezier(p0, p1, p2, p3, 120)
    for b in range(96):
        off = (b / 95 - 0.5) * 2
        pts = []
        for s, (x, y) in enumerate(curve):
            t = s / (len(curve) - 1)
            prof = (math.sin(math.pi * min(1.0, t * 1.1)) ** 0.65) * (1.3 - 0.75 * t)
            dy = off * S * 0.021 * prof
            pts.append((x, y + dy))
        fd.line(pts, fill=int(rng.integers(160, 245)), width=max(1, int(S * 0.0015)))
    paper = apply_ink(paper, fl_layer, INK, rng, mottle_strength=0.2, blur=0.4)

    # Vermilion carved seal stamp (篆刻风格白文印章，几何篆意纹样，无伪字)
    seal_px = int(S * 0.195)
    pad = int(seal_px * 0.22)
    s_dim = seal_px + pad * 2
    seal_mask = Image.new('L', (s_dim, s_dim), 0)
    sd = ImageDraw.Draw(seal_mask)
    # outer stone body
    sd.rounded_rectangle([pad * 0.35, pad * 0.35, s_dim - pad * 0.35, s_dim - pad * 0.35], radius=int(seal_px * 0.07), fill=255)
    # carved white border & inner geometric seal-script-inspired fret & interlocking bars (drawn in 0)
    m = seal_px * 0.10
    x0, y0 = pad * 0.35 + m, pad * 0.35 + m
    x1, y1 = s_dim - pad * 0.35 - m, s_dim - pad * 0.35 - m
    carve_w = max(5, int(seal_px * 0.055))
    sd.rounded_rectangle([x0, y0, x1, y1], radius=int(seal_px * 0.03), outline=0, width=carve_w)
    # vertical divider into left/right columns
    mid_x = (x0 + x1) / 2
    sd.line([(mid_x, y0), (mid_x, y1)], fill=0, width=carve_w)
    # left column: stacked U / S meander grooves
    col_w = (x1 - x0) / 2
    for row in range(3):
        ry0 = y0 + carve_w * 0.8 + row * (col_w - carve_w * 1.6) * 0.52
        rx0 = x0 + carve_w * 0.7
        rx1 = mid_x - carve_w * 0.75
        rh = (col_w - carve_w * 2.4) * 0.34
        if row % 2 == 0:
            sd.line([(rx0, ry0 + rh), (rx0, ry0), (rx1, ry0), (rx1, ry0 + rh * 0.6)], fill=0, width=carve_w)
        else:
            sd.line([(rx1, ry0 + rh), (rx1, ry0), (rx0, ry0), (rx0, ry0 + rh * 0.6)], fill=0, width=carve_w)
    # right column: three carved seal bars + central circle dot motif
    rx0 = mid_x + carve_w * 0.8
    rx1 = x1 - carve_w * 0.7
    sd.line([(rx0, y0 + (y1 - y0) * 0.22), (rx1, y0 + (y1 - y0) * 0.22)], fill=0, width=carve_w)
    sd.line([(rx0, y0 + (y1 - y0) * 0.50), (rx1, y0 + (y1 - y0) * 0.50)], fill=0, width=carve_w)
    sd.line([(rx0, y0 + (y1 - y0) * 0.78), (rx1, y0 + (y1 - y0) * 0.78)], fill=0, width=carve_w)
    # interlink verticals to form meander rhythm
    sd.line([(rx0 + carve_w * 0.4, y0 + (y1 - y0) * 0.22), (rx0 + carve_w * 0.4, y0 + (y1 - y0) * 0.50)], fill=0, width=carve_w)
    sd.line([(rx1 - carve_w * 0.4, y0 + (y1 - y0) * 0.50), (rx1 - carve_w * 0.4, y0 + (y1 - y0) * 0.78)], fill=0, width=carve_w)

    seal_mask = seal_mask.rotate(4.5, resample=Image.BICUBIC, expand=False)
    # distress stamp ink: threshold noise for worn stone texture
    sm = np.asarray(seal_mask, dtype=np.float64) / 255.0
    n_dist = fbm(s_dim, s_dim, rng, scales=(5, 1.8, 0.8), weights=(0.45, 0.35, 0.2))
    fine_d = rng.standard_normal((s_dim, s_dim)) * 0.16
    wear = np.clip(0.92 + n_dist * 0.28 + fine_d, 0, 1)
    alpha = np.where(sm > 0.05, np.clip(sm * wear, 0, 1), 0.0)
    # paper-colored carved channels get mostly cleared
    alpha = np.clip(alpha * 1.25 - 0.12, 0, 1)
    stamp_arr = np.zeros((s_dim, s_dim, 4), dtype=np.uint8)
    stamp_arr[:, :, 0], stamp_arr[:, :, 1], stamp_arr[:, :, 2] = RED
    stamp_arr[:, :, 3] = np.clip(alpha * 248, 0, 255).astype(np.uint8)
    stamp_img = Image.fromarray(stamp_arr, 'RGBA')
    paper_rgba = paper.convert('RGBA')
    pos_x = int(w * 0.76 - seal_px / 2 - pad)
    pos_y = int(h * 0.68 - seal_px / 2 - pad)
    paper_rgba.alpha_composite(stamp_img, (pos_x, pos_y))
    paper = paper_rgba.convert('RGB')
    return save_webp(paper, name, quality=85)


def gen_paper_texture(w, h, seed, name):
    """Periodic tonal mottle; drawn fibers are not wrapped at edges (not guaranteed seamless for fibers)."""
    rng = np.random.default_rng(seed)
    tex = make_paper(w, h, PAPER, rng, strength=1.2, fibers=True)
    return save_webp(tex, name, quality=84)


def main():
    manifest = {
        'beginning': {
            'desktop': gen_beginning(1600, 1200, 202601, 'beginning-art-desktop.webp'),
            'mobile': gen_beginning(960, 1200, 202602, 'beginning-art-mobile.webp'),
        },
        'delegation': {
            'desktop': gen_delegation(1600, 1100, 202603, 'delegation-art-desktop.webp'),
            'mobile': gen_delegation(960, 1200, 202604, 'delegation-art-mobile.webp'),
        },
        'signature': {
            'desktop': gen_signature(1600, 1100, 202605, 'signature-art-desktop.webp'),
            'mobile': gen_signature(960, 1200, 202606, 'signature-art-mobile.webp'),
        },
        'paperTexture': gen_paper_texture(1024, 1024, 202607, 'paper-grain-texture.webp'),
    }
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    import sys
    sys.stdout.reconfigure(encoding='utf-8', newline='\n')
    main()
