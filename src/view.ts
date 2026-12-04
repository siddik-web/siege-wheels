import Phaser from 'phaser';
import { WORLD_H, WORLD_W } from './sim/types';

/**
 * Device pixels per world unit. The canvas is created at this multiple of the 960x540 design size and
 * every scene's camera zooms by the same factor, so game code keeps working in design coordinates.
 */
export const RENDER_SCALE = (() => {
  const long = Math.max(window.screen.width, window.screen.height);
  const short = Math.min(window.screen.width, window.screen.height);
  const fit = Math.min(long / WORLD_W, short / WORLD_H) * (window.devicePixelRatio || 1);
  return Math.min(3, Math.max(1.5, Math.ceil(fit * 2) / 2));
})();

export function setupCamera(scene: Phaser.Scene) {
  scene.cameras.main.setZoom(RENDER_SCALE).centerOn(WORLD_W / 2, WORLD_H / 2).fadeIn(180, 16, 26, 44);
}
