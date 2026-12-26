import { ALLY, ENEMY } from './constants';
import type { World } from './world';

/** Each unit rethinks once per this many ticks, spread evenly by slot. */
const RETHINK = 10;
/** Units whose target just died may rethink early, up to this many per tick. */
const EARLY_BUDGET = 40;
const ALLY_SIGHT = 320;
const ENEMY_SIGHT = 280;
/** Each opponent already on a target makes it look this much farther away to melee units. */
const CROWD_COST = 9;
const KEEP_CURRENT = 0.75;

/**
 * Pick the best opponent for e by walking grid rings outward. "Best" is distance,
 * shortened by threat and stretched by crowding. Stops one ring after the first find.
 */
function search(w: World, e: number, sight: number, current: number): number {
  const isAlly = w.faction[e] === ALLY;
  const g = w.grids[isAlly ? ENEMY : ALLY];
  const ex = w.x[e]!;
  const ey = w.y[e]!;
  const cx = g.col(ex);
  const cy = g.row(ey);
  const def = w.content.defs[w.def[e]!]!;
  const crowd = def.role === 'melee' || def.role === 'tank' ? CROWD_COST : 0;
  const leash2 = isAlly && e !== w.hero ? w.leash * w.leash : Infinity;
  const maxRing = Math.ceil(sight / g.cell);
  let lastRing = maxRing;
  let best = -1;
  let bestScore = Infinity;
  for (let ring = 0; ring <= lastRing; ring++) {
    for (let r = cy - ring; r <= cy + ring; r++) {
      if (r < 0 || r >= g.rows) continue;
      const edgeRow = r === cy - ring || r === cy + ring;
      const step = edgeRow || ring === 0 ? 1 : ring * 2;
      for (let c = cx - ring; c <= cx + ring; c += step) {
        if (c < 0 || c >= g.cols) continue;
        const cell = r * g.cols + c;
        const end = g.cellStart[cell + 1]!;
        for (let i = g.cellStart[cell]!; i < end; i++) {
          const o = g.items[i]!;
          if (!w.alive[o] || !w.awake[o]) continue;
          const dx = w.x[o]! - ex;
          const dy = w.y[o]! - ey;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > sight) continue;
          if (leash2 !== Infinity) {
            const hx = w.x[o]! - w.heroX;
            const hy = w.y[o]! - w.heroY;
            if (hx * hx + hy * hy > leash2) continue;
          }
          let score = (d + crowd * w.attackers[o]!) / w.content.defs[w.def[o]!]!.threat;
          if (o === current) score *= KEEP_CURRENT;
          // the wall check is the costly part, so only would-be winners get it
          if (score < bestScore && w.map.lineClear(ex, ey, w.x[o]!, w.y[o]!)) {
            bestScore = score;
            best = o;
          }
        }
      }
    }
    if (best >= 0 && lastRing === maxRing) lastRing = Math.min(maxRing, ring + 1);
  }
  return best;
}

export function stepTargeting(w: World): void {
  w.attackers.fill(0, 0, w.high);
  for (let e = 0; e < w.high; e++) {
    if (!w.alive[e]) continue;
    const t = w.liveTarget(e);
    if (t >= 0) w.attackers[t]!++;
    else w.target[e] = -1;
  }
  let early = EARLY_BUDGET;
  // Rotating start, so low slots do not always win the early budget.
  const start = w.high ? (w.tick * 61) % w.high : 0;
  for (let n = 0; n < w.high; n++) {
    const e = (start + n) % w.high;
    if (!w.alive[e] || !w.awake[e] || w.tick < w.tauntUntil[e]!) continue;
    const current = w.target[e]!;
    if ((w.tick + e) % RETHINK !== 0) {
      // targetGen is non-zero only when a target was just lost
      if (current >= 0 || w.targetGen[e] === 0 || early <= 0) continue;
      early--;
    }
    const next = w.recalled[e] ? -1 : search(w, e, w.faction[e] === ALLY ? ALLY_SIGHT : ENEMY_SIGHT, current);
    if (next !== current) {
      if (current >= 0) w.attackers[current]!--;
      if (next >= 0) w.attackers[next]!++;
    }
    w.setTarget(e, next);
  }
}
