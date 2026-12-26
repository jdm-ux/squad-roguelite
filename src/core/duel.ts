import { ALLY, ENEMY, TICK_RATE } from './constants';
import type { Content } from './content';
import { Rng } from './rng';
import { makeTestRoom } from './tilemap';
import { World } from './world';

export interface DuelResult { win: boolean; seconds: number; hpLeft: number }

/** One headless battle: a squad around a safe, idle hero against enemies closing in from one side. */
export function duel(content: Content, squad: Record<string, number>, foes: Record<string, number>, seed: string, maxSeconds = 90): DuelResult {
  const root = new Rng(seed);
  const place = root.fork('place');
  const w = new World(content, makeTestRoom(60, 36, 32, root.fork('map')), root.fork('combat'));
  w.heroSafe = true;
  let total = 0;
  for (const [id, n] of Object.entries(squad)) {
    const def = w.requireDef(id);
    total += def.hp * n;
    for (let i = 0; i < n; i++) w.spawn(def, ALLY, w.heroX + place.range(-60, 60), w.heroY + place.range(-60, 60));
  }
  for (const [id, n] of Object.entries(foes)) {
    for (let i = 0; i < n; i++) w.spawn(w.requireDef(id), ENEMY, w.heroX + 380 + place.range(-50, 50), w.heroY + place.range(-160, 160));
  }
  while (w.tick < maxSeconds * TICK_RATE && w.enemyCount > 0 && w.allyCount > 1) w.step();
  let hp = 0;
  for (let e = 0; e < w.high; e++) if (w.alive[e] && w.faction[e] === ALLY && e !== w.hero && !w.expiresAt[e]) hp += w.hp[e]!;
  return { win: w.enemyCount === 0, seconds: w.tick / TICK_RATE, hpLeft: hp / total };
}
