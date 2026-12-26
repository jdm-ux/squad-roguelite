import type Phaser from 'phaser';
import { artOf, spriteFor, world, type ShapeName } from '../theme';
import { artSheet } from './art';

export const ATLAS = 'shapes';
export const CELL = 64;
/** Shapes are drawn with this radius inside their cell. */
export const SHAPE_RADIUS = 26;
/** Size of the plain white 'px' frame that bars stretch. */
export const PX_SIZE = 32;

type Frame = ShapeName | 'ring' | 'px' | 'glow' | 'pip1' | 'pip2';
const COLS = 5;
const FRAMES: readonly Frame[] = ['circle', 'square', 'triangle', 'diamond', 'hexagon', 'star', 'chevron', 'cross', 'ringdot', 'ring', 'px', 'glow',
  'pentagon', 'octagon', 'chest', 'coins', 'cage', 'portal', 'pip1', 'pip2'];
/** Shapes that turn to face where the unit is heading. Drawn pointing right. */
export const TURNS: ReadonlySet<ShapeName> = new Set<ShapeName>(['triangle', 'chevron']);

/** Every placeholder sprite lives in one texture, so the whole crowd is one draw call. */
export function buildShapeAtlas(scene: Phaser.Scene): void {
  if (scene.textures.exists(ATLAS)) return;
  const tex = scene.textures.createCanvas(ATLAS, CELL * COLS, CELL * Math.ceil(FRAMES.length / COLS))!;
  const g = tex.getContext();
  FRAMES.forEach((name, i) => {
    const ox = (i % COLS) * CELL;
    const oy = Math.floor(i / COLS) * CELL;
    g.save();
    g.translate(ox + CELL / 2, oy + CELL / 2);
    drawFrame(g, name);
    g.restore();
    const inset = name === 'px' ? (CELL - PX_SIZE) / 2 : 0;
    tex.add(name, 0, ox + inset, oy + inset, CELL - inset * 2, CELL - inset * 2);
  });
  tex.refresh();
}

const R = SHAPE_RADIUS;

/** Draw one frame around the origin. White, so a tint can color it. */
function drawFrame(g: CanvasRenderingContext2D, name: Frame): void {
  const poly = (n: number, turn: number, inner = 0) => {
    const steps = inner ? n * 2 : n;
    for (let i = 0; i < steps; i++) {
      const a = turn + (i / steps) * Math.PI * 2;
      const r = inner && i % 2 ? inner : R;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  };
  g.fillStyle = '#fff';
  g.strokeStyle = '#1a1c22'; // tint multiplies, so the outline stays dark
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  switch (name) {
    case 'circle': case 'ringdot': g.arc(0, 0, R, 0, Math.PI * 2); break;
    case 'square': g.roundRect(-R * 0.88, -R * 0.88, R * 1.76, R * 1.76, 6); break;
    case 'triangle': poly(3, 0); break;
    case 'diamond': poly(4, 0); break;
    case 'hexagon': poly(6, 0); break;
    case 'pentagon': poly(5, -Math.PI / 2); break;
    case 'octagon': poly(8, Math.PI / 8); break;
    case 'chest': g.roundRect(-R, -R * 0.7, R * 2, R * 1.5, 5); break;
    case 'coins': g.arc(0, 0, R * 0.8, 0, Math.PI * 2); break;
    case 'cage': g.roundRect(-R * 0.8, -R * 0.9, R * 1.6, R * 1.8, 8); break;
    case 'star': poly(5, -Math.PI / 2, R * 0.5); break;
    case 'chevron': g.moveTo(R, 0); g.lineTo(-R * 0.7, -R * 0.85); g.lineTo(-R * 0.25, 0); g.lineTo(-R * 0.7, R * 0.85); break;
    case 'cross': {
      const a = R * 0.34, b = R * 0.95;
      for (const [x, y] of [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]] as const) g.lineTo(x, y);
      break;
    }
  }
  g.closePath();
  if (name === 'px') {
    g.fillRect(-PX_SIZE / 2 - 4, -PX_SIZE / 2 - 4, PX_SIZE + 8, PX_SIZE + 8); // margin: no bleeding either way
  } else if (name === 'ring') {
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, R + 3, 0, Math.PI * 2);
    g.stroke();
  } else if (name === 'glow') {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
  } else if (name === 'portal') {
    g.strokeStyle = '#fff';
    for (const r of [R, R * 0.68, R * 0.36]) {
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (name === 'pip1' || name === 'pip2') {
    g.lineWidth = 4;
    for (const x of name === 'pip1' ? [0] : [-13, 13]) {
      g.beginPath();
      g.arc(x, 0, 9, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  } else {
    g.fill();
    g.stroke();
    g.fillStyle = '#1a1c22';
    if (name === 'chest') {
      g.fillRect(-R, -R * 0.12, R * 2, 4);
      g.fillRect(-5, -R * 0.2, 10, 13);
    } else if (name === 'coins') {
      g.fillRect(-3, -R * 0.4, 6, R * 0.8);
    } else if (name === 'cage') {
      for (const x of [-10, 0, 10]) g.fillRect(x - 2, -R * 0.75, 4, R * 1.5);
    }
    if (name === 'ringdot') {
      g.fillStyle = '#1a1c22';
      g.beginPath();
      g.arc(0, 0, R * 0.42, 0, Math.PI * 2);
      g.fill();
    }
  }
}

const icons = new Map<string, string>();

/** The same art as on the field, as an image address for menus. */
export function iconUrl(id: string): string {
  const key = `${world().id}/${id}`;
  let url = icons.get(key);
  const art = artOf(`icon_${id}`);
  if (!url && art) {
    const { x, y, w, h } = art.frame;
    const c = document.createElement('canvas');
    const k = world().pixel ? 6 : 1; // enlarged pixels stay crisp when a menu scales the picture
    c.width = w * k;
    c.height = h * k;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = k === 1;
    g.drawImage(artSheet(), x, y, w, h, 0, 0, w * k, h * k);
    icons.set(key, (url = c.toDataURL()));
  }
  if (!url) {
    const { shape, color } = spriteFor(id);
    const blank = () => {
      const c = document.createElement('canvas');
      c.width = c.height = CELL * 2;
      return c;
    };
    const mask = blank();
    const m = mask.getContext('2d')!;
    m.scale(2, 2);
    m.translate(CELL / 2, CELL / 2);
    if (TURNS.has(shape)) m.rotate(-Math.PI / 2);
    drawFrame(m, shape);
    const out = blank();
    const g = out.getContext('2d')!;
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = 'multiply'; // tints the white, keeps the outline
    g.fillStyle = color;
    g.fillRect(0, 0, out.width, out.height);
    g.globalCompositeOperation = 'destination-in'; // cut back to the shape
    g.drawImage(mask, 0, 0);
    url = out.toDataURL();
    icons.set(key, url);
  }
  return url;
}
