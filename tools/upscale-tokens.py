#!/usr/bin/env python3
# Needs tools/upscale-cards.py at /tmp/srw/esr.py, torch, and the Real-ESRGAN weights (see that file); originals of the Hero/Servant cards in /tmp/orig/<kind>/ (git show 2018fba~1:img/...).
# Real-ESRGAN for tokens/portraits (keeps transparency) and Hero/Servant cards (AI on the art, original print kept in the text boxes)
import sys, os, glob, numpy as np, torch
from PIL import Image, ImageFilter, ImageDraw
sys.argv = ['x']; exec(open('/tmp/srw/esr.py').read().split("out, files = ")[0])
def sr(rgb):
    x = torch.from_numpy(np.asarray(rgb).astype(np.float32) / 255).permute(2, 0, 1)[None]
    with torch.no_grad(): y = net(x).clamp(0, 1)[0].permute(1, 2, 0).numpy()
    return Image.fromarray((y * 255).round().astype(np.uint8))
G = '/home/claude/great-machine/img/'
def token(f, scale):
    im = Image.open(f); W, H = im.size[0] * scale, im.size[1] * scale
    if im.mode == 'RGBA':
        rgb = Image.new('RGB', im.size, (128, 128, 128)); rgb.paste(im.convert('RGB'), mask=None)
        out = sr(rgb).resize((W, H), Image.LANCZOS).convert('RGBA'); out.putalpha(im.getchannel('A').resize((W, H), Image.LANCZOS))
        out.save(f, optimize=True)
    else:
        sr(im.convert('RGB')).resize((W, H), Image.LANCZOS).save(f, quality=90, optimize=True, progressive=True)
    print('tok', f, W, H, flush=True)
BOX = {'herocard': [(0.50, 0.10, 0.97, 0.74), (0.86, 0.91, 0.975, 1.0)], 'servant': [(0.60, 0.04, 0.975, 0.93), (0.22, 0.895, 0.93, 0.985)]}
def card(kind, name, scale=3):
    o = Image.open(f'/tmp/orig/{kind}/{name}').convert('RGB'); W, H = o.width * scale, o.height * scale
    ai = sr(o).resize((W, H), Image.LANCZOS)
    plain = o.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2.2, 80, 2))
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for x0, y0, x1, y1 in BOX[kind]: d.rectangle((x0 * W, y0 * H, x1 * W, y1 * H), fill=255)
    Image.composite(plain, ai, m.filter(ImageFilter.GaussianBlur(6))).save(G + f'{kind}/{name}', quality=88, optimize=True, progressive=True)
    print('card', kind, name, flush=True)
for kind in ['herocard', 'servant']:
    for f in sorted(os.listdir(f'/tmp/orig/{kind}')): card(kind, f)
for f in glob.glob(G + 'hero/*.jpg') + glob.glob(G + 'cit/*.png') + glob.glob(G + 'dtok/*.png'): token(f, 3)
for f in glob.glob(G + 'emblem/*.png') + glob.glob(G + 'mtok/*.png') + [g for g in glob.glob(G + 'ui/*') if 'progress' not in g]: token(f, 4)
