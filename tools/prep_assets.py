#!/usr/bin/env python3
"""Clean and resize Siege Wheels art packs for in-game use.

Usage: python3 tools/prep_assets.py <input_png_dir> <out_dir>

Handles every file named SW-xxx_*.png in the input folder (round 1 and round 2 ids). Files whose id is not
in SPEC are skipped with a warning. Background modes (auto-detected, falling back to the SPEC mode):

  alpha   the PNG already has transparency: remove the halo and stray specks, de-fringe edge colour
  key     flat magenta (#FF00FF) background: key it out, de-fringe edges
  luma    flat black background, for glows and flashes: brightness becomes alpha (use ADD blend in engine)
  opaque  full-bleed background layer: just resized, saved as JPEG

Then crop to the artwork and downscale (Lanczos, premultiplied) to the size the game needs.
"""
import sys, glob, os
import numpy as np
from PIL import Image
from scipy import ndimage

# id -> (output name, max edge px (width for opaque), keep_debris, mode when the PNG has no transparency)
SPEC = {
    # ---- round 1 ----
    'SW-001': ('cart', 256, False, 'key'),
    'SW-002': ('cannonball', 64, False, 'key'),
    'SW-003': ('barrel', 128, False, 'key'),
    'SW-004': ('crate', 96, False, 'key'),
    'SW-005': ('crate_broken', 96, False, 'key'),
    'SW-006': ('stone', 96, False, 'key'),
    'SW-007': ('stone_cracked', 96, False, 'key'),
    'SW-008': ('metal', 96, False, 'key'),
    'SW-009': ('tower', 256, False, 'key'),
    'SW-010': ('keep', 256, False, 'key'),
    'SW-011': ('explosion', 256, True, 'key'),
    'SW-012': ('dust', 192, True, 'key'),
    'SW-013': ('coins', 96, False, 'key'),
    'SW-014': ('crystal', 96, False, 'key'),
    'SW-015': ('medal', 128, False, 'key'),
    'SW-016': ('wheel', 96, False, 'key'),
    # ---- round 2 ----
    'SW-017': ('hero_cannoneer', 160, False, 'key'),
    'SW-018': ('hero_bomber', 160, False, 'key'),
    'SW-019': ('hero_driller', 160, False, 'key'),
    'SW-020': ('hero_medic', 160, False, 'key'),
    'SW-021': ('hero_rallier', 160, False, 'key'),
    'SW-022': ('hero_cannoneer_ko', 160, False, 'key'),
    'SW-023': ('hero_bomber_ko', 160, False, 'key'),
    'SW-024': ('hero_driller_ko', 160, False, 'key'),
    'SW-025': ('hero_medic_ko', 160, False, 'key'),
    'SW-026': ('hero_rallier_ko', 160, False, 'key'),
    'SW-027': ('drill_shell', 64, False, 'key'),
    'SW-028': ('fx_heal', 192, True, 'luma'),
    'SW-029': ('fx_rally', 192, True, 'luma'),
    'SW-030': ('fx_muzzle', 128, True, 'luma'),
    'SW-031': ('debris_wood', 128, True, 'key'),
    'SW-032': ('debris_stone', 128, True, 'key'),
    'SW-033': ('metal_damaged', 96, False, 'key'),
    'SW-034': ('crate_cracked', 96, False, 'key'),
    'SW-035': ('chassis', 512, False, 'key'),
    'SW-036': ('banner_blue', 96, False, 'key'),
    'SW-037': ('banner_red', 96, False, 'key'),
    'SW-038': ('bg_sky', 1280, False, 'opaque'),
    'SW-039': ('bg_hills', 1280, False, 'key'),
    'SW-040': ('ground_strip', 1024, False, 'key'),
    'SW-041': ('fg_props', 512, True, 'key'),
    'SW-042': ('ui_button', 256, False, 'key'),
    'SW-043': ('ui_panel', 256, False, 'key'),
    'SW-044': ('app_icon', 512, False, 'opaque'),
    'SW-045': ('logo_emblem', 256, False, 'key'),
}
LOW, HIGH = 70, 235  # alpha-mode ramp: below LOW -> transparent, above HIGH -> opaque


def key_alpha(rgb):
    d = np.linalg.norm(rgb - np.array([255, 0, 255], np.float32), axis=-1)
    return np.clip((d - 70) / (190 - 70), 0, 1)


def clean(im, mode, debris):
    rgb, a = im[..., :3], im[..., 3]
    if mode == 'luma':
        a2 = np.clip(rgb.max(axis=-1) / 255 * 1.15, 0, 1)
        rgb = np.where(a2[..., None] > 0.02, np.clip(rgb / np.maximum(a2[..., None], 0.02), 0, 255), 0)
        return rgb, a2
    a2 = key_alpha(rgb) if mode == 'key' else np.clip((a - LOW) / (HIGH - LOW), 0, 1)
    mask = a2 > 0.02
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        keep_min = max(6, sizes.max() * (0.0004 if debris else 0.01))
        keep = np.zeros(n + 1, bool)
        keep[1:] = sizes >= keep_min
        a2 = a2 * keep[lab]
    solid = a2 > 0.98
    if solid.any():  # de-fringe: edge pixels take colour from the nearest solid interior pixel
        _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
        edge_px = (a2 > 0) & ~solid
        rgb = rgb.copy()
        rgb[edge_px] = rgb[iy[edge_px], ix[edge_px]]
    return rgb, a2


def downscale_rgba(img, nw, nh):
    arr = np.array(img).astype(np.float32)
    arr[..., :3] *= arr[..., 3:4] / 255  # premultiply so transparent pixels cannot bleed colour
    pm = np.array(Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA').resize((nw, nh), Image.LANCZOS)).astype(np.float32)
    al = pm[..., 3:4]
    pm[..., :3] = np.where(al > 0, pm[..., :3] * 255 / np.maximum(al, 1), 0)
    return Image.fromarray(pm.clip(0, 255).astype(np.uint8), 'RGBA')


def main(src, out):
    os.makedirs(out, exist_ok=True)
    for path in sorted(glob.glob(os.path.join(src, 'SW-*.png'))):
        sid = os.path.basename(path)[:6]
        if sid not in SPEC:
            print(f'skip {os.path.basename(path)} (id not in SPEC)')
            continue
        name, edge, debris, fallback = SPEC[sid]
        raw = Image.open(path).convert('RGBA')
        if fallback == 'opaque':
            w, h = raw.size
            s = edge / w
            raw.convert('RGB').resize((edge, max(1, round(h * s))), Image.LANCZOS).save(os.path.join(out, f'{name}.jpg'), quality=88, optimize=True)
            print(f'{name:18s} {w}x{h} -> opaque jpg {edge}')
            continue
        im = np.array(raw).astype(np.float32)
        mode = 'alpha' if im[..., 3].min() < 250 else fallback
        rgb, a2 = clean(im, mode, debris)
        out_img = Image.fromarray(np.dstack([rgb, a2 * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
        bbox = out_img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if not bbox:
            print(f'{name}: empty after keying, skipped')
            continue
        out_img = out_img.crop(bbox)
        w, h = out_img.size
        s = edge / max(w, h)
        nw, nh = max(1, round(w * s)), max(1, round(h * s))
        downscale_rgba(out_img, nw, nh).save(os.path.join(out, f'{name}.png'), optimize=True)
        print(f'{name:18s} {w}x{h} -> {nw}x{nh} [{mode}]')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
