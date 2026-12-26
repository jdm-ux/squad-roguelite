import Phaser from 'phaser';
import { artOf, world } from '../theme';

/** Texture key of the current world's picture sheet. */
export const artKey = (): string => `art-${world().id}`;

let sheet: CanvasImageSource | null = null;
export const artSheet = (): CanvasImageSource => sheet!;

/** Load the current world's pictures, once, then go on. */
export function loadArt(scene: Phaser.Scene, done: () => void): void {
  const { art } = world();
  const key = artKey();
  const ready = () => {
    if (art && world().pixel) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    sheet = art ? (scene.textures.get(key).getSourceImage() as CanvasImageSource) : null;
    done();
  };
  if (!art || scene.textures.exists(key)) return ready();
  scene.load.atlas(key, art.sheet, art.frames);
  scene.load.once('complete', ready);
  scene.load.start();
}

/** Draw a frame on a plain canvas, standing at (x, y). `size` is world pixels per 100 art units. */
export function stamp(g: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, flip = false): void {
  const f = artOf(name);
  if (!f) return;
  const s = size / 100 / f.k;
  const { x: fx, y: fy, w, h } = f.frame;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(artSheet(), fx, fy, w, h, -f.pivot.x * w * s, -f.pivot.y * h * s, w * s, h * s);
  g.restore();
}
