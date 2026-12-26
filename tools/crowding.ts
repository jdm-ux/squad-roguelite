import type { World } from '../src/core/world';

/** How deeply units overlap their nearest neighbour, as a share of touching distance. Tools only: O(n^2). */
export function crowding(w: World): { mean: number; bad: number } {
  let sum = 0, bad = 0, n = 0;
  for (let a = 0; a < w.high; a++) {
    if (!w.alive[a]) continue;
    let worst = 0;
    for (let b = 0; b < w.high; b++) {
      if (a === b || !w.alive[b]) continue;
      const d = Math.hypot(w.x[a]! - w.x[b]!, w.y[a]! - w.y[b]!);
      worst = Math.max(worst, 1 - d / (w.radius[a]! + w.radius[b]!));
    }
    sum += worst;
    if (worst > 0.4) bad++;
    n++;
  }
  return { mean: sum / n, bad: bad / n };
}
