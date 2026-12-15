import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/700.css';
import Phaser from 'phaser';
import { initAudioLifecycle } from './music';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { CrewScene } from './scenes/CrewScene';
import { BattleScene } from './scenes/BattleScene';
import { BuilderScene } from './scenes/BuilderScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { CampaignScene } from './scenes/CampaignScene';
import { AchievementsScene } from './scenes/AchievementsScene';
import { WORLD_H, WORLD_W } from './sim/types';
import { fitCanvas, RENDER_SCALE } from './view';

function start() {
  initAudioLifecycle();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: WORLD_W * RENDER_SCALE,
    height: WORLD_H * RENDER_SCALE,
    backgroundColor: '#1b2a41',
    render: { antialias: true, roundPixels: false },
    scale: { mode: Phaser.Scale.NONE, fullscreenTarget: 'stage' },
    input: { activePointers: 2 },
    scene: [BootScene, MenuScene, CrewScene, BuilderScene, WorkshopScene, CampaignScene, AchievementsScene, BattleScene]
  });

  game.events.once(Phaser.Core.Events.READY, () => fitCanvas(game, document.getElementById('stage')!));

  // exposed for debugging and automated smoke tests
  (window as unknown as { __game: Phaser.Game }).__game = game;
}

// Canvas text is rasterised once, so the font has to be ready before the first scene draws.
Promise.all(['400 20px Fredoka', '700 20px Fredoka', '500 14px Outfit', '700 14px Outfit'].map(f => document.fonts.load(f))).finally(start);
