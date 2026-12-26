import type { TileMap } from '../../core/tilemap';
import { colors, world } from '../../theme';
import { isEdge, type FloorPainter } from './plain';

/** Height of the wall face seen from the south, in art pixels. */
const FACE = 12;

/** A steady random number, 0..1, for a place. */
export function chance(x: number, y: number, salt: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + salt * 1442695040, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Ordered dither pattern, 0..1. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;

const PLATES = ['#2c3759', '#28324f', '#303c62', '#253049'];
const MARKS = ['#8b5a3a', '#6d86a8', '#1a2140'];

export const paintDeck: FloorPainter = (g, map, centers, box) => {
  const P = world().pixel!; // everything below is in art pixels
  const at = (v: number) => Math.round(v / P);
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x * P, y * P, w * P, h * P);
  };
  const X0 = at(box.x0), Y0 = at(box.y0), X1 = at(box.x1), Y1 = at(box.y1);
  const t = map.tile;
  const solidAt = (x: number, y: number) => map.isSolid(Math.floor((x * P) / t), Math.floor((y * P) / t));

  // space, with a planet somewhere below
  fill(X0, Y0, X1 - X0, Y1 - Y0, colors.void);
  const px = at(map.width * 0.62), py = at(map.height * 0.55), size = 190;
  for (let y = Y0; y < Y1; y++) {
    for (let x = X0; x < X1; x++) {
      const d = Math.hypot(x - px, y - py);
      if (d < size) {
        const lit = ((px - x) * 0.8 + (py - y) * 0.6) / size + (dither(x, y) - 0.5) * 0.24;
        const c = lit > 0.75 ? '#5e2f5c' : lit > 0.45 ? '#3f2350' : lit > 0.1 ? '#281a3c' : '#140f26';
        fill(x, y, 1, 1, c);
        continue;
      }
      const s = chance(x, y, 11);
      if (s < 0.004) fill(x, y, 1, 1, s < 0.0008 ? '#ffffff' : s < 0.002 ? '#8fa5c8' : '#475a8c');
    }
  }

  const c0 = Math.floor(box.x0 / t) - 1, c1 = Math.ceil(box.x1 / t) + 1;
  const r0 = Math.floor(box.y0 / t) - 1, r1 = Math.ceil(box.y1 / t) + 2;
  const floor = (c: number, r: number) => !map.isSolid(c, r);

  // deck plates, two tiles wide and laid like bricks
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (!floor(c, r)) continue;
      const x = at(c * t), y = at(r * t), w = at((c + 1) * t) - x, h = at((r + 1) * t) - y;
      const plate = (c + (r % 2) + 400) >> 1;
      const left = (c + (r % 2)) % 2 === 0;
      const kind = chance(plate, r, 1);
      fill(x, y, w, h, PLATES[Math.floor(chance(plate, r, 2) * 4)]!);
      fill(x, y, w, 1, '#3d4c78');
      fill(x, y + h - 1, w, 1, '#192038');
      if (left) fill(x, y, 1, h, '#192038');
      const rx = left ? x + 2 : x + w - 2;
      fill(rx, y + 2, 1, 1, '#54689c');
      fill(rx, y + h - 3, 1, 1, '#141a30');
      if (kind < 0.13) for (let i = 3; i < h - 2; i += 2) fill(left ? x + 3 : x, y + i, w - 3, 1, '#0e1324'); // grating
      else if (kind > 0.94 && left) {
        fill(x + 4, y + 3, 7, 5, '#141a30');
        fill(x + 5, y + 4, 2, 1, chance(plate, r, 3) < 0.5 ? '#6ff2de' : '#ffd35a');
      }
      for (let i = 0; i < 3; i++) if (chance(c * 3 + i, r, 4) < 0.35) fill(x + Math.floor(chance(c, r * 3 + i, 5) * w), y + Math.floor(chance(c * 5 + i, r, 6) * h), 1 + (i & 1), 1, MARKS[i]!);
    }
  }

  // worn yellow guide lines ring the middle of each hold
  centers.forEach((p, i) => {
    const cx = at(p.x), cy = at(p.y), a = 34 + (i % 3) * 5, b = 22 + (i % 2) * 4;
    for (let k = -a; k <= a; k++) for (const [x, y] of [[cx + k, cy - b], [cx + k, cy + b]] as const) if (!solidAt(x, y) && Math.abs(k) > 7 && chance(x, y, 8) < 0.62) fill(x, y, 1, 1, '#8a6a34');
    for (let k = -b; k <= b; k++) for (const [x, y] of [[cx - a, cy + k], [cx + a, cy + k]] as const) if (!solidAt(x, y) && Math.abs(k) > 5 && chance(x, y, 8) < 0.62) fill(x, y, 1, 1, '#8a6a34');
  });

  // walls
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (floor(c, r) || !isEdge(map, c, r)) continue;
      const x = at(c * t), y = at(r * t), w = at((c + 1) * t) - x, h = at((r + 1) * t) - y;
      if (box.x1 < c * t || box.y1 < r * t) continue;
      const south = floor(c, r + 1), north = floor(c, r - 1), west = floor(c - 1, r), east = floor(c + 1, r);
      const alone = (floor(c - 1, r) || floor(c + 1, r)) && (floor(c, r - 1) || floor(c, r + 1)) && isCargo(map, c, r);
      if (alone) {
        // one stack, one color
        const left = map.isSolid(c - 1, r) ? c - 1 : c, top = map.isSolid(c, r - 1) ? r - 1 : r;
        crate(fill, x, y, w, h, chance(left, top, 9), south);
        continue;
      }
      fill(x, y, w, h, colors.wallTop);
      if (chance(c, r, 7) < 0.4) fill(x + 3, y + 3, w - 6, 1, '#232c4e');
      if (chance(c, r, 12) < 0.2) fill(x + 4, y + 5, 4, 3, '#0e1324');
      if (south) wallFace(fill, x, y + h - FACE, w, c, r);
      if (north) fill(x, y, w, 1, '#8fa5c8');
      if (west) fill(x, y, 1, h, '#5a6e9c');
      if (east) fill(x + w - 1, y, 1, h, '#5a6e9c');
      if (!south && map.isSolid(c, r + 1) && !isEdge(map, c, r + 1)) fill(x, y + h - 1, w, 1, '#28345a');
    }
  }
  // the wall throws a soft shadow, and its lamps throw light
  for (let y = Y0; y < Y1; y++) {
    for (let x = X0; x < X1; x++) {
      if (solidAt(x, y)) continue;
      let up = 1;
      while (up <= 5 && !solidAt(x, y - up)) up++;
      if (up <= 5 && dither(x, y) > up / 6.5) fill(x, y, 1, 1, 'rgba(8, 9, 20, 0.55)');
    }
  }
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const color = lamp(map, c, r);
      if (!color) continue;
      const cx = at((c + 0.5) * t), cy = at((r + 1) * t);
      for (let y = 0; y < 17; y++) for (let x = -17; x <= 17; x++) {
        const k = 1 - Math.hypot(x, y * 1.25) / 18;
        if (k > dither(cx + x, cy + y) * 0.9 && !solidAt(cx + x, cy + y)) fill(cx + x, cy + y, 1, 1, color);
      }
    }
  }
};

