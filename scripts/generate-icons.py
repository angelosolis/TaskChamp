# -*- coding: utf-8 -*-
"""Generate every launcher/splash asset for TaskChamp from one source logo."""
import os
import sys

from PIL import Image, ImageChops, ImageDraw

SRC = sys.argv[1]
ROOT = sys.argv[2]

# How much of each canvas the trophy occupies.
#   Adaptive foreground sits on a 108dp canvas of which only the centre 72dp
#   (66.7%) survives the launcher mask, so 0.45 here reads as ~67% of what the
#   user actually sees -- normal app-icon weight, clear of the circle crop.
SCALE_ADAPTIVE = 0.45
SCALE_LEGACY = 0.66   # full square, system rounds the corners itself
SCALE_ROUND = 0.55    # pre-cropped circle needs more breathing room
SCALE_SPLASH = 0.45

src = Image.open(SRC).convert('RGB')
print('source:', src.size)

# ---- key the white mark out of the coloured gradient -----------------------
# The mark is pure white, so its darkest channel is 255. The violet background
# never gets near that -- its darkest channel tops out around 104. Keying on
# the minimum channel separates the two cleanly and keeps anti-aliased edges,
# while the knocked-out checkmark stays transparent so the adaptive background
# colour shows through it.
#
# Chroma alone does NOT work here: the gradient is less saturated at one corner
# than the other, which leaves a faint white wash across the whole background.
r, g, b = src.split()
mn = ImageChops.darker(ImageChops.darker(r, g), b)

w0, h0 = src.size
edge = max(1, min(w0, h0) // 50)
ring = max(
    mn.crop((0, 0, w0, edge)).getextrema()[1],
    mn.crop((0, h0 - edge, w0, h0)).getextrema()[1],
    mn.crop((0, 0, edge, h0)).getextrema()[1],
    mn.crop((w0 - edge, 0, w0, h0)).getextrema()[1],
)
t0 = min(250, ring + 4)
print('background min-channel ceiling:', ring, '-> threshold', t0)
alpha = mn.point(
    lambda v: 0 if v <= t0 else min(255, int(round(255.0 * (v - t0) / (255.0 - t0))))
)

white = Image.new('RGB', src.size, (255, 255, 255))
mark = Image.merge('RGBA', (*white.split(), alpha))
bbox = mark.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
mark = mark.crop(bbox)
print('mark bbox:', bbox, '->', mark.size)

# ---- reconstruct the diagonal gradient so every output is consistent -------
C_TL = src.getpixel((2, 2))
C_BR = src.getpixel((w0 - 3, h0 - 3))
BRAND = tuple((C_TL[i] + C_BR[i]) // 2 for i in range(3))
BRAND_HEX = '#%02X%02X%02X' % BRAND
print('gradient:', '#%02X%02X%02X' % C_TL, '->', '#%02X%02X%02X' % C_BR)
print('brand colour:', BRAND_HEX)

_g = Image.new('RGB', (64, 64))
for y in range(64):
    for x in range(64):
        t = (x + y) / 126.0
        _g.putpixel((x, y), tuple(int(round(C_TL[i] + (C_BR[i] - C_TL[i]) * t)) for i in range(3)))


def gradient(size):
    return _g.resize((size, size), Image.BICUBIC).convert('RGBA')


def compose(size, scale, background=None):
    im = background.copy() if background is not None else Image.new('RGBA', (size, size), (0, 0, 0, 0))
    target = int(size * scale)
    w, h = mark.size
    ratio = target / float(max(w, h))
    m = mark.resize((max(1, int(round(w * ratio))), max(1, int(round(h * ratio)))), Image.LANCZOS)
    im.alpha_composite(m, ((size - m.size[0]) // 2, (size - m.size[1]) // 2))
    return im


def circle_mask(im):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, im.size[0] - 1, im.size[1] - 1), fill=255)
    out = im.copy()
    out.putalpha(mask)
    return out


def save(im, path, **kw):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    im.save(full, **kw)
    print('  wrote', path, im.size)


print('assets/')
save(compose(1024, SCALE_LEGACY, gradient(1024)), 'assets/icon.png')
save(compose(1024, SCALE_ADAPTIVE), 'assets/adaptive-icon.png')
save(compose(1024, SCALE_SPLASH), 'assets/splash-icon.png')
save(compose(48, SCALE_LEGACY, gradient(48)), 'assets/favicon.png')

# An android/ directory in the project makes EAS ignore app.json's icon fields
# and ship these files instead, so they are regenerated directly.
DENSITIES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
print('android mipmaps/')
for dpi, legacy in DENSITIES.items():
    d = 'android/app/src/main/res/mipmap-%s' % dpi
    fg = int(round(legacy * 108.0 / 48.0))  # adaptive foreground canvas is 108dp
    save(compose(legacy, SCALE_LEGACY, gradient(legacy)),
         '%s/ic_launcher.webp' % d, format='WEBP', quality=95)
    save(circle_mask(compose(legacy, SCALE_ROUND, gradient(legacy))),
         '%s/ic_launcher_round.webp' % d, format='WEBP', quality=95)
    save(compose(fg, SCALE_ADAPTIVE),
         '%s/ic_launcher_foreground.webp' % d, format='WEBP', quality=95)

print('BRAND=' + BRAND_HEX)

# Usage:  python scripts/generate-icons.py assets/logo-source.png .
#
# Regenerates assets/icon.png, adaptive-icon.png, splash-icon.png, favicon.png
# and every android/app/src/main/res/mipmap-*/ launcher icon from one square
# source logo. Re-run this after replacing assets/logo-source.png, then update
# the brand colour it prints in app.json and res/values/colors.xml.
