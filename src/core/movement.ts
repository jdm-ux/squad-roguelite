import { ALLY, DT, MAX_ENTITIES, MAX_RADIUS, TOP_TIER } from './constants';
import type { CollisionHit } from './tilemap';
import type { World } from './world';

const SLOT_SPACING = 17;
const LEASH_BASE = 230;
/** Followers may exceed their own speed to stay with the hero. */
const CATCH_UP = 1.2;
const ACCEL = 0.3;
export const KNOCK_DECAY = 0.78;
const SEPARATION = 0.35;
const MAX_PUSH = 5;
const CROWD_YIELD = 1.1;
const DETOUR_TICKS = 14;

/** Sunflower spiral directions, built with only + and * so every engine agrees. */
const spiralX = new Float64Array(MAX_ENTITIES);
const spiralY = new Float64Array(MAX_ENTITIES);
{
  const cos = -0.7373688780783197; // golden angle, 137.5 degrees
  const sin = 0.6754902942615238;
  let x = 1;
  let y = 0;
  for (let i = 0; i < MAX_ENTITIES; i++) {
    spiralX[i] = x;
    spiralY[i] = y;
    [x, y] = [x * cos - y * sin, x * sin + y * cos];
  }
}

const rankCount = new Int32Array(8);

/** Hand every minion a spot around the hero: support inside, tanks outside. */
export function stepFormation(w: World, allies: number): void {
  const ids = w.ids[ALLY];
  const spacing = SLOT_SPACING * w.spacingScale;
  w.formationRadius = spacing * Math.sqrt(allies + 1);
  w.leash = LEASH_BASE * w.leashScale + w.formationRadius;
  if (w.tick % 5 !== 1) return;
  rankCount.fill(0);
  for (let i = 0; i < allies; i++) rankCount[w.content.defs[w.def[ids[i]!]!]!.rank + 1]!++;
  for (let r = 1; r < rankCount.length; r++) rankCount[r]! += rankCount[r - 1]!;
  for (let i = 0; i < allies; i++) {
    const e = ids[i]!;
    if (e === w.hero) continue;
    const slot = rankCount[w.content.defs[w.def[e]!]!.rank]!++;
    const dist = spacing * Math.sqrt(slot + 2.5);
    let sx = spiralX[slot]! * dist;
    let sy = spiralY[slot]! * dist;
    // near walls, pull the spot in until the hero could walk straight to it
    for (let n = 0; n < 3 && !w.map.lineClear(w.heroX, w.heroY, w.heroX + sx, w.heroY + sy); n++) {
      sx *= n < 2 ? 0.55 : 0;
      sy *= n < 2 ? 0.55 : 0;
    }
    w.slotX[e] = sx;
    w.slotY[e] = sy;
  }
}

const pushX = new Float32Array(MAX_ENTITIES);
const pushY = new Float32Array(MAX_ENTITIES);
const hit: CollisionHit = { x: 0, y: 0, nx: 0, ny: 0 };

/** Neighbour push using grid cells only. The hero shoves but is never shoved. */
function separate(w: World): void {
  const g = w.gridAll;
  for (let e = 0; e < w.high; e++) {
    pushX[e] = pushY[e] = 0;
    if (!w.alive[e] || e === w.hero) continue;
    const x = w.x[e]!;
    const y = w.y[e]!;
    const rad = w.radius[e]!;
    const m = w.mass[e]!;
    const reach = rad + MAX_RADIUS;
    const c0 = g.col(x - reach), c1 = g.col(x + reach);
    const r0 = g.row(y - reach), r1 = g.row(y + reach);
    let sx = 0;
    let sy = 0;
    for (let r = r0; r <= r1; r++) {
      const end = g.cellStart[r * g.cols + c1 + 1]!;
      for (let i = g.cellStart[r * g.cols + c0]!; i < end; i++) {
        const o = g.items[i]!;
        if (o === e || !w.alive[o]) continue;
        let dx = x - w.x[o]!;
        let dy = y - w.y[o]!;
        const min = rad + w.radius[o]! + 1;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 0.01) {
          // same spot: split along a per-slot direction
          dx = spiralX[e]!;
          dy = spiralY[e]!;
          d = 1;
        }
        const k = ((min - Math.min(d, min)) / d) * (w.mass[o]! / (m + w.mass[o]!)) * 2 * SEPARATION;
        sx += dx * k;
        sy += dy * k;
      }
    }
    const len = Math.sqrt(sx * sx + sy * sy);
    const lim = len > MAX_PUSH ? MAX_PUSH / len : 1;
    pushX[e] = sx * lim;
    pushY[e] = sy * lim;
  }
}

