# Siege Wheels

A turn-based artillery PWA: two castles on wheels, a crew of heroes each, destructible walls. Phaser 3 + TypeScript + Vite. Original art and names; only the genre/mechanics are inspired by Castle Busters.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # sim unit tests (vitest)
npm run build    # type-check + production PWA in dist/
```

Deploy `dist/` to any static host (Vercel, Netlify, GitHub Pages). For a GitHub Pages project site build with the repo path as the base: `BASE_PATH=/siege-wheels/ npm run build`. It installs as a fullscreen landscape app and works offline.

## How to play

Build your castle in Build Castle (70-point budget, stone costs 2, wood 1, 3 heroes on solid blocks). Select a hero (bottom chips), pull back from your castle and release to fire. Win by killing the enemy crew or reducing their castle to under 20% of its blocks. Wins earn trophies and coins; spend coins on hero levels in Crew & Upgrades.

Workshop: spend coins on Reinforced Walls (+12% block HP per level) and Bigger Budget (+8 build points per level), 5 levels each. Sound is synthesized in the browser; toggle it from the menu or battle screen.

Heroes: Cannoneer (balanced), Bomber (big blast), Driller (bores through 3 blocks), Medic (heals crew), Rallier (+60% to the next shot).

## Art

Sprites come from the supplied Siege Wheels Asset Pack (16 PNGs, original art; the pack's art direction notes ask that it not copy Castle Busters). The raw PNGs had a semi-transparent halo with stray coloured specks and a lot of empty canvas, so `tools/prep_assets.py` cleans, crops and resizes them into `public/assets/` (about 0.6 MB total):

```bash
pip install pillow numpy scipy
python3 tools/prep_assets.py <pack>/individual_png public/assets
```

Round 2 (heroes, effects, backgrounds, UI) is specified in `docs/Siege_Wheels_Asset_Pack_Round2.xlsx`. The same script also handles those files: solid sprites on a flat magenta background are keyed out, glow effects on flat black become additive-ready alpha, and full-bleed backgrounds become JPEGs.

Used so far: stone and crate blocks (swapping to the cracked or broken sprite under 50% HP), wheels, cannonball and fuse-barrel projectiles, explosion and dust effects, coins, medal, and the cart, watchtower and keep on the menu. The armoured metal block is the Reinforced Walls icon. The blue crystal is not used yet (no premium currency in the game).

## Architecture

- `src/sim/` is pure TypeScript with no Phaser import: grid castles, projectile physics, damage, collapse, win check, AI. It is deterministic (seeded RNG, serializable `Shot {heroId, angle, power}`), so online PvP later means sending shots over a WebSocket and replaying them on both clients.
- `src/scenes/` is Phaser rendering and input (Boot, Menu, Crew, Builder, Workshop, Battle).
- `src/save.ts` persists trophies, coins, hero levels, crew, castle layout and castle upgrades in localStorage. `src/audio.ts` is the WebAudio sound kit.

## Next steps

1. Wind, more heroes, Trophy Road arenas.
2. Online PvP: authoritative server running `src/sim`, matchmaking, ranked ladder.
