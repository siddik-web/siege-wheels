# Siege Wheels

**Siege Wheels** is a turn-based artillery strategy game built with Phaser 3, TypeScript and Vite. Command a crew of heroes, build a fortress on wheels, and destroy the opposing castle in physics-driven battles.

The game is a Progressive Web App (PWA), designed for landscape play on mobile and desktop. It can be installed and supports offline play after its assets have been cached.

**Play:** https://siddik-web.github.io/siege-wheels/

## Features

- **Destructible castles:** Build with stone and wood blocks. Projectile impacts damage structures, and unsupported blocks collapse.
- **Turn-based artillery:** Aim by pulling back from your hero, then release to fire. Projectile motion uses a deterministic TypeScript simulation.
- **Five playable heroes:**
  - **Cannoneer** — balanced artillery damage.
  - **Bomber** — powerful, wide-radius explosions.
  - **Driller** — penetrates blocks before its final impact.
  - **Medic** — heals surviving crew members.
  - **Rallier** — boosts the crew's next attack.
- **Build Castle:** Design a custom fortress with a limited build-point budget and three hero positions.
- **Crew & Upgrades:** Choose your three battle heroes and spend coins to improve their levels.
- **Workshop:** Upgrade Reinforced Walls for more block HP and Bigger Budget for additional castle-building points. Each upgrade has five levels.
- **Battle challenges:** Each battle assigns one randomly selected objective:
  - **Quick Siege:** Win in 8 turns or fewer.
  - **Protect the Crew:** Win with at least two heroes alive.
  - **Demolition Expert:** Destroy at least 12 enemy blocks.
  
  Completing the assigned challenge grants **45 bonus coins** in addition to the normal battle reward.
- **Progression:** Earn coins and trophies from battles. Enemy difficulty increases as your trophy count grows.
- **Mobile-friendly controls:** Touch and mouse aiming, landscape game layout, synthesized sound effects, and a sound toggle.
- **Faction-safe explosions:** Attacks damage opposing structures and heroes only; friendly castles and crew are protected from splash damage.
- **Local persistence:** Coins, trophies, hero levels, selected crew, castle layout and workshop upgrades are saved in browser localStorage.

## How to play

1. Open the game and enter **Build Castle** to customize your fortress, or use the default layout.
2. Place stone, wood and hero slots within the available build budget. The layout must contain three valid hero positions supported by solid blocks.
3. Open **Crew & Upgrades** to select three heroes and spend coins on their levels.
4. Start a battle. Select one of your heroes, pull back from your castle to aim and set shot power, then release to fire.
5. Use support heroes' **USE ABILITY** action when it is their turn.
6. Watch the challenge progress during the battle. Complete its objective to earn the 45-coin bonus.
7. Spend battle rewards in **Crew & Upgrades** and the **Workshop** to prepare for harder opponents.

You win by defeating the enemy crew or reducing the enemy castle below 20% of its starting blocks.

## Requirements

- Node.js 20 or newer
- npm

## Development

Install dependencies:

```bash
npm ci
```

Start the Vite development server:

```bash
npm run dev
```

Run the test suite:

```bash
npm test
```

Run the TypeScript check and production build:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run build
npm run preview
```

The production output is written to `dist/`.

## Deployment

The repository includes a GitHub Actions workflow at `.github/workflows/deploy.yml`. It runs on pushes to `main`, pull requests targeting `main`, and manual dispatch.

The workflow:

1. Installs dependencies with `npm ci`.
2. Runs the Vitest suite with `npm test`.
3. Runs the TypeScript check and Vite production build.
4. Builds with `BASE_PATH=/siege-wheels/` for the GitHub Pages project-site URL.
5. Uploads `dist/` and deploys it to GitHub Pages (pushes/manual runs only; pull requests are build-and-test checks).

For a local GitHub Pages-style build:

```bash
BASE_PATH=/siege-wheels/ npm run build
```

For another static host, build with the appropriate base path for that host.

## Architecture

- `src/sim/` — Phaser-independent TypeScript game simulation: castle construction, projectile physics, damage, explosion handling, block collapse, turn flow, win conditions and AI. The simulation uses seeded randomness and serializable shot data, making it suitable for deterministic tests and a possible future multiplayer implementation.
- `src/scenes/` — Phaser scenes and presentation: Boot, Menu, Crew, Builder, Workshop and Battle.
- `src/save.ts` — local save data, progression, hero levels and castle upgrade calculations.
- `src/audio.ts` — synthesized Web Audio sound effects.
- `public/assets/` — game sprites and visual assets.
- `tools/prep_assets.py` — source-art cleanup and asset preparation utility.

## Art assets

The game uses the supplied Siege Wheels Asset Pack and original game naming/art direction. The asset preparation script cleans, crops and resizes source PNGs into `public/assets/`.

To run the asset preparation script:

```bash
pip install pillow numpy scipy
python3 tools/prep_assets.py <pack>/individual_png public/assets
```

Round 2 art direction and asset requirements are documented in `docs/Siege_Wheels_Asset_Pack_Round2.xlsx`. The preparation script also supports keyed sprites, additive-ready effects and full-bleed backgrounds.

## Current scope and possible future work

The current game is a single-player experience against AI opponents. Online PvP and matchmaking are not implemented.

Possible future additions:

1. More arenas, environmental hazards and weather effects.
2. Additional heroes, weapons and special abilities.
3. A structured campaign, boss battles and milestone rewards.
4. More challenge types and difficulty modifiers.
5. Online PvP with an authoritative server, matchmaking and ranked play.

## License

Check the repository for license and asset-pack terms before redistributing the game or its assets.
