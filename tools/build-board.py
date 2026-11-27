#!/usr/bin/env python3
"""Build the District tile pictures in img/board/ from the official rulebook PDFs.

    python3 tools/build-board.py /tmp/rules.pdf /tmp/ref.pdf

(download links in tools/extract-art.py). Needs poppler-utils, Pillow, numpy and opencv-python.

- Major Districts: the clean tile pictures from the rulebook's District pages.
- Minor Districts: the rulebook only has one clean Minor tile (Science, on the components page). Its frame is the
  template. Each other Minor District's own art goes in the picture window, with its name and icon:
  Art = the Art District illustration (Reference Guide), Commerce = the Commerce illustration (Reference Guide),
  Industrial and Velvet = their tiles in the 4-player setup photo (Velvet's miniature is patched out with the
  same tile from the plain setup photo).
Positions of the printed Guard and Citizen squares are in TILE_GEOM in js/data.js.
"""
import os, subprocess, sys, tempfile
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageOps

rules, ref = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), '..', 'img', 'board')
os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp()
subprocess.run(['pdfimages', '-png', rules, os.path.join(tmp, 'r')], check=True)
subprocess.run(['pdfimages', '-png', ref, os.path.join(tmp, 'f')], check=True)
subprocess.run(['pdftoppm', '-r', '300', '-png', '-f', '4', '-l', '4', rules, os.path.join(tmp, 'p4')], check=True)
P = lambda pre, n: os.path.join(tmp, f'{pre}-{n:03d}.png')

def transparent_outside(im, tol=40, seeds=None):
    """Make the page background around a tile transparent (flood fill from the edges)."""
    rgb = np.array(im.convert('RGB')).astype(int); h, w = rgb.shape[:2]
    mask = np.zeros((h + 2, w + 2), np.uint8); img = np.array(im.convert('RGB'))
    for x, y in seeds or [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]:
        if rgb[y, x].sum() > 560:  # light page colour
            cv2.floodFill(img, mask, (x, y), (0, 0, 0), (tol,) * 3, (tol,) * 3, cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8) | 4)
    a = 255 - mask[1:-1, 1:-1]
    a = cv2.GaussianBlur(a, (3, 3), 0)
    out = im.convert('RGBA'); out.putalpha(Image.fromarray(a)); return out

def save(im, name):
    # PNG at phone size (an iPhone wouldn't show the WebP versions)
    s = im if im.width <= 720 else im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
    s.convert('RGBA').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(os.path.join(OUT, name + '.png'), optimize=True)

# ── Major Districts ──
for d, n in {'nexus': 525, 'citadel': 527, 'tower': 529, 'central': 536}.items():
    save(transparent_outside(Image.open(P('r', n))), d)

# ── Minor template (Science District, components page, 300 dpi) ──
p4 = Image.open(os.path.join(tmp, 'p4-04.png')).convert('RGB')
T = p4.crop((1300, 2150, 2490, 2710))           # the whole top tile plus some page around it
body = T.crop((55, 55, 1135, 560))              # 1080×505 — the lower edge is hidden by the next tile in the stack
tpl = Image.new('RGB', (1080, 533)); tpl.paste(body, (0, 0)); tpl.paste(ImageOps.flip(body.crop((0, 0, 1080, 28))), (0, 505))
# corner shape: cut the same notches as the top corners into the bottom ones
alpha = Image.new('L', tpl.size, 255); d = ImageDraw.Draw(alpha)
top = transparent_outside(T.crop((55, 55, 1135, 300)), 25, [(0, 0), (1079, 0), (540, 0), (0, 40), (1079, 40)]).getchannel('A')
alpha.paste(top, (0, 0)); alpha.paste(ImageOps.flip(top.crop((0, 0, 1080, 60))), (0, 473))
WIN = (20, 30, 985, 350)
guardcol = tpl.crop((0, 95, 95, 450)); ring = tpl.crop((865, 28, 965, 128))
ringmask = Image.new('L', (100, 100), 0); ImageDraw.Draw(ringmask).ellipse((2, 2, 98, 98), fill=255)