export function stepMovement(w: World): void {
  separate(w);
  const heroSpeed = w.heroDef.speed;
  for (let e = 0; e < w.high; e++) {
    if (!w.alive[e]) continue;
    const def = w.content.defs[w.def[e]!]!;
    const x = w.x[e]!;
    const y = w.y[e]!;
    let wx = 0; // wanted velocity
    let wy = 0;

    if (e === w.hero) {
      const len = Math.sqrt(w.moveX * w.moveX + w.moveY * w.moveY);
      const s = def.speed / Math.max(1, len);
      wx = w.moveX * s;
      wy = w.moveY * s;
    } else if (w.awake[e]) {
      let gx = 0; // goal offset
      let gy = 0;
      let speed = def.speed;
      let moving = false;
      let follow = false; // heading for the hero, so walls can be walked around
      const t = w.liveTarget(e);
      const isAlly = w.faction[e] === ALLY;

      if (isAlly) {
        speed *= w.paceScale;
        const hx = w.heroX - x;
        const hy = w.heroY - y;
        const far = Math.sqrt(hx * hx + hy * hy);
        if (far > w.leash) {
          w.recalled[e] = 1;
          w.setTarget(e, -1);
        } else if (far < w.formationRadius + 60) w.recalled[e] = 0;
      }

      const target = w.recalled[e] ? -1 : t;
      if (target >= 0 && def.chases) {
        gx = w.x[target]! - x;
        gy = w.y[target]! - y;
        const gap = Math.sqrt(gx * gx + gy * gy) - w.radius[e]! - w.radius[target]!;
        moving = gap > (w.tier[e]! >= TOP_TIER ? def.topEngageRange : def.engageRange) * 0.85 || w.tick < w.noShotUntil[e]!;
        w.settled[e] = 0;
      } else if (isAlly) {
        gx = w.heroX + w.slotX[e]! - x;
        gy = w.heroY + w.slotY[e]! - y;
        const d = Math.sqrt(gx * gx + gy * gy);
        // loose formation: settle near the slot and stay until it drifts well away
        if (w.settled[e]) w.settled[e] = d < 34 ? 1 : 0;
        else if (d < 9) w.settled[e] = 1;
        if (!w.settled[e]) {
          moving = true;
          follow = true;
          const boost = Math.min(1, d / 70);
          speed = Math.max(speed * Math.max(0.45, boost), heroSpeed * CATCH_UP * boost);
        }
      } else {
        gx = w.heroX - x;
        gy = w.heroY - y;
        moving = gx * gx + gy * gy > 900;
        follow = true;
      }

      if (moving) {
        const d = Math.sqrt(gx * gx + gy * gy) || 1;
        gx /= d;
        gy /= d;
        if (follow && !w.seesHero[e]) {
          w.flow.direction(x, y);
          if (w.flow.dx !== 0 || w.flow.dy !== 0) {
            gx = w.flow.dx;
            gy = w.flow.dy;
          }
        }
        if (w.tick < w.detourUntil[e]!) {
          gx = w.detourX[e]!;
          gy = w.detourY[e]!;
        }
        // Pushed back by the crowd ahead: ease off instead of burrowing into it.
        const against = -(pushX[e]! * gx + pushY[e]! * gy);
        if (against > 0) speed *= Math.max(0.1, 1 - against * CROWD_YIELD);
        wx = gx * speed;
        wy = gy * speed;
      }
    }

    if (e !== w.hero) {
      const pace = w.speedFactor(e);
      wx *= pace;
      wy *= pace;
    }

    const accel = e === w.hero ? 0.5 : ACCEL;
    const vx = (w.vx[e]! += (wx - w.vx[e]!) * accel);
    const vy = (w.vy[e]! += (wy - w.vy[e]!) * accel);
    w.map.collide(
      x + (vx + w.knockX[e]!) * DT + pushX[e]!,
      y + (vy + w.knockY[e]!) * DT + pushY[e]!,
      w.radius[e]!,
      hit,
    );
    w.x[e] = hit.x;
    w.y[e] = hit.y;
    w.knockX[e]! *= KNOCK_DECAY;
    w.knockY[e]! *= KNOCK_DECAY;

    // Walking straight into a wall: slide along it for a moment.
    if (e !== w.hero && (hit.nx !== 0 || hit.ny !== 0)) {
      const nl = Math.sqrt(hit.nx * hit.nx + hit.ny * hit.ny);
      const wl = Math.sqrt(wx * wx + wy * wy);
      const nx = hit.nx / nl;
      const ny = hit.ny / nl;
      if (wl > 1 && (wx * nx + wy * ny) / wl < -0.6) {
        const along = wx * -ny + wy * nx;
        const side = Math.abs(along) > wl * 0.15 ? Math.sign(along) : e & 1 ? 1 : -1;
        w.detourX[e] = -ny * side;
        w.detourY[e] = nx * side;
        w.detourUntil[e] = w.tick + DETOUR_TICKS;
      }
    }
  }
}

