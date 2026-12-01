#!/usr/bin/env python3
"""Real card pictures from Kris's scans of the mini European cards (ZIP with cards.json + images/).

    python3 tools/build-cards.py /path/to/unzipped-folder

Replaces img/access/<hero>-<district>.jpg (54 fronts) + img/access/<hero>-back.jpg (6 backs) and
img/move/<card>.jpg (the Solo & Co-op Servant Movement deck), keeping the file names the game already uses.
"""
import json, os, sys
from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img')
HERO = {'Coolum McDouglas': 'fowler', 'Olga de Troyes': 'vagabond', 'Veiga Vazquez': 'actress',
        'Mustafa Azikiwe': 'physician', 'Mateusz Orzeszko': 'veteran', 'Sylvia Wu': 'artificer'}
DIST = {'Grand Citadel': 'citadel', 'Tower of L.A.W.': 'tower', 'Control Nexus': 'nexus', 'Central Square': 'central',
        'Art District': 'art', 'Science District': 'science', 'Commerce District': 'commerce',
        'Industrial District': 'industrial', 'Velvet District': 'velvet'}
MOVE = {'Mechanical bird emblem': 'bird', 'Rose emblem': 'rose', 'Goggles': 'goggles', 'Up arrow': 'up', 'Right arrow': 'right',
        'Down arrow': 'down', 'Left arrow': 'left', 'Compass emblem': 'patrol', 'Central Square emblem': 'heart',
        'Blue figure': 'gpatrol', 'Mechanical arm': 'maint'}

def save(src, dst, w):
    im = Image.open(os.path.join(SRC, src)).convert('RGB')
    im = im.resize((w, round(w * 500 / 320)), Image.LANCZOS)  # 44×68 mm card proportions, same as before
    im.save(dst, quality=80, optimize=True, progressive=True)

cards = json.load(open(os.path.join(SRC, 'cards.json')))['cards']
backs, n = {}, 0
for c in cards:
    if c['card_type'] == 'Access':
        h = HERO[c.get('hero') or c['back']['visual_description'].replace(' portrait.', '')]
        save(c['front']['image'], f'{ROOT}/access/{h}-{DIST[c["name"]]}.jpg', 320); n += 1
        if c.get('back'): backs.setdefault(h, c['back']['image'])
    elif c['card_type'] == 'Servant Movement':
        save(c['front']['image'], f'{ROOT}/move/{MOVE[c["name"]]}.jpg', 240); n += 1
for h, b in backs.items(): save(b, f'{ROOT}/access/{h}-back.jpg', 320); n += 1
print(f'{n} card pictures replaced')
