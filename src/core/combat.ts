import { ALLY, DT, ENEMY, Ev, MAX_ACTIONS, PART_SLOTS, TOP_TIER } from './constants';
import { Act, type Action } from './content';
import type { Mods } from './loot';
import { KNOCK_DECAY } from './movement';
import { found, neighbours } from './nearby';
import type { World } from './world';

/** Ticks to wait before re-checking an ability that found nothing to do. */
const RETRY = 6;
const HEAL_BELOW = 0.95;
/** Lightning jumps this far from one victim to the next. */
const JUMP = 95;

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
    p *= mods.of[w.def[e]!]!.power;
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
  const bonus = mods ? mods.of[w.def[e]!]! : null;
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
        w.afflict(t, bonus ? power * bonus.burn : 0, a.slow, a.stun);
        if (bonus) drain(w, e, power, bonus.lifesteal);
        if (mine === ENEMY && w.alive[e]) {
          const thorns = w.mods.of[w.def[t]!]!.thorns;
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
        const extra = bonus ? bonus.extraShots : 0;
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
          w.shotPierce[s] = a.pierce + (bonus ? bonus.pierce : 0);
          w.shotBurn[s] = bonus ? power * bonus.burn : 0;
          w.shotSlow[s] = a.slow;
          w.shotStun[s] = a.stun;
          w.shotGround[s] = a.ground;
          w.shotFromHero[s] = e === w.hero ? 1 : 0;
        }
      }
      w.aimX[e] = dx / d;
      w.aimY[e] = dy / d;
      return true;
    }
    case Act.Nova: {
      if (t < 0) return false;
      const n = neighbours(w, theirs, x, y, a.radius);
      if (n < a.minTargets) return false;
      const hit = found.slice(0, n); // deaths may reuse the scratch list
      for (const o of hit) {
        w.damage(o, power, x, y, a.knockback);
        w.afflict(o, bonus ? power * bonus.burn : 0, a.slow, a.stun);
      }
      if (bonus) drain(w, e, power * Math.min(3, n), bonus.lifesteal);
      if (a.ground > 0) w.addZone(x, y, a.radius, power, theirs, a.ground);
      w.emit(Ev.Nova, x, y, a.radius, w.def[e]!, mine);
      return true;
    }
    case Act.Heal: {
      const n = neighbours(w, mine, x, y, a.range);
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
      const n = neighbours(w, theirs, x, y, a.radius);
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
    case Act.Shield: {
      if (t < 0) return false;
      const n = neighbours(w, mine, x, y, a.radius);
      for (let i = 0; i < n; i++) w.giveShield(found[i]!, power, a.duration);
      w.emit(Ev.Shield, x, y, a.radius, w.def[e]!, mine);
      return true;
    }
    case Act.Revive: {
      if (w.fallen <= w.reviveRequests) return false;
      w.reviveRequests++;
      return true;
    }
    case Act.Leap: {
      if (t < 0) return false;
      const n = neighbours(w, theirs, x, y, a.range);
      let far = -1;
      let best = 70 * 70; // not worth a jump any closer than this
      for (let i = 0; i < n; i++) {
        const o = found[i]!;
        const d = (w.x[o]! - x) ** 2 + (w.y[o]! - y) ** 2;
        const home = (w.x[o]! - w.heroX) ** 2 + (w.y[o]! - w.heroY) ** 2;
        if (d <= best || !w.awake[o] || (mine === ALLY && home > w.leash * w.leash) || !w.map.lineClear(x, y, w.x[o]!, w.y[o]!)) continue;
        best = d;
        far = o;
      }
      if (far < 0) return false;
      const d = Math.sqrt(best);
      const gap = (d - w.radius[e]! - w.radius[far]!) / d;
      w.emit(Ev.Leap, x, y, w.radius[e]!, w.def[e]!, mine);
      w.x[e] = x + (w.x[far]! - x) * gap;
      w.y[e] = y + (w.y[far]! - y) * gap;
      w.setTarget(e, far);
      const m = neighbours(w, theirs, w.x[e]!, w.y[e]!, a.radius);
      const hit = found.slice(0, m);
      for (const o of hit) {
        w.damage(o, power, x, y, a.knockback);
        w.afflict(o, bonus ? power * bonus.burn : 0, a.slow, a.stun);
      }
      if (bonus) drain(w, e, power * Math.min(3, m), bonus.lifesteal);
      w.emit(Ev.Nova, w.x[e]!, w.y[e]!, a.radius, w.def[e]!, mine);
      return true;
    }
    case Act.Grab: {
      if (t < 0) return false;
      const n = neighbours(w, theirs, x, y, a.range);
      let far = -1;
      let best = 80 * 80; // anything closer is already here
      for (let i = 0; i < n; i++) {
        const o = found[i]!;
        const d = (w.x[o]! - x) ** 2 + (w.y[o]! - y) ** 2;
        if (d <= best || o === w.hero || !w.awake[o] || w.content.defs[w.def[o]!]!.boss || !w.map.lineClear(x, y, w.x[o]!, w.y[o]!)) continue;
        best = d;
        far = o;
      }
      if (far < 0) return false;
      const d = Math.sqrt(best);
      const pull = ((d - w.radius[e]! - w.radius[far]!) * (1 - KNOCK_DECAY)) / DT / d;
      w.emitLine(Ev.Grab, x, y, w.x[far]!, w.y[far]!, mine);
      w.knockX[far] = (x - w.x[far]!) * pull;
      w.knockY[far] = (y - w.y[far]!) * pull;
      w.damage(far, power, x, y, 0);
      w.afflict(far, bonus ? power * bonus.burn : 0, a.slow, a.stun);
      return true;
    }
    case Act.Arc: {
      if (t < 0 || (w.x[t]! - x) ** 2 + (w.y[t]! - y) ** 2 > a.range * a.range || !w.map.lineClear(x, y, w.x[t]!, w.y[t]!)) return false;
      const hit = [t];
      while (hit.length < a.count) {
        const last = hit[hit.length - 1]!;
        const n = neighbours(w, theirs, w.x[last]!, w.y[last]!, JUMP);
        let next = -1;
        let best = Infinity;
        for (let i = 0; i < n; i++) {
          const o = found[i]!;
          const d = (w.x[o]! - w.x[last]!) ** 2 + (w.y[o]! - w.y[last]!) ** 2;
          if (d >= best || !w.awake[o] || hit.includes(o)) continue;
          best = d;
          next = o;
        }
        if (next < 0) break;
        hit.push(next);
      }
      let fx = x, fy = y;
      for (const o of hit) {
        const ox = w.x[o]!, oy = w.y[o]!;
        w.emitLine(Ev.Arc, fx, fy, ox, oy, mine);
        w.damage(o, power, fx, fy, 0);
        w.afflict(o, bonus ? power * bonus.burn : 0, a.slow, a.stun);
        [fx, fy] = [ox, oy];
      }
      if (bonus) drain(w, e, power * Math.min(3, hit.length), bonus.lifesteal);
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

function drain(w: World, e: number, damage: number, share: number): void {
  if (share > 0) w.hp[e] = Math.min(w.maxHp[e]!, w.hp[e]! + damage * share);
}

function nearest(w: World, faction: number, x: number, y: number, radius: number): number {
  const n = neighbours(w, faction, x, y, radius);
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
function blast(w: World, faction: number, x: number, y: number, radius: number, damage: number, knockback: number, status?: { burn: number; slow: number; stun: number }): void {
  const hit = found.slice(0, neighbours(w, faction, x, y, radius));
  for (const o of hit) {
    w.damage(o, damage, x, y, knockback);
    if (status) w.afflict(o, status.burn, status.slow, status.stun);
  }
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
    if (!w.alive[e] || !w.awake[e] || w.tick < w.stunUntil[e]!) continue;
    const def = w.content.defs[w.def[e]!]!;
    const actions = w.tier[e]! >= TOP_TIER ? def.topActions : def.actions;
    let haste = w.faction[e] === ALLY ? w.mods.of[def.index]!.haste : 1;
    haste *= w.partHaste[e]!;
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
    for (let i = e * PART_SLOTS; i < (e + 1) * PART_SLOTS && w.parts[i]; i++) {
      const a = w.content.parts[w.parts[i]! - 1]!.actions[0];
      if (a && w.tick >= w.partReadyAt[i]!) w.partReadyAt[i] = w.tick + (act(w, e, a) ? Math.max(1, Math.round(a.cooldown / haste)) : RETRY);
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
      blast(w, foes, x, y, w.shotSplash[s]!, w.shotDamage[s]!, w.shotKnock[s]!, { burn: w.shotBurn[s]!, slow: w.shotSlow[s]!, stun: w.shotStun[s]! });
      if (w.shotGround[s]! > 0) w.addZone(x, y, w.shotSplash[s]! * 0.8, w.shotDamage[s]! * 0.5, foes, w.shotGround[s]!);
    } else {
      w.damage(hit, w.shotDamage[s]!, w.shotPx[s]!, w.shotPy[s]!, w.shotKnock[s]!);
      w.afflict(hit, w.shotBurn[s]!, w.shotSlow[s]!, w.shotStun[s]!);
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
