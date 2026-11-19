#!/usr/bin/env python3
"""Draws the Pentris Blast app icons (original artwork, no external assets) into public/icons. Needs Pillow.  python3 tools/make-icons.py"""
import math, os
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons'); os.makedirs(OUT, exist_ok=True)
BG = (14, 16, 19)
COL = {'m': (255, 79, 160), 'o': (255, 154, 46), 'l': (140, 230, 60), 'v': (150, 100, 255)}
def mix(c, t, k): return tuple(int(c[i] + (t[i] - c[i]) * k) for i in range(3))
def block(img, x, y, s, c):
    d = ImageDraw.Draw(img); r = int(s * .2)
    d.rounded_rectangle((x, y, x + s, y + s), r, fill=mix(c, (0, 0, 0), .35))                       # shade
    d.rounded_rectangle((x, y, x + s, y + s - int(s * .07)), r, fill=c)                              # body
    d.rounded_rectangle((x + s * .12, y + s * .1, x + s * .88, y + s * .42), int(r * .8), fill=mix(c, (255, 255, 255), .38))   # gloss
    d.rounded_rectangle((x, y, x + s, y + s - int(s * .07)), r, outline=mix(c, (255, 255, 255), .55), width=max(2, int(s * .035)))
def draw(size, scale):
    S = size * 2; img = Image.new('RGB', (S, S), BG); cx = cy = S // 2
    glow = Image.new('RGB', (S, S), BG); g = ImageDraw.Draw(glow)
    for i in range(40, 0, -1):                                                                        # lime/white burst glow
        rad = S * .43 * i / 40; k = (1 - i / 40) ** 1.6; g.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=mix(BG, (170, 255, 90), .55 * k))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(S * .02)), 1.0)
    d = ImageDraw.Draw(img)
    for a in range(0, 360, 45):                                                                       # spark rays
        L = S * (.30 if a % 90 == 0 else .21) * scale; t = math.radians(a)
        d.line((cx, cy, cx + math.cos(t) * L, cy + math.sin(t) * L), fill=(255, 245, 190), width=int(S * .012))
    cell = S * .126 * scale; gap = cell * .07; step = cell + gap; ox = cx - step * 2.5 + gap / 2
    shapes = {'m': [(0, 0), (1, 0), (0, 1)], 'o': [(4, 0), (3, 0), (4, 1)], 'l': [(0, 4), (0, 3), (1, 4)], 'v': [(4, 4), (4, 3), (3, 4)]}
    for k, cells in shapes.items():
        for (i, j) in cells: block(img, ox + i * step, ox + j * step, cell, COL[k])
    d = ImageDraw.Draw(img); R = cell * .95                                                           # bright 4-point star in the middle
    pts = []
    for n in range(8):
        t = math.radians(n * 45 - 90); r = R if n % 2 == 0 else R * .36; pts.append((cx + math.cos(t) * r, cy + math.sin(t) * r))
    d.polygon(pts, fill=(255, 255, 255)); d.ellipse((cx - R * .22, cy - R * .22, cx + R * .22, cy + R * .22), fill=(255, 236, 140))
    return img.resize((size, size), Image.LANCZOS)
for name, size, scale in [('icon-512.png', 512, 1.0), ('icon-192.png', 192, 1.0), ('maskable-512.png', 512, .8), ('maskable-192.png', 192, .8), ('apple-touch-icon.png', 180, .9), ('favicon-48.png', 48, 1.0)]:
    draw(size, scale).save(os.path.join(OUT, name), optimize=True); print('wrote', name)
