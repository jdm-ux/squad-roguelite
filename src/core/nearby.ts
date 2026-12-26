import { MAX_RADIUS } from './constants';
import type { World } from './world';

/** Shared scratch list filled by neighbours(). */
export const found = new Int32Array(1024);

/** Living members of `faction` whose edge lies within `radius` of (x, y). */
export function neighbours(w: World, faction: number, x: number, y: number, radius: number): number {
  const g = w.grids[faction as 0 | 1];
  const reach = radius + MAX_RADIUS;
  const c0 = g.col(x - reach), c1 = g.col(x + reach);
  const r0 = g.row(y - reach), r1 = g.row(y + reach);
  let n = 0;
  for (let r = r0; r <= r1; r++) {
    // cells of one row are contiguous in items
    const end = g.cellStart[r * g.cols + c1 + 1]!;
    for (let i = g.cellStart[r * g.cols + c0]!; i < end; i++) {
      const o = g.items[i]!;
      if (!w.alive[o]) continue;
      const dx = w.x[o]! - x;
      const dy = w.y[o]! - y;
      const lim = radius + w.radius[o]!;
      if (dx * dx + dy * dy <= lim * lim) found[n++] = o;
    }
  }
  return n;
}
