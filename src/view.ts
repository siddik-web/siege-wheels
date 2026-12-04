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

/**
 * The battlefield is wide, so a phone held in portrait would shrink it to a thin strip. There the canvas
 * is drawn rotated a quarter turn instead: it fills the screen once the phone is held sideways, even with
 * rotation lock on.
 */
export function fitCanvas(game: Phaser.Game, parent: HTMLElement) {
  const touch = window.matchMedia('(pointer: coarse)');
  const style = game.canvas.style;
  let rotated = false;
  let width = 0;

  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight;
    rotated = touch.matches && h > w;
    const k = Math.min((rotated ? h : w) / WORLD_W, (rotated ? w : h) / WORLD_H);
    width = WORLD_W * k;
    Object.assign(style, {
      position: 'absolute', left: '50%', top: '50%', width: `${width}px`, height: `${WORLD_H * k}px`,
      transform: `translate(-50%, -50%)${rotated ? ' rotate(90deg)' : ''}`
    });
    game.scale.refresh();
  };
  new ResizeObserver(layout).observe(parent);
  layout();

  // Phaser maps touches assuming an upright canvas, so turn them back into canvas space first.
  const input = game.input;
  const upright = input.transformPointer.bind(input);
  input.transformPointer = (pointer, pageX, pageY, wasMove) => {
    if (!rotated) return upright(pointer, pageX, pageY, wasMove);
    const { canvasBounds: b, displayScale } = game.scale;
    const p = unrotate(pageX - b.centerX, pageY - b.centerY, game.canvas.width / width);
    upright(pointer, b.x + (p.x + game.canvas.width / 2) / displayScale.x, b.y + (p.y + game.canvas.height / 2) / displayScale.y, wasMove);
  };
}

/** Offset from the centre of a canvas rotated 90 degrees clockwise, back to unrotated canvas pixels. */
function unrotate(dx: number, dy: number, pixelsPerCss: number) {
  return { x: dy * pixelsPerCss, y: -dx * pixelsPerCss };
}
