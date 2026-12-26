import { ALLY, DT, ENEMY, Ev, MAX_ACTIONS, MAX_RADIUS } from './constants';
import { Act, type Action } from './content';
import type { Mods } from './loot';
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

/** Unit direction vectors for volleys, built without trigonometry (see DECISIONS). */
const SPIN_COS = 0.9921147013144779; // 7.2 degrees: 50 steps to a circle
const SPIN_SIN = 0.12533323356430426;
const spinX = new Float64Array(50);
const spinY = new Float64Array(50);
for (let i = 0, x = 1, y = 0; i < 50; i++) {
  spinX[i] = x;
  spinY[i] = y;
  [x, y] = [x * SPIN_COS - y * SPIN_SIN, x * SPIN_SIN + y * SPIN_COS];
}
/** Extra shots fan out by this much: 1st left, 2nd right, and so on. */
const FAN = 0.16;

/** Damage multiplier of a unit right now. */
function strength(w: World, e: number, mods: Mods | null): number {
  let p = w.power[e]!;
  if (mods) {
    p *= mods.power[w.content.defs[w.def[e]!]!.role];
    if (mods.smallSquad > 0 && w.minions <= mods.smallSquadMax) p *= 1 + mods.smallSquad;
  }
  return p;
}

/** Try one action. Returns true when it was used. */
function act(w: World, e: number, a: Action): boolean {
  const x = w.x[e]!;
  const y = w.y[e]!;
  const mine = w.faction[e]!;
  const theirs = mine === ALLY ? ENEMY : ALLY;
  const t = w.liveTarget(e);
  const mods = mine === ALLY ? w.mods : null;
  const role = w.content.defs[w.def[e]!]!.role;
  const power = a.power * strength(w, e, mods);

  switch (a.kind) {
    case Act.Melee:
    case Act.Projectile: {
      if (t < 0) return false;
      let dx = w.x[t]! - x;
      let dy = w.y[t]! - y;
      let d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d - w.radius[e]! - w.radius[t]! > a.range) return false;
      if (a.kind === Act.Melee) {
        w.damage(t, power, x, y, a.knockback);
        if (mods && mods.lifesteal[role] > 0) w.hp[e] = Math.min(w.maxHp[e]!, w.hp[e]! + power * mods.lifesteal[role]);
        if (mine === ENEMY && w.alive[e]) {
          const thorns = w.mods.thorns[w.content.defs[w.def[t]!]!.role];
          if (thorns > 0) w.damage(e, power * thorns * w.power[t]!, w.x[t]!, w.y[t]!, 0);
        }
      } else {
        if (!w.map.lineClear(x, y, w.x[t]!, w.y[t]!)) {
          w.noShotUntil[e] = w.tick + RETRY * 2;
          return false;
        }
        const lead = (d / a.speed) * 0.8;
        dx += w.vx[t]! * lead;
        dy += w.vy[t]! * lead;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        const extra = mods ? mods.extraShots[role] : 0;
        for (let i = 0; i <= extra; i++) {
          const side = Math.ceil(i / 2) * (i & 1 ? 1 : -1) * FAN;
          let ax = dx / d - (dy / d) * side;
          let ay = dy / d + (dx / d) * side;
          const len = Math.sqrt(ax * ax + ay * ay);
          ax /= len;
          ay /= len;
          const s = w.shoot(mine, x, y, ax, ay, a.speed, a.radius, power, a.knockback, a.range * 1.3 + 40);
          if (s < 0) break;
          w.shotSplash[s] = a.splash;
          w.shotPierce[s] = mods ? mods.pierce[role] : 0;
          w.shotFromHero[s] = e === w.hero ? 1 : 0;
        }
      }
      w.aimX[e] = dx / d;
      w.aimY[e] = dy / d;
      return true;
    }
    case Act.Nova: {
      if (t < 0) return false;
      const n = gather(w, theirs, x, y, a.radius);
      if (n < a.minTargets) return false;
      for (let i = 0; i < n; i++) w.damage(found[i]!, power, x, y, a.knockback);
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
      w.hp[best] = Math.min(w.maxHp[best]!, w.hp[best]! + power);
      if (mods && mods.healStrike > 0) {
        const foe = nearest(w, theirs, w.x[best]!, w.y[best]!, 130);
        if (foe >= 0) {
          w.damage(foe, power * mods.healStrike, w.x[best]!, w.y[best]!, 0);
          w.emit(Ev.ShotHit, w.x[foe]!, w.y[foe]!, 9, 0, mine);
        }
      }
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
      const max = a.max + (mods ? mods.extraSummons : 0);
      if (t < 0 || w.summons[e]! >= max) return false;
      const def = w.content.defs[a.summon]!;
      for (let i = 0; i < a.count && w.summons[e]! < max; i++) {
        const s = w.spawn(def, mine, x + w.rng.range(-14, 14), y + w.rng.range(-14, 14), e);
        if (s < 0) break;
        w.summons[e]!++;
        w.scale(s, w.tier[e]!, w.power[e]!, w.power[e]!, 1 + (w.tier[e]! - 1) * 0.2);
        w.gold[s] = 0; // no farming a boss's helpers
        w.emit(Ev.Summon, w.x[s]!, w.y[s]!, def.radius, def.index, mine);
      }
      return true;
    }
    case Act.Slam: {
      if (t < 0) return false;
      // half the time it goes for the hero, so standing still is never entirely safe
      const h = w.hero;
      const reach2 = a.range * a.range;
      const heroNear = h >= 0 && mine === ENEMY && (w.x[h]! - x) ** 2 + (w.y[h]! - y) ** 2 < reach2;
      const v = heroNear && w.rng.next() < 0.5 ? h : t;
      if ((w.x[v]! - x) ** 2 + (w.y[v]! - y) ** 2 > reach2) return false;
      w.hazards.push({
        x: w.x[v]!, y: w.y[v]!, radius: a.radius, damage: power, knockback: a.knockback,
        hits: theirs, from: w.tick, at: w.tick + a.duration, warn: true,
      });
      return true;
    }
    case Act.Volley: {
      if (t < 0) return false;
      const n = Math.min(50, a.count);
      const turn = w.rng.int(50);
      for (let i = 0; i < n; i++) {
        const k = (turn + Math.floor((i * 50) / n)) % 50;
        w.shoot(mine, x, y, spinX[k]!, spinY[k]!, a.speed, a.radius, power, 0, a.range);
      }
      return true;
    }
  }
}

