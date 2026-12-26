import type { TileMap } from '../../core/tilemap';
import { colors } from '../../theme';
import { stamp } from '../art';
import { chance } from './deck';
import { isEdge, type FloorPainter } from './plain';

/** Printed dots: distance between them, and the tilt of the screen. */
const DOT = 9, COS = Math.cos(0.35), SIN = Math.sin(0.35);
const LAMPS = ['#ff2f6d', '#3f74f0', '#e8b21a'];
const HOUSES = ['#2a2456', '#241f4a', '#322150', '#1f2850'];
const NEONS = ['neon0', 'neon1', 'neon2', 'neon3', 'neon4'];

/** Side of a small free-standing block (1 or 2 tiles) whose top left corner is here, or 0. */
function standAt(map: TileMap, c: number, r: number): number {
  if (!map.isSolid(c, r) || map.isSolid(c - 1, r) || map.isSolid(c, r - 1)) return 0;
  for (const s of [1, 2]) {
    let free = true;
    for (let i = -1; i <= s; i++) if (map.isSolid(c + i, r - 1) || map.isSolid(c + i, r + s) || map.isSolid(c - 1, r + i) || map.isSolid(c + s, r + i)) free = false;
    if (free) return s;
  }
  return 0;
}
const inStand = (map: TileMap, c: number, r: number) => standAt(map, c, r) > 0 || standAt(map, c - 1, r) > 1 || standAt(map, c, r - 1) > 1 || standAt(map, c - 1, r - 1) > 1;

