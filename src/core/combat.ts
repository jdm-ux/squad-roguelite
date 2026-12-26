import { ALLY, DT, ENEMY, Ev, MAX_ACTIONS, MAX_RADIUS } from './constants';
import { Act, type Action } from './content';
import type { World } from './world';

/** Ticks to wait before re-checking an ability that found nothing to do. */
const RETRY = 6;
const HEAL_BELOW = 0.95;

/** Shared scratch list filled by gather(). */
const found = new Int32Array(1024);

/** Living members of `faction` whose edge lies within `radius` of (x, y). */
function gather(w: World, faction: number, x: number, y: number, radius: number): number {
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

/** Try one action. Returns true when it was used. */
function act(w: World, e: number, a: Action): boolean {
  const x = w.x[e]!;
  const y = w.y[e]!;
  const mine = w.faction[e]!;
  const theirs = mine === ALLY ? ENEMY : ALLY;
  const t = w.liveTarget(e);

  switch (a.kind) {
    case Act.Melee:
    case Act.Projectile: {
      if (t < 0) return false;
      let dx = w.x[t]! - x;
      let dy = w.y[t]! - y;
      let d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d - w.radius[e]! - w.radius[t]! > a.range) return false;
      if (a.kind === Act.Melee) {
        w.damage(t, a.power, x, y, a.knockback);
      } else {
        if (!w.map.lineClear(x, y, w.x[t]!, w.y[t]!)) {
          w.noShotUntil[e] = w.tick + RETRY * 2;
          return false;
        }
        const lead = (d / a.speed) * 0.8;
        dx += w.vx[t]! * lead;
        dy += w.vy[t]! * lead;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        w.shoot(mine, x, y, dx / d, dy / d, a.speed, a.radius, a.power, a.knockback, a.range * 1.3 + 40);
      }
      w.aimX[e] = dx / d;
      w.aimY[e] = dy / d;
      return true;
    }
    case Act.Nova: {
      if (t < 0) return false;
      const n = gather(w, theirs, x, y, a.radius);
      if (n < a.minTargets) return false;
      for (let i = 0; i < n; i++) w.damage(found[i]!, a.power, x, y, a.knockback);
      w.emit(Ev.Nova, x, y, a.radius, w.def[e]!, mine);
      return true;
    }
    case Act.Heal: {
      const n = gather(w, mine, x, y, a.range);
      let best = -1;
      let worst = HEAL_BELOW;
      for (let i = 0; i < n; i++) {
        const o = found[i]!;
        if (w.expiresAt[o]) continue; // temporary summons are not worth a heal
        const f = w.hp[o]! / w.maxHp[o]!;
        if (f < worst) {
          worst = f;
          best = o;
        }
      }
      if (best < 0) return false;
      w.hp[best] = Math.min(w.maxHp[best]!, w.hp[best]! + a.power);
      w.emit(Ev.Heal, w.x[best]!, w.y[best]!, w.radius[best]!, w.def[best]!, mine);
      return true;
    }
    case Act.Taunt: {
      if (t < 0) return false;
      const n = gather(w, theirs, x, y, a.radius);
      if (n < 2) return false;
      for (let i = 0; i < n; i++) {
        const o = found[i]!;
        w.setTarget(o, e);
        w.tauntUntil[o] = w.tick + a.duration;
      }
      w.emit(Ev.Taunt, x, y, a.radius, w.def[e]!, mine);
      return true;
    }
    case Act.Summon: {
      if (t < 0 || w.summons[e]! >= a.max) return false;
      const def = w.content.defs[a.summon]!;
      for (let i = 0; i < a.count && w.summons[e]! < a.max; i++) {
        const s = w.spawn(def, mine, x + w.rng.range(-14, 14), y + w.rng.range(-14, 14), e);
        if (s < 0) break;
        w.summons[e]!++;
        w.emit(Ev.Summon, w.x[s]!, w.y[s]!, def.radius, def.index, mine);
      }
      return true;
    }
  }
}

export function stepCombat(w: World): void {
  const high = w.high; // units summoned this tick act next tick
  for (let e = 0; e < high; e++) {
    if (!w.alive[e]) continue;
    const actions = w.content.defs[w.def[e]!]!.actions;
    for (let i = 0; i < actions.length; i++) {
      const slot = e * MAX_ACTIONS + i;
      if (w.tick < w.readyAt[slot]!) continue;
      const a = actions[i]!;
      if (act(w, e, a)) {
        w.readyAt[slot] = w.tick + a.cooldown;
        w.lastActTick[e] = w.tick;
      } else if (a.kind !== Act.Melee && a.kind !== Act.Projectile) {
        w.readyAt[slot] = w.tick + RETRY;
      } else if (w.tick < w.noShotUntil[e]!) {
        w.readyAt[slot] = w.tick + RETRY;
      }
    }
  }
}

export function stepProjectiles(w: World): void {
  for (let s = 0; s < w.shotHigh; s++) {
    if (!w.shotAlive[s]) continue;
    w.shotPx[s] = w.shotX[s]!;
    w.shotPy[s] = w.shotY[s]!;
    const x = (w.shotX[s]! += w.shotVx[s]! * DT);
    const y = (w.shotY[s]! += w.shotVy[s]! * DT);
    if (w.tick >= w.shotDiesAt[s]! || w.map.solidAt(x, y)) {
      w.removeShot(s);
      continue;
    }
    const n = gather(w, w.shotFaction[s] === ALLY ? ENEMY : ALLY, x, y, w.shotRadius[s]!);
    if (n === 0) continue;
    let hit = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const o = found[i]!;
      const dx = w.x[o]! - x;
      const dy = w.y[o]! - y;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        hit = o;
      }
    }
    w.damage(hit, w.shotDamage[s]!, w.shotPx[s]!, w.shotPy[s]!, w.shotKnock[s]!);
    w.emit(Ev.ShotHit, x, y, w.shotRadius[s]!, 0, w.shotFaction[s]!);
    w.removeShot(s);
  }
}