function nearest(w: World, faction: number, x: number, y: number, radius: number): number {
  const n = gather(w, faction, x, y, radius);
  let hit = -1;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const o = found[i]!;
    const d = (w.x[o]! - x) ** 2 + (w.y[o]! - y) ** 2;
    if (d < best) {
      best = d;
      hit = o;
    }
  }
  return hit;
}

/** Hurt everyone of `faction` inside a circle. */
function blast(w: World, faction: number, x: number, y: number, radius: number, damage: number, knockback: number): void {
  const n = gather(w, faction, x, y, radius);
  for (let i = 0; i < n; i++) w.damage(found[i]!, damage, x, y, knockback);
  w.emit(Ev.Blast, x, y, radius, 0, faction);
}

export function stepHazards(w: World): void {
  if (!w.hazards.length) return;
  const due = w.hazards.filter((h) => w.tick >= h.at);
  if (!due.length) return;
  w.hazards = w.hazards.filter((h) => w.tick < h.at);
  // deaths in here may queue new hazards; those land on a later tick
  for (const h of due) blast(w, h.hits, h.x, h.y, h.radius, h.damage, h.knockback);
}

export function stepCombat(w: World): void {
  const high = w.high; // units summoned this tick act next tick
  for (let e = 0; e < high; e++) {
    if (!w.alive[e] || !w.awake[e]) continue;
    const def = w.content.defs[w.def[e]!]!;
    const actions = def.actions;
    let haste = w.faction[e] === ALLY ? w.mods.haste[def.role] : 1;
    if (def.enrageBelow > 0 && w.hp[e]! < w.maxHp[e]! * def.enrageBelow) haste *= def.enrageHaste;
    for (let i = 0; i < actions.length; i++) {
      const slot = e * MAX_ACTIONS + i;
      if (w.tick < w.readyAt[slot]!) continue;
      const a = actions[i]!;
      if (act(w, e, a)) {
        w.readyAt[slot] = w.tick + Math.max(1, Math.round(a.cooldown / haste));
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
    const foes = w.shotFaction[s] === ALLY ? ENEMY : ALLY;
    const hit = nearest(w, foes, x, y, w.shotRadius[s]!);
    if (hit < 0 || hit === w.shotLastHit[s]) continue;
    if (w.shotFromHero[s] && w.mods.heroMark > 0) w.markedUntil[hit] = w.tick + Math.round(w.mods.heroMarkSeconds / DT);
    if (w.shotSplash[s]! > 0) {
      blast(w, foes, x, y, w.shotSplash[s]!, w.shotDamage[s]!, w.shotKnock[s]!);
    } else {
      w.damage(hit, w.shotDamage[s]!, w.shotPx[s]!, w.shotPy[s]!, w.shotKnock[s]!);
      w.emit(Ev.ShotHit, x, y, w.shotRadius[s]!, 0, w.shotFaction[s]!);
    }
    if (w.shotPierce[s]! > 0) {
      w.shotPierce[s]!--;
      w.shotLastHit[s] = hit;
    } else {
      w.removeShot(s);
    }
  }
}