/** Wet asphalt under colored lamps, house fronts to the north, dark roofs all round. */
export const paintStreet: FloorPainter = (g, map, centers, box) => {
  const t = map.tile;
  const c0 = Math.floor(box.x0 / t) - 3, c1 = Math.ceil(box.x1 / t) + 3;
  const r0 = Math.floor(box.y0 / t) - 3, r1 = Math.ceil(box.y1 / t) + 3;
  g.fillStyle = colors.void;
  g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);

  const ground = new Path2D();
  const each = (f: (c: number, r: number, x: number, y: number) => void) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) f(c, r, c * t, r * t);
  };
  each((c, r, x, y) => {
    if (!map.isSolid(c, r) || inStand(map, c, r)) ground.rect(x - 0.5, y - 0.5, t + 1, t + 1);
  });
  g.save();
  g.clip(ground);
  g.fillStyle = colors.floorA;
  g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  // worn patches and road markings
  each((c, r, x, y) => {
    const roll = chance(c >> 1, r >> 1, 5);
    if (roll < 0.16) {
      g.fillStyle = roll < 0.08 ? '#191932' : colors.floorB;
      g.fillRect((c >> 1) * 2 * t + 5, (r >> 1) * 2 * t + 9, t * 2 - 8, t * 2 - 16);
    }
    if (r % 9 === 4 && c % 4 < 2) {
      g.fillStyle = '#4a4a7a';
      g.globalAlpha = 0.75;
      g.beginPath();
      g.moveTo(x + (c % 4 ? 0 : 6), y + 13);
      g.lineTo(x + (c % 4 ? 24 : t + 1), y + 13);
      g.lineTo(x + (c % 4 ? 20 : t + 1), y + 19);
      g.lineTo(x + (c % 4 ? 0 : 2), y + 19);
      g.fill();
      g.globalAlpha = 1;
    } else if (chance(c, r, 11) < 0.007) {
      g.fillStyle = '#12122a';
      g.strokeStyle = '#3a3a66';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x + 16, y + 16, 15, 10, 0, 0, 7);
      g.fill();
      g.stroke();
      g.beginPath();
      for (let i = -1; i < 2; i++) { g.moveTo(x + 8, y + 16 + i * 4); g.lineTo(x + 24, y + 16 + i * 4); }
      g.stroke();
    }
  });
  // lamplight, printed in dots; every room has its own color
  const spots = centers.map((p, i) => ({ ...p, color: LAMPS[i % LAMPS.length]! }));
  const paths = new Map(LAMPS.map((l) => [l, new Path2D()]));
  const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].map(([x, y]) => [(x! * COS + y! * SIN) / DOT, (-x! * SIN + y! * COS) / DOT]);
  const us = corners.map((k) => k[0]!), vs = corners.map((k) => k[1]!);
  for (let v = Math.floor(Math.min(...vs)); v <= Math.max(...vs) + 1; v++) {
    for (let u = Math.floor(Math.min(...us)); u <= Math.max(...us) + 1; u++) {
      const x = (u * COS - v * SIN) * DOT, y = (u * SIN + v * COS) * DOT;
      if (x < box.x0 - DOT || x > box.x1 + DOT || y < box.y0 - DOT || y > box.y1 + DOT) continue;
      let best = 0, color = '';
      for (const p of spots) {
        const light = 1 - Math.hypot(x - p.x, (y - p.y) * 1.2) / 390;
        if (light > best) [best, color] = [light, p.color];
      }
      const radius = best ** 0.8 * DOT * 0.52;
      if (radius < 0.5) continue;
      const path = paths.get(color)!;
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, 7);
    }
  }
  g.globalAlpha = 0.3; // dim enough for the crowd to stand out
  for (const [color, path] of paths) {
    g.fillStyle = color;
    g.fill(path);
  }
  g.globalAlpha = 1;
  g.restore();

  // roofs and house fronts
  each((c, r, x, y) => {
    if (!map.isSolid(c, r) || inStand(map, c, r)) return;
    if (isEdge(map, c, r) || isEdge(map, c, r + 1)) {
      g.fillStyle = colors.wallTop;
      g.fillRect(x, y, t + 0.5, t + 0.5);
      if (chance(c, r, 21) < 0.06 && map.isSolid(c, r + 1)) {
        g.fillStyle = '#2b2b57';
        g.fillRect(x + 7, y + 8, 18, 15);
        g.fillStyle = '#1c1c3c';
        for (let i = 0; i < 3; i++) g.fillRect(x + 9, y + 10 + i * 4, 14, 2);
      }
    }
  });
  each((c, r, x, y) => {
    if (!map.isSolid(c, r) || map.isSolid(c, r + 1) || inStand(map, c, r)) return;
    const house = Math.floor((c + (r % 5)) / 5);
    const up = map.isSolid(c, r - 1) ? 14 : 0;
    g.fillStyle = HOUSES[Math.floor(chance(house, r, 31) * HOUSES.length)]!;
    g.fillRect(x, y - up, t + 0.5, t + up);
    for (const wx of [5, 19]) {
      const roll = chance(c * 2 + (wx > 9 ? 1 : 0), r, 41);
      g.fillStyle = roll < 0.24 ? '#ffd21f' : roll < 0.36 ? '#ff2f6d' : '#0f0f22';
      g.fillRect(x + wx, y - up + 8, 9, 15);
      if (up) {
        g.fillStyle = '#0f0f22';
        g.fillRect(x + wx, y - up + 29, 9, 10);
      }
    }
    g.fillStyle = '#4a4a86';
    g.fillRect(x, y - up, t + 0.5, 3);
    g.fillStyle = colors.barBack;
    if ((c + (r % 5)) % 5 === 0) g.fillRect(x - 1.5, y - up, 3, t + up);
    g.fillRect(x, y + t - 3, t + 0.5, 3);
  });
  // ink lines and kerbs where houses meet the street
  each((c, r, x, y) => {
    if (!map.isSolid(c, r) || inStand(map, c, r)) return;
    const open = (i: number, j: number) => !map.isSolid(c + i, r + j);
    for (const [w, color, o] of [[7, '#3a3a66', 2], [4, colors.barBack, 0]] as const) {
      g.fillStyle = color;
      if (open(0, 1)) g.fillRect(x - (open(-1, 0) ? w - 2 : 0), y + t - 1, t + (open(-1, 0) ? w - 2 : 0) + (open(1, 0) ? w - 2 : 0), w - 1);
      if (open(0, -1)) g.fillRect(x, y - w + o + 1, t, w - 1);
      if (open(-1, 0)) g.fillRect(x - w + o + 1, y, w - 1, t);
      if (open(1, 0)) g.fillRect(x + t - o, y, w - 1, t);
    }
  });

  // what stands about, back to front; signs hang on the fronts
  each((c, r, x, y) => {
    const s = standAt(map, c, r);
    if (s === 1) stamp(g, 'dumpster', x + t / 2, y + t - 1, 56, chance(c, r, 2) < 0.5);
    if (s === 2) stamp(g, 'kiosk', x + t, y + t * 2 - 2, 82);
    if (s || !map.isSolid(c, r) || map.isSolid(c, r + 1) || inStand(map, c, r)) return;
    const roll = chance(c, r, 1);
    const wide = !map.isSolid(c + 1, r + 1) && !map.isSolid(c - 1, r + 1) && map.isSolid(c + 1, r) && map.isSolid(c - 1, r);
    if (wide && c % 3 === 0 && roll < 0.42) stamp(g, NEONS[Math.floor(chance(c, r, 3) * NEONS.length)]!, x + t / 2, y + 8, 82);
    else if (roll < 0.5) stamp(g, 'trash', x + 18, y + t + 3, 50);
    else if (roll < 0.57) stamp(g, 'hydrant', x + 12, y + t + 4, 50);
    else if (roll < 0.63) stamp(g, 'lamp', x + 16, y + t + 4, 62, c % 2 === 0);
  });
};
