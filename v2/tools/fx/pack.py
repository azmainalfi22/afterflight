# Turns the raw output of bake.c into the three pictures per sheet that src/world/fx/sheets.js loads.
#   python3 pack.py <raw> <tile w> <tile h> <columns> <assets/fx/name> [quality]
import sys, numpy as np
from PIL import Image
raw, tw, th, cols, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
q = int(sys.argv[6]) if len(sys.argv) > 6 else 84
d = np.fromfile(raw, np.uint8); n = d.size // (tw * th * 8); d = d.reshape(n, th, tw, 8); rows = (n + cols - 1) // cols
s = np.zeros((rows * th, cols * tw, 8), np.uint8)
for i in range(n): s[i // cols * th:(i // cols + 1) * th, i % cols * tw:(i % cols + 1) * tw] = d[i]
if cols > 1:                                                         # keep a clean border so tiles never bleed into each other
    b = np.minimum(np.arange(tw), tw - 1 - np.arange(tw)); wx = np.clip((b - 1) / 5, 0, 1); b = np.minimum(np.arange(th), th - 1 - np.arange(th)); wy = np.clip((b - 1) / 5, 0, 1)
    if tw != th: wy[th // 2:] = np.clip((b[th // 2:]) / 1.5, 0, 1)   # the water column stands on its lower edge
    s = (s * np.tile(np.outer(wy, wx), (rows, cols))[..., None]).astype(np.uint8)
size = 0
for k, im in enumerate([s[..., 0:3], s[..., 3:6], np.concatenate([s[..., 6], s[..., 7]], 0)]):
    f = f'{out}-{k}.webp'; Image.fromarray(im).save(f, quality=q, method=6); import os; size += os.path.getsize(f)
print(out, s.shape, size // 1024, 'kB')
