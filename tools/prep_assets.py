#!/usr/bin/env python3
"""Clean and resize the Siege Wheels asset pack for in-game use.

Usage: python3 tools/prep_assets.py <pack_individual_png_dir> <out_dir>

For every SW-xxx PNG: drop the semi-transparent halo and stray specks, de-fringe edge colour,
crop to the artwork and downscale (Lanczos) to the size the game needs.
"""
import sys, glob, os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# id -> (output name, max edge px, keep_debris)
SPEC = {
    'SW-001': ('cart', 256, False),
    'SW-002': ('cannonball', 64, False),
    'SW-003': ('barrel', 128, False),
    'SW-004': ('crate', 96, False),
    'SW-005': ('crate_broken', 96, False),
    'SW-006': ('stone', 96, False),
    'SW-007': ('stone_cracked', 96, False),
    'SW-008': ('metal', 96, False),
    'SW-009': ('tower', 256, False),
    'SW-010': ('keep', 256, False),
    'SW-011': ('explosion', 256, True),
    'SW-012': ('dust', 192, True),
    'SW-013': ('coins', 96, False),
    'SW-014': ('crystal', 96, False),
    'SW-015': ('medal', 128, False),
    'SW-016': ('wheel', 96, False),
}
LOW, HIGH = 70, 235  # alpha ramp: below LOW -> transparent, above HIGH -> opaque

for path in sorted(glob.glob(os.path.join(SRC, 'SW-*.png'))):
    sid = os.path.basename(path)[:6]
    name, edge, debris = SPEC[sid]
    im = np.array(Image.open(path).convert('RGBA')).astype(np.float32)
    rgb, a = im[..., :3], im[..., 3]
    # 1. remove halo with a soft alpha ramp
    a2 = np.clip((a - LOW) / (HIGH - LOW), 0, 1)
    # 2. remove stray specks (tiny disconnected components)
    mask = a2 > 0.02
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        keep_min = max(6, sizes.max() * (0.0004 if debris else 0.01))
        keep = np.zeros(n + 1, bool); keep[1:] = sizes >= keep_min
        a2 = a2 * keep[lab]
    # 3. de-fringe: replace colour of edge pixels with colour from the solid interior
    solid = a2 > 0.98
    if solid.any():
        _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
        edge_px = (a2 > 0) & ~solid
        rgb = rgb.copy()
        rgb[edge_px] = rgb[iy[edge_px], ix[edge_px]]
    out = np.dstack([rgb, a2 * 255]).clip(0, 255).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    # 4. downscale in premultiplied space to avoid dark/colour halos
    w, h = img.size
    s = edge / max(w, h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    arr = np.array(img).astype(np.float32)
    arr[..., :3] *= arr[..., 3:4] / 255
    pm = Image.fromarray(arr.astype(np.uint8), 'RGBA').resize((nw, nh), Image.LANCZOS)
    p = np.array(pm).astype(np.float32)
    al = p[..., 3:4]
    p[..., :3] = np.where(al > 0, p[..., :3] * 255 / np.maximum(al, 1), 0)
    Image.fromarray(p.clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'{name}.png'), optimize=True)
    print(f'{name:14s} {w}x{h} -> {nw}x{nh}')
