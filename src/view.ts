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
 * Landscape-first layout. The 960x540 canvas is letterboxed (never rotated) inside the stage, which already
 * excludes the device safe areas. Portrait phones are covered by the "rotate your device" overlay in
 * index.html, so every pointer position maps to the canvas through Phaser's ordinary bounds maths.
 * The DOM HUD is sized to exactly the canvas rectangle and receives `--u`, CSS pixels per world unit.
 */
export function fitCanvas(game: Phaser.Game, stage: HTMLElement) {
  const hud = document.getElementById('hud');
  const style = game.canvas.style;

  const layout = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const k = Math.min(w / WORLD_W, h / WORLD_H);
    const cw = Math.floor(WORLD_W * k), ch = Math.floor(WORLD_H * k);
    const left = Math.round((w - cw) / 2), top = Math.round((h - ch) / 2);
    Object.assign(style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${cw}px`, height: `${ch}px`, transform: 'none' });
    if (hud) {
      Object.assign(hud.style, { left: `${left}px`, top: `${top}px`, width: `${cw}px`, height: `${ch}px` });
      hud.style.setProperty('--u', `${cw / WORLD_W}px`);
    }
    game.scale.refresh();
  };
  new ResizeObserver(layout).observe(stage);
  window.addEventListener('orientationchange', () => setTimeout(layout, 120));
  window.visualViewport?.addEventListener('resize', layout);
  layout();
}
