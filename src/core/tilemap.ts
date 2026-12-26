import type { Rng } from './rng';

export interface CollisionHit {
  x: number;
  y: number;
  /** Direction the circle was pushed (not normalized); 0,0 when nothing was hit. */
  nx: number;
  ny: number;
}

export class TileMap {
  readonly solid: Uint8Array;
  /** 1 when the tile or any neighbour is solid: lets most units skip collision. */
  private readonly nearSolid: Uint8Array;
  readonly width: number;
  readonly height: number;

  constructor(readonly cols: number, readonly rows: number, readonly tile: number) {
    this.solid = new Uint8Array(cols * rows);
    this.nearSolid = new Uint8Array(cols * rows);
    this.width = cols * tile;
    this.height = rows * tile;
  }

  isSolid(c: number, r: number): boolean {
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows || this.solid[r * this.cols + c] === 1;
  }

  solidAt(x: number, y: number): boolean {
    return this.isSolid(Math.floor(x / this.tile), Math.floor(y / this.tile));
  }

  /** Call once after editing `solid`. */
  finalize(): this {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let near = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (this.isSolid(c + i, r + j)) near = 1;
        this.nearSolid[r * this.cols + c] = near;
      }
    }
    return this;
  }

  /** Push a circle out of solid tiles. Radius must not exceed one tile. Mutates `out`. */
  collide(x: number, y: number, radius: number, out: CollisionHit): void {
    const t = this.tile;
    x = Math.min(this.width - 1, Math.max(1, x));
    y = Math.min(this.height - 1, Math.max(1, y));
    out.nx = 0;
    out.ny = 0;
    if (this.nearSolid[Math.floor(y / t) * this.cols + Math.floor(x / t)]) {
      const c0 = Math.floor((x - radius) / t);
      const c1 = Math.floor((x + radius) / t);
      const r0 = Math.floor((y - radius) / t);
      const r1 = Math.floor((y + radius) / t);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (!this.isSolid(c, r)) continue;
          const left = c * t;
          const top = r * t;
          const cx = Math.min(left + t, Math.max(left, x));
          const cy = Math.min(top + t, Math.max(top, y));
          let dx = x - cx;
          let dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= radius * radius) continue;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = (radius - d) / d;
            dx *= push;
            dy *= push;
          } else {
            // centre is inside the tile: leave through the nearest open side
            let best = Infinity;
            const l = x - left, ri = left + t - x, u = y - top, d = top + t - y;
            if (l < best && !this.isSolid(c - 1, r)) { best = l; dx = -(l + radius); dy = 0; }
            if (ri < best && !this.isSolid(c + 1, r)) { best = ri; dx = ri + radius; dy = 0; }
            if (u < best && !this.isSolid(c, r - 1)) { best = u; dx = 0; dy = -(u + radius); }
            if (d < best && !this.isSolid(c, r + 1)) { best = d; dx = 0; dy = d + radius; }
          }
          x += dx;
          y += dy;
          out.nx += dx;
          out.ny += dy;
        }
      }
    }
    out.x = x;
    out.y = y;
  }

  /** True when no solid tile lies on the segment. */
  lineClear(x0: number, y0: number, x1: number, y1: number): boolean {
    const t = this.tile;
    let c = Math.floor(x0 / t);
    let r = Math.floor(y0 / t);
    const c1 = Math.floor(x1 / t);
    const r1 = Math.floor(y1 / t);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const sc = dx > 0 ? 1 : -1;
    const sr = dy > 0 ? 1 : -1;
    const stepX = dx === 0 ? Infinity : t / Math.abs(dx);
    const stepY = dy === 0 ? Infinity : t / Math.abs(dy);
    let tx = dx === 0 ? Infinity : ((dx > 0 ? (c + 1) * t - x0 : x0 - c * t) / Math.abs(dx));
    let ty = dy === 0 ? Infinity : ((dy > 0 ? (r + 1) * t - y0 : y0 - r * t) / Math.abs(dy));
    let left = Math.abs(c1 - c) + Math.abs(r1 - r);
    if (this.isSolid(c, r)) return false;
    while (left-- > 0) {
      if (tx < ty) { tx += stepX; c += sc; } else { ty += stepY; r += sr; }
      if (this.isSolid(c, r)) return false;
    }
    return true;
  }
}

/** Phase 1 room: outer wall plus a few pillars, with the centre kept open. */
export function makeTestRoom(cols: number, rows: number, tile: number, rng: Rng): TileMap {
  const map = new TileMap(cols, rows, tile);
  for (let c = 0; c < cols; c++) map.solid[c] = map.solid[(rows - 1) * cols + c] = 1;
  for (let r = 0; r < rows; r++) map.solid[r * cols] = map.solid[r * cols + cols - 1] = 1;
  const cx = cols / 2;
  const cy = rows / 2;
  for (let n = 0; n < 9; n++) {
    const w = 1 + rng.int(2);
    const h = 1 + rng.int(2);
    const c0 = 5 + rng.int(cols - 11);
    const r0 = 5 + rng.int(rows - 11);
    if (Math.abs(c0 - cx) < 7 && Math.abs(r0 - cy) < 6) continue;
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) map.solid[r * cols + c] = 1;
  }
  return map.finalize();
}
