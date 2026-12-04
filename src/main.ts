import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { CrewScene } from './scenes/CrewScene';
import { BattleScene } from './scenes/BattleScene';
import { BuilderScene } from './scenes/BuilderScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { WORLD_H, WORLD_W } from './sim/types';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WORLD_W,
  height: WORLD_H,
  backgroundColor: '#1b2a41',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  scene: [BootScene, MenuScene, CrewScene, BuilderScene, WorkshopScene, BattleScene]
});

// exposed for debugging and automated smoke tests
(window as unknown as { __game: Phaser.Game }).__game = game;