# ── the Minor Districts' own art ──
photo = cv2.imread(P('r', 274)); plain = cv2.imread(P('r', 39))
def tile_from_photo(box, minis=(), plain_box=None):
    """Cut a tile from the 4-player setup photo, patching miniatures with the same spot in the plain setup photo."""
    x0, y0, x1, y1 = box; B = photo[y0:y1, x0:x1].copy()
    if minis:
        sift = cv2.SIFT_create(); S = 1.58
        px0, py0, px1, py1 = plain_box
        A = cv2.resize(plain[py0:py1, px0:px1], None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC)
        ka, da = sift.detectAndCompute(cv2.cvtColor(A, cv2.COLOR_BGR2GRAY), None)
        kb, db = sift.detectAndCompute(cv2.cvtColor(B, cv2.COLOR_BGR2GRAY), None)
        good = [m for m, n in cv2.BFMatcher().knnMatch(da, db, k=2) if m.distance < 0.75 * n.distance]
        M, _ = cv2.estimateAffinePartial2D(np.float32([ka[g.queryIdx].pt for g in good]), np.float32([kb[g.trainIdx].pt for g in good]),
                                           method=cv2.RANSAC, ransacReprojThreshold=2)
        W = cv2.warpAffine(A, M, (B.shape[1], B.shape[0]), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        for mx0, my0, mx1, my1 in minis:
            m = np.zeros(B.shape[:2], np.float32); m[max(0, my0 - y0):my1 - y0, mx0 - x0:mx1 - x0] = 1
            m = cv2.GaussianBlur(m, (7, 7), 2)[..., None]; B = (B * (1 - m) + W * m).astype(np.uint8)
    return Image.fromarray(cv2.cvtColor(B, cv2.COLOR_BGR2RGB))

industrial = tile_from_photo((655, 602, 960, 732))
velvet = tile_from_photo((785, 390, 960, 610), [(858, 448, 922, 538)], (440, 0, 545, 195)).rotate(90, expand=True)
commerce = tile_from_photo((530, 392, 798, 502))
art = tile_from_photo((105, 495, 398, 618))
src = {
    'art': (Image.open(P('f', 131)).convert('RGB'), (0.5, 0.45)),
    'commerce': (Image.open(P('f', 392)).convert('RGB'), (0.5, 0.55)),
    'industrial': (industrial.crop((33, 16, 275, 85)), (0.5, 0.5)),
    'velvet': (velvet.crop((28, 70, 142, 122)), (0.5, 0.5)),
}
icons = {'art': (art, (246, 13, 270, 37)), 'commerce': (commerce, (213, 10, 237, 34)),
         'industrial': (industrial, (238, 16, 262, 40)), 'velvet': (velvet, (183, 35, 207, 59))}
names = {'art': 'Art District', 'commerce': 'Commerce District', 'industrial': 'Industrial District', 'velvet': 'Velvet District'}
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 30)

def cover(im, w, h, focus):
    r = max(w / im.width, h / im.height); s = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    x = int((s.width - w) * focus[0]); y = int((s.height - h) * focus[1]); return s.crop((x, y, x + w, y + h))

for dist, (im, focus) in src.items():
    t = tpl.copy(); w, h = WIN[2] - WIN[0], WIN[3] - WIN[1]
    t.paste(cover(im, w, h, focus), WIN[:2]); t.paste(guardcol, (0, 95)); t.paste(ring, (865, 28), ringmask)
    s, box = icons[dist]; ic = s.crop(box).resize((70, 70), Image.LANCZOS)
    m = Image.new('L', (70, 70), 0); ImageDraw.Draw(m).ellipse((3, 3, 67, 67), fill=255); t.paste(ic, (880, 43), m)
    dr = ImageDraw.Draw(t); tw = dr.textlength(names[dist], font=font)
    for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2), (2, 2)): dr.text((855 - tw + dx, 62 + dy), names[dist], font=font, fill=(20, 12, 6))
    dr.text((855 - tw, 62), names[dist], font=font, fill=(245, 238, 225))
    t = t.convert('RGBA'); t.putalpha(alpha); save(t, dist)
t = tpl.convert('RGBA'); t.putalpha(alpha); save(t, 'science')

# Pieces: Citizen token back, the green felt table
save(Image.open(P('r', 136)).convert('RGB'), 'citizen-back')
Image.open(P('f', 161)).convert('RGB').save(os.path.join(OUT, 'table.jpg'), quality=80)
print('done')
