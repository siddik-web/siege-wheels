// Texture keys for the Siege Wheels asset pack. Files live in public/assets and are produced by
// tools/prep_assets.py (halo/speck cleanup, crop, resize) from the original pack PNGs.
export const TEXTURES = [
  'cart', 'cannonball', 'barrel', 'crate', 'crate_broken', 'stone', 'stone_cracked', 'metal',
  'tower', 'keep', 'explosion', 'dust', 'coins', 'crystal', 'medal', 'wheel'
] as const;

export type TextureKey = (typeof TEXTURES)[number];
