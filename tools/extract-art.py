#!/usr/bin/env python3
"""Cut the pictures this app uses out of the official rulebook and reference guide PDFs.

    curl -L -o /tmp/rules.pdf https://c.tabletopia.com/games/city-of-the-great-machine/rules/cotgm-game-rules-en/en
    curl -L -o /tmp/ref.pdf   https://c.tabletopia.com/games/city-of-the-great-machine/rules/cotgm-reference-guide-en/en
    python3 tools/extract-art.py /tmp/rules.pdf /tmp/ref.pdf

Needs poppler-utils (pdfimages, pdftoppm) and Pillow.
"""
import os, subprocess, sys, tempfile
from PIL import Image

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

def save(im, path, w=None, q=82):
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    p = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if p.endswith('.jpg'): im.convert('RGB').save(p, quality=q, optimize=True)
    else: im.save(p, optimize=True)

extract(rules, 'r'); extract(ref, 'f')

# District picture panels (the art part of each tile; the app draws the frame, squares and pieces itself)
panels = {'nexus': 525, 'citadel': 527, 'tower': 529, 'central': 536}
for d, n in panels.items():
    t = img('r', n)
    save(t.crop((44, 16, 512, 176)), f'tiles/{d}.jpg', 640)
    save(t.crop((476, 2, 532, 58)), f'tiles/{d}-icon.png')
art = img('r', 657)
save(art.crop((62, 20, 310, 92)), 'tiles/art.jpg', 640)
save(art.crop((272, 22, 306, 56)), 'tiles/art-icon.png')
subprocess.run(['pdftoppm', '-r', '200', '-png', '-f', '4', '-l', '4', rules, os.path.join(tmp, 'p4')], check=True)
p4 = Image.open(os.path.join(tmp, 'p4-04.png')).convert('RGB')
save(p4.crop((930, 1500, 1565, 1700)), 'tiles/science.jpg', 640)
save(p4.crop((1488, 1478, 1562, 1552)), 'tiles/science-icon.png')

# Famous Citizen tokens (1 Artist … 5 Noble, T = Traitor)
for k, n in zip(['1', '2', '3', '4', '5', 'T'], [705, 707, 709, 721, 723, 725]):
    save(img('r', n), f'cit/{k}.jpg', 160)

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
    save(dice.crop((round(x0 * dice.width / 512), 0, round(x1 * dice.width / 512), dice.height)), f'ui/die-{name}.png')
save(img('r', 594), 'ui/escape-run.png', 160)
save(img('r', 596), 'ui/escape-cuffs.png', 160)
save(img('r', 361), 'ui/trust.png', 200)
save(img('r', 741), 'ui/riot.png', 160)
save(img('r', 171), 'ui/progress.jpg', 700)
print('done')