/** Pillars stand free inside a room: every way out of them is floor within two tiles. */
function isCargo(map: TileMap, c: number, r: number): boolean {
  const open = (dc: number, dr: number) => !map.isSolid(c + dc, r + dr) || !map.isSolid(c + dc * 2, r + dr * 2);
  return open(1, 0) && open(-1, 0) && open(0, 1) && open(0, -1);
}

function lamp(map: TileMap, c: number, r: number): string | null {
  if (!map.isSolid(c, r) || map.isSolid(c, r + 1) || isCargo(map, c, r)) return null;
  const k = chance(c, r, 20);
  return k < 0.09 ? 'rgba(111, 242, 222, 0.2)' : k < 0.16 ? 'rgba(255, 79, 160, 0.2)' : k < 0.24 ? 'rgba(255, 211, 90, 0.17)' : null;
}

type Fill = (x: number, y: number, w: number, h: number, color: string) => void;

function wallFace(fill: Fill, x: number, y: number, w: number, c: number, r: number): void {
  fill(x, y, w, FACE, '#34416a');
  fill(x, y, w, 1, '#a9bcd8');
  fill(x, y + 1, w, 1, '#54689c');
  fill(x, y + FACE - 2, w, 2, '#111629');
  fill(x + w - 1, y + 2, 1, FACE - 4, '#232c4e');
  const k = chance(c, r, 20);
  if (k < 0.24) {
    const color = k < 0.09 ? '#6ff2de' : k < 0.16 ? '#ff4fa0' : '#ffd35a';
    fill(x + 3, y + 3, w - 6, 4, '#0b0f20');
    fill(x + 4, y + 4, w - 8, 2, color);
  } else if (k < 0.42) {
    // a window onto the stars
    fill(x + 2, y + 2, w - 5, 6, '#8fa5c8');
    fill(x + 3, y + 3, w - 7, 4, '#080914');
    fill(x + 5, y + 4, 1, 1, '#ffffff');
  } else if (k < 0.56) {
    for (let i = 0; i < 3; i++) fill(x + 2, y + 3 + i * 2, w - 5, 1, '#111629');
  } else if (k < 0.63) {
    fill(x + 3, y + 2, 5, 7, '#7a2f1a');
    fill(x + 3, y + 2, 5, 1, '#ffa552');
    fill(x + 6, y + 5, 1, 1, '#ffd35a');
  }
  // pipes run the length of every wall
  if (k >= 0.56 || k < 0.24) {
    fill(x, y + 7, w, 1, '#b4632a');
    fill(x, y + 8, w, 1, '#6a3320');
    if (chance(c, r, 21) < 0.3) fill(x + 5, y + 6, 2, 3, '#dd9a66');
  }
}

/** Cargo that nobody came for. */
function crate(fill: Fill, x: number, y: number, w: number, h: number, k: number, south: boolean): void {
  const [side, body, light, mark] = k < 0.45 ? ['#54291f', '#9a5736', '#dd9a66', '#6a3320'] : k < 0.8 ? ['#1c2744', '#475a8c', '#8fa5c8', '#28345a'] : ['#651a2e', '#a8323f', '#ff8074', '#7a2436'];
  fill(x, y, w, h, '#080914');
  const top = south ? h - 8 : h;
  fill(x + 1, y, w - 1, top, body!);
  fill(x + 1, y, w - 1, 1, light!);
  fill(x + 1, y, 1, top, light!);
  fill(x + 3, y + 3, w - 5, Math.max(1, top - 5), mark!);
  if (south) {
    fill(x + 1, y + top, w - 1, 7, side!);
    fill(x + 1, y + top, w - 1, 1, light!);
    for (let i = 2; i < w - 1; i += 4) fill(x + i, y + top + 2, 2, 4, mark!);
  }
}
