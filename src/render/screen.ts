import type Phaser from 'phaser';
import { world } from '../theme';

/** Extra zoom chosen with the mouse wheel, in pixel worlds: whole screen pixels per art pixel, added to the fitting number. */
let step = 0;
let asked = 0;
/** Show a whole room at full resolution instead (speed test). */
let whole = false;

/** Canvas size in its own pixels, and how much the page enlarges it. */
export function screenSize(): { width: number; height: number; zoom: number } {
  const dpr = window.devicePixelRatio || 1;
  const { pixel, view = 720 } = world();
  if (!pixel || whole) {
    // device resolution, capped so high-density laptops are not overworked
    const d = Math.min(dpr, 2);
    return { width: innerWidth * d, height: innerHeight * d, zoom: 1 / d };
  }
  // one art pixel covers a whole number of screen pixels, so all of them look the same size
  const fit = Math.max(1, Math.round((innerHeight * dpr) / (view / pixel)));
  step = Math.max(-Math.floor(fit / 2), Math.min(fit, step));
  const n = fit + step;
  const even = (v: number) => Math.ceil(v / 2) * 2;
  return { width: even((innerWidth * dpr) / n), height: even((innerHeight * dpr) / n), zoom: n / dpr };
}

export function fitScreen(game: Phaser.Game, showAll = false): void {
  whole = showAll;
  const { width, height, zoom } = screenSize();
  game.canvas.style.imageRendering = world().pixel ? 'pixelated' : '';
  if (game.scale.zoom !== zoom) game.scale.setZoom(zoom);
  if (game.scale.width !== width || game.scale.height !== height) game.scale.resize(width, height);
  // zoom and size changing together leave the size on the page behind
  game.canvas.style.width = `${width * zoom}px`;
  game.canvas.style.height = `${height * zoom}px`;
  // Phaser only resizes cameras that matched the size before; make sure
  for (const s of game.scene.getScenes(true)) s.cameras.main.setSize(width, height);
}

/** Point a camera near the hero. `down` moves the picture up by this share of the screen, clear of the shop. */
export function aim(cam: Phaser.Cameras.Scene2D.Camera, game: Phaser.Game, x: number, y: number, hero: { x: number; y: number }, wheel: number, down = 0): void {
  const { pixel, view = 720 } = world();
  if (!pixel) {
    const zoom = (cam.height / view) * 1.1 ** wheel;
    cam.setZoom(zoom);
    cam.centerOn(x, y + (cam.height * down) / zoom);
    return;
  }
  const want = Math.round(wheel / 2);
  if (want !== asked || whole) {
    asked = step = want;
    fitScreen(game);
  }
  cam.setZoom(1 / pixel);
  const snap = (v: number) => Math.round(v / pixel) * pixel;
  // rounded relative to the hero, or the two would round differently and the hero would tremble
  cam.centerOn(snap(hero.x) - snap(hero.x - x), snap(hero.y) - snap(hero.y - y - cam.height * pixel * down));
}
