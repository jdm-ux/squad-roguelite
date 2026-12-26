import type { TileMap } from './tilemap';

/** Walking distance (in tiles) from every open tile to one goal, and the way there. */
export class FlowField {
  readonly dist: Int16Array;
  private readonly queue: Int32Array;
  private goal = -1;
  dx = 0;
  dy = 0;

  constructor(private readonly map: TileMap) {
    this.dist = new Int16Array(map.cols * map.rows).fill(-1);
    this.queue = new Int32Array(map.cols * map.rows);
  }

  tileAt(x: number, y: number): number {
    const { map } = this;
    const c = Math.min(map.cols - 1, Math.max(0, Math.floor(x / map.tile)));
    const r = Math.min(map.rows - 1, Math.max(0, Math.floor(y / map.tile)));
    return r * map.cols + c;
  }

  /** Cheap to call every tick: only recomputes when the goal changes tile. */
  aimAt(x: number, y: number): void {
    const goal = this.tileAt(x, y);
    if (goal === this.goal) return;
    this.goal = goal;
    const { dist, queue, map } = this;
    const { cols, rows, solid } = map;
    dist.fill(-1);
    dist[goal] = 0;
    queue[0] = goal;
    let head = 0;
    let tail = 1;
    while (head < tail) {
      const t = queue[head++]!;
      const c = t % cols;
      const d = dist[t]! + 1;
      if (c > 0 && !solid[t - 1] && dist[t - 1] === -1) { dist[t - 1] = d; queue[tail++] = t - 1; }
      if (c < cols - 1 && !solid[t + 1] && dist[t + 1] === -1) { dist[t + 1] = d; queue[tail++] = t + 1; }
      if (t >= cols && !solid[t - cols] && dist[t - cols] === -1) { dist[t - cols] = d; queue[tail++] = t - cols; }
      if (t < cols * (rows - 1) && !solid[t + cols] && dist[t + cols] === -1) { dist[t + cols] = d; queue[tail++] = t + cols; }
    }
  }

  distanceAt(x: number, y: number): number {
    return this.dist[this.tileAt(x, y)]!;
  }

  /** Sets dx, dy to a unit direction toward the goal; 0,0 when there or unreachable. */
  direction(x: number, y: number): void {
    const { map, dist } = this;
    const t = this.tileAt(x, y);
    const c0 = t % map.cols;
    const r0 = (t - c0) / map.cols;
    let best = dist[t]! < 0 ? 32767 : dist[t]!;
    let bc = c0;
    let br = r0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const c = c0 + i;
        const r = r0 + j;
        if (map.isSolid(c, r)) continue;
        if (i && j && (map.isSolid(c, r0) || map.isSolid(c0, r))) continue;
        const d = dist[r * map.cols + c]!;
        if (d >= 0 && d < best) { best = d; bc = c; br = r; }
      }
    }
    if (bc === c0 && br === r0) {
      this.dx = this.dy = 0;
      return;
    }
    const gx = (bc + 0.5) * map.tile - x;
    const gy = (br + 0.5) * map.tile - y;
    const len = Math.sqrt(gx * gx + gy * gy) || 1;
    this.dx = gx / len;
    this.dy = gy / len;
  }
}
