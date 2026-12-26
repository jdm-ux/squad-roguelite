import type { TileMap } from '../../core/tilemap';
import { colors } from '../../theme';
import { stamp } from '../art';
import { isEdge, type FloorPainter, type Point } from './plain';

/** Height of the brick face of a wall, seen from the south. */
const FACE = 17;
const GROOVE = 11;

/** A steady random number, 0..1, for a tile. */
function chance(c: number, r: number, salt: number): number {
  let h = Math.imul(c * 374761393 + r * 668265263 + salt * 2147483647, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A line cut by hand: never quite straight, but always meeting its neighbours. */
function cut(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  g.moveTo(x0, y0);
  const flat = y0 === y1;
  for (let i = 1; i < 4; i++) {
    const k = i / 4;
    const off = (chance(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k), 7) - 0.5) * 2.6;
    g.lineTo(x0 + (x1 - x0) * k + (flat ? 0 : off), y0 + (y1 - y0) * k + (flat ? off : 0));
  }
  g.lineTo(x1, y1);
}

/** Carved ground: grooves ring round the middle of each room, dim enough for the dancers to stand out. */
function grooves(g: CanvasRenderingContext2D, map: TileMap, center: Point, index: number, tiles: [number, number][]): void {
  const t = map.tile;
  const area = new Path2D();
  let far = 0;
  for (const [c, r] of tiles) {
    area.rect(c * t - 0.5, r * t - 0.5, t + 1, t + 1);
    far = Math.max(far, Math.hypot(Math.abs(c * t - center.x) + t, (Math.abs(r * t - center.y) + t) * 1.4));
  }
  g.save();
  g.clip(area);
  g.strokeStyle = colors.wall;
  for (let d = 6; d < far; d += GROOVE) {
    g.globalAlpha = Math.max(0.09, 0.25 - d / 2600);
    g.lineWidth = Math.max(1.1, 3 - d / 230);
    g.beginPath();
    const steps = Math.max(72, Math.ceil(d / 2));
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wave = Math.sin(a * 3 + index) * 7 + Math.sin(a * 7 + d * 0.02) * 3 + Math.sin(a * 13 + d) * 0.6;
      const rr = d + wave * Math.min(1, d / 90);
      g.lineTo(center.x + Math.cos(a) * rr, center.y + (Math.sin(a) * rr) / 1.4);
    }
    g.stroke();
  }
  g.restore();
}

export const paintChurchyard: FloorPainter = (g, map, centers, box) => {
  const t = map.tile;
  const c0 = Math.floor(box.x0 / t) - 2, c1 = Math.ceil(box.x1 / t) + 2;
  const r0 = Math.floor(box.y0 / t) - 1, r1 = Math.ceil(box.y1 / t) + 4;
  g.fillStyle = colors.void;
  g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);

  const byRoom: [number, number][][] = centers.map(() => []);
  g.fillStyle = colors.floorA;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (map.isSolid(c, r)) continue;
      g.fillRect(c * t, r * t, t, t);
      let best = 0, near = Infinity;
      centers.forEach((p, i) => {
        const d = (p.x - (c + 0.5) * t) ** 2 + (p.y - (r + 0.5) * t) ** 2;
        if (d < near) [near, best] = [d, i];
      });
      byRoom[best]?.push([c, r]);
    }
  }
  byRoom.forEach((tiles, i) => tiles.length && grooves(g, map, centers[i]!, i, tiles));

  // walls: a pale outline all round, bricks where the wall faces the viewer
  g.lineCap = 'round';
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (!map.isSolid(c, r) || !isEdge(map, c, r)) continue;
      const x = c * t, y = r * t;
      const floor = (i: number, j: number) => !map.isSolid(c + i, r + j);
      g.fillStyle = colors.wallTop;
      g.fillRect(x, y, t, t);
      g.strokeStyle = colors.wall;
      if (floor(0, 1)) {
        const top = y + t - FACE;
        g.globalAlpha = 0.75;
        g.lineWidth = 1.6;
        g.beginPath();
        for (let k = 0; k < 2; k++) {
          const by = top + (k * FACE) / 2;
          g.moveTo(x, by);
          g.lineTo(x + t, by);
          for (let bx = k ? 8 : 0; bx < t; bx += 16) {
            const w = (chance(c * 3 + bx, r, k) - 0.5) * 3;
            g.moveTo(x + bx + w, by);
            g.lineTo(x + bx + w, by + FACE / 2);
          }
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineWidth = 2.8;
      g.beginPath();
      if (floor(0, 1)) cut(g, x, y + t, x + t, y + t);
      if (floor(0, -1)) cut(g, x, y, x + t, y);
      if (floor(-1, 0)) cut(g, x, y, x, y + t);
      if (floor(1, 0)) cut(g, x + t, y, x + t, y + t);
      g.stroke();
    }
  }

  // graves and trees crowd the walls, back to front
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (!map.isSolid(c, r) || !isEdge(map, c, r)) continue;
      const south = !map.isSolid(c, r + 1);
      const roll = chance(c, r, 1);
      const x = (c + 0.5 + (chance(c, r, 2) - 0.5) * 0.3) * t;
      const y = (r + 1) * t - (south ? FACE + 2 : 5);
      const flip = chance(c, r, 3) < 0.5;
      const back = map.isSolid(c, r - 1) && map.isSolid(c, r - 2);
      if (back && roll < 0.09) stamp(g, 'decor4', x, y, 74 + chance(c, r, 4) * 26, flip);
      else if (roll < 0.24) stamp(g, 'decor0', x, y, 62, flip);
      else if (roll < 0.36) stamp(g, 'decor1', x, y, 60, flip);
      else if (roll < 0.5) stamp(g, 'decor2', x, y, 58, flip);
      else if (roll < 0.55) stamp(g, 'decor3', x, y, 54, flip);
      else if (roll < 0.66 && south) stamp(g, 'decor5', (c + 0.5) * t, y, 66, flip);
    }
  }
};
