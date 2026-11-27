#!/usr/bin/env python3
"""Cut the pictures this app uses out of the official rulebook and reference guide PDFs.

    curl -L -o /tmp/rules.pdf https://c.tabletopia.com/games/city-of-the-great-machine/rules/cotgm-game-rules-en/en
    curl -L -o /tmp/ref.pdf   https://c.tabletopia.com/games/city-of-the-great-machine/rules/cotgm-reference-guide-en/en
    python3 tools/extract-art.py /tmp/rules.pdf /tmp/ref.pdf

Needs poppler-utils (pdfimages, pdftoppm) and Pillow.
"""
import os, subprocess, sys, tempfile
from PIL import Image, ImageDraw

rules, ref = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), '..', 'img')
tmp = tempfile.mkdtemp()

def extract(pdf, prefix):
    subprocess.run(['pdfimages', '-png', pdf, os.path.join(tmp, prefix)], check=True)

def img(prefix, n, mask=False):
    im = Image.open(os.path.join(tmp, f'{prefix}-{n:03d}.png')).convert('RGB')
    if mask:
        m = Image.open(os.path.join(tmp, f'{prefix}-{n+1:03d}.png')).convert('L').resize(im.size)
        im = im.convert('RGBA'); im.putalpha(m)
    return im

def cutout(im, tol=70):
    """White page background around a picture → transparent (flood fill from the corners)."""
    im = im.convert('RGBA'); w, h = im.size
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if sum(im.getpixel(xy)[:3]) > 690: ImageDraw.floodfill(im, xy, (255, 255, 255, 0), thresh=tol)
    return im

def save(im, path, w=None, q=82):
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    p = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if p.endswith('.jpg'): im.convert('RGB').save(p, quality=q, optimize=True)
    else: im.save(p, optimize=True)

extract(rules, 'r'); extract(ref, 'f')

# District tiles: see tools/build-board.py

# Famous Citizen tokens (1 Artist … 5 Noble, T = Traitor). The real tokens are squares with one corner notched out,
# so the corner of the printed square under the notch shows through:
#   face-down → top-left (token outline), identified → bottom-left (green dot), face-up → bottom-right (portrait).
import numpy as np
def notch_mask(face):
    im = face.convert('RGB').copy(); w, h = im.size
    ImageDraw.floodfill(im, (w - 1, h - 1), (255, 0, 255), thresh=60)  # the white notch in the bottom-right
    a = np.array(im); return Image.fromarray(((~((a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255))) * 255).astype(np.uint8))
S = 186
for k, n in zip(['1', '2', '3', '4', '5', 'T'], [705, 707, 709, 721, 723, 725]):
    f = img('r', n); m = notch_mask(f)
    t = f.resize((S, S), Image.LANCZOS).convert('RGBA'); t.putalpha(m.resize((S, S))); save(t, f'cit/{k}.png')
    if k == '1': mask = m
back = img('r', 136).crop((10, 7, 93, 99)).resize((S, S), Image.LANCZOS).convert('RGBA')
back.putalpha(mask.rotate(180).resize((S, S)))  # notch top-left, as a face-down token sits on the board
save(back, 'cit/back.png')

# Hero portraits (Reference Guide, Heroes section)
for h, n in {'veteran': 103, 'fowler': 105, 'actress': 110, 'vagabond': 112, 'artificer': 116, 'physician': 118}.items():
    save(img('f', n), f'hero/{h}.jpg', 200)
# Servant portraits (S&C Detainment Results)
for s, n in {'phantasmer': 699, 'judgementor': 702, 'lex': 706}.items():
    save(img('f', n), f'hero/{s}.jpg', 200)

# Directive icons
for d, n in zip(['confiscate', 'levy', 'mechanize', 'optimize', 'pacify', 'provoke', 'reinforce', 'resettle', 'shadow'],
                [75, 78, 81, 84, 87, 90, 93, 96, 99]):
    save(img('f', n), f'dir/{d}.jpg', 220)

# Dice and tokens
dice = img('r', 635)
# Six faces of the Assault die, left to right: 2, 2, 3, 3, 4, shield (positions in the 512px picture).
for (x0, x1), name in zip([(0, 84), (168, 252), (330, 414), (428, 512)], ['a2', 'a3', 'a4', 'shield']):
    save(cutout(dice.crop((round(x0 * dice.width / 512), 0, round(x1 * dice.width / 512), dice.height))), f'ui/die-{name}.png')
save(cutout(img('r', 594)), 'ui/escape-run.png', 160)
save(cutout(img('r', 596)), 'ui/escape-cuffs.png', 160)
tb = cutout(img('r', 361)); tb = tb.resize((200, round(tb.height * 200 / tb.width)))
save(tb.crop((10, 129, 89, 208)), 'ui/trust1.png')   # copper side: Trust (the Heroes')
save(tb.crop((6, 31, 85, 109)), 'ui/bond1.png')      # silver side: Bonds (the Great Machine's)
save(cutout(img('r', 741)), 'ui/riot.png', 160)
save(cutout(img('r', 464)), 'ui/raid.png', 140)
save(img('r', 171), 'ui/progress.jpg', 700)
print('done')
