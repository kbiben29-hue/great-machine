#!/usr/bin/env python3
# Needs: pip install torch (CPU build) and RealESRGAN_x4plus.pth from github.com/xinntao/Real-ESRGAN/releases (v0.1.0) at /tmp/sr/.
# Used for img/event, img/dirc and img/mission (saved at 2x). Hero and Servant cards have print too small for it (it garbles letters).
# Real-ESRGAN x4plus (RRDBNet) on CPU: upscale card pictures.  usage: esr.py out_dir in1 in2 ...
import sys, torch, torch.nn as nn, torch.nn.functional as F, numpy as np
from PIL import Image
class RDB(nn.Module):
    def __init__(s, nf=64, gc=32):
        super().__init__()
        s.conv1 = nn.Conv2d(nf, gc, 3, 1, 1); s.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1); s.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        s.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1); s.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1); s.l = nn.LeakyReLU(0.2, True)
    def forward(s, x):
        x1 = s.l(s.conv1(x)); x2 = s.l(s.conv2(torch.cat((x, x1), 1))); x3 = s.l(s.conv3(torch.cat((x, x1, x2), 1)))
        x4 = s.l(s.conv4(torch.cat((x, x1, x2, x3), 1))); x5 = s.conv5(torch.cat((x, x1, x2, x3, x4), 1)); return x5 * 0.2 + x
class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1 = RDB(); s.rdb2 = RDB(); s.rdb3 = RDB()
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * 0.2 + x
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.conv_first = nn.Conv2d(3, 64, 3, 1, 1); s.body = nn.Sequential(*[RRDB() for _ in range(23)])
        s.conv_body = nn.Conv2d(64, 64, 3, 1, 1); s.conv_up1 = nn.Conv2d(64, 64, 3, 1, 1); s.conv_up2 = nn.Conv2d(64, 64, 3, 1, 1)
        s.conv_hr = nn.Conv2d(64, 64, 3, 1, 1); s.conv_last = nn.Conv2d(64, 3, 3, 1, 1); s.l = nn.LeakyReLU(0.2, True)
    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f))
        f = s.l(s.conv_up1(F.interpolate(f, scale_factor=2, mode='nearest'))); f = s.l(s.conv_up2(F.interpolate(f, scale_factor=2, mode='nearest')))
        return s.conv_last(s.l(s.conv_hr(f)))
net = Net(); sd = torch.load('/tmp/sr/RealESRGAN_x4plus.pth', map_location='cpu'); net.load_state_dict(sd.get('params_ema', sd)); net.eval()
torch.set_num_threads(2)
out, files = sys.argv[1], sys.argv[2:]
import os
for f in files:
    im = Image.open(f).convert('RGB'); x = torch.from_numpy(np.asarray(im).astype(np.float32) / 255).permute(2, 0, 1)[None]
    with torch.no_grad(): y = net(x).clamp(0, 1)[0].permute(1, 2, 0).numpy()
    Image.fromarray((y * 255).round().astype(np.uint8)).save(os.path.join(out, os.path.basename(f).rsplit('.', 1)[0] + '.png'))
    print('done', f, flush=True)
