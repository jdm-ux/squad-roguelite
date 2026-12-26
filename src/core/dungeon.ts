import type { Rng } from './rng';
import { TileMap } from './tilemap';

export interface LayoutJson {
  gridCols: number; gridRows: number; cellCols: number; cellRows: number; tile: number;
  roomMin: number; roomMax: number; corridor: number; loopChance: number; pillarChance: number;
}
export interface FloorJson {
  rooms: number; roomBudget: number; enemyPower: number; enemies: Record<string, number>;
  chests: number; recruits: number; shrines: number; caches: number; cacheGold: [number, number];
}
export interface DungeonJson {
  id: string; boss: string; layout: LayoutJson; floors: FloorJson[];
  danger: { seconds: number; statStep: number; waveEvery: number; waveBudget: number; waveBudgetStep: number; waveGold: number; /** Seconds by which each wave follows sooner than the last, down to `waveMin`. */ waveSooner?: number; waveMin?: number };
}

export interface Room {
  index: number;
  /** Tile rectangle. */
  c: number; r: number; w: number; h: number;
  /** Centre in world units. */
  x: number; y: number;
  links: number[];
  /** Rooms to cross from the start. */
  depth: number;
}
export interface FloorPlan { map: TileMap; rooms: Room[]; start: Room; exit: Room }

/** Rooms on a coarse grid, grown outward from one cell so they are always connected, plus a few loops. */
export function generateFloor(layout: LayoutJson, roomCount: number, rng: Rng): FloorPlan {
  const { gridCols, gridRows, cellCols, cellRows, tile } = layout;
  const map = new TileMap(gridCols * cellCols, gridRows * cellRows, tile);
  map.solid.fill(1);
  const roomAt = new Map<number, Room>();
  const rooms: Room[] = [];

  const addRoom = (cell: number): Room => {
    const w = layout.roomMin + rng.int(Math.min(layout.roomMax, cellCols - 3) - layout.roomMin + 1);
    const maxH = Math.min(layout.roomMax, cellRows - 3);
    const h = layout.roomMin + rng.int(maxH - layout.roomMin + 1);
    const c = (cell % gridCols) * cellCols + 1 + rng.int(cellCols - w - 1);
    const r = Math.floor(cell / gridCols) * cellRows + 1 + rng.int(cellRows - h - 1);
    const room: Room = { index: rooms.length, c, r, w, h, x: (c + w / 2) * tile, y: (r + h / 2) * tile, links: [], depth: -1 };
    rooms.push(room);
    roomAt.set(cell, room);
    return room;
  };
  const neighbours = (cell: number) => {
    const c = cell % gridCols;
    const out: number[] = [];
    if (c > 0) out.push(cell - 1);
    if (c < gridCols - 1) out.push(cell + 1);
    if (cell >= gridCols) out.push(cell - gridCols);
    if (cell < gridCols * (gridRows - 1)) out.push(cell + gridCols);
    return out;
  };
  const link = (a: Room, b: Room) => {
    a.links.push(b.index);
    b.links.push(a.index);
  };

  addRoom(rng.int(gridCols * gridRows));
  while (rooms.length < Math.min(roomCount, gridCols * gridRows)) {
    const open: [number, number][] = [];
    for (const cell of roomAt.keys()) for (const n of neighbours(cell)) if (!roomAt.has(n)) open.push([cell, n]);
    const [from, to] = rng.pick(open);
    link(roomAt.get(from)!, addRoom(to));
  }
  for (const [cell, a] of roomAt) {
    for (const n of neighbours(cell)) {
      const b = roomAt.get(n);
      if (b && n > cell && !a.links.includes(b.index) && rng.next() < layout.loopChance) link(a, b);
    }
  }

  const carve = (c0: number, r0: number, w: number, h: number) => {
    for (let r = Math.max(1, r0); r < Math.min(map.rows - 1, r0 + h); r++) {
      for (let c = Math.max(1, c0); c < Math.min(map.cols - 1, c0 + w); c++) map.solid[r * map.cols + c] = 0;
    }
  };
  for (const a of rooms) {
    carve(a.c, a.r, a.w, a.h);
    pillars(map, a, layout, rng);
  }
  // corridors after pillars, so a pillar can never plug a way through
  const half = Math.floor(layout.corridor / 2);
  for (const a of rooms) {
    for (const i of a.links) {
      if (i < a.index) continue;
      const b = rooms[i]!;
      const ac = Math.floor(a.c + a.w / 2), ar = Math.floor(a.r + a.h / 2);
      const bc = Math.floor(b.c + b.w / 2), br = Math.floor(b.r + b.h / 2);
      const [turnC, turnR] = rng.next() < 0.5 ? [bc, ar] : [ac, br];
      for (const [c, r] of [[ac, ar], [bc, br]] as const) {
        carve(Math.min(c, turnC) - half, Math.min(r, turnR) - half, Math.abs(c - turnC) + layout.corridor, Math.abs(r - turnR) + layout.corridor);
      }
    }
  }
  map.finalize();

  const measure = (from: Room) => {
    for (const r of rooms) r.depth = -1;
    from.depth = 0;
    const queue = [from];
    for (let q = queue.shift(); q; q = queue.shift()) {
      for (const i of q.links) {
        const n = rooms[i]!;
        if (n.depth >= 0) continue;
        n.depth = q.depth + 1;
        queue.push(n);
      }
    }
    return rooms.reduce((far, r) => (r.depth > far.depth ? r : far), from);
  };
  // two sweeps find a far-apart pair: one becomes the start, the other the exit
  const start = measure(rooms[0]!);
  const exit = measure(start);
  return { map, rooms, start, exit };
}

function pillars(map: TileMap, room: Room, layout: LayoutJson, rng: Rng): void {
  if (rng.next() > layout.pillarChance) return;
  // mirrored pairs look deliberate and keep every gap at least two tiles wide
  const s = 1 + rng.int(2);
  const dc = 3 + rng.int(Math.max(1, Math.floor(room.w / 2) - s - 3));
  const dr = 3 + rng.int(Math.max(1, Math.floor(room.h / 2) - s - 3));
  for (const c of [room.c + dc, room.c + room.w - dc - s]) {
    for (const r of [room.r + dr, room.r + room.h - dr - s]) {
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) map.solid[(r + j) * map.cols + c + i] = 1;
    }
  }
}
