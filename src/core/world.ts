import { ALLY, ENEMY, Ev, GRID_CELL, MAX_ACTIONS, MAX_ENTITIES, MAX_EVENTS, MAX_SHOTS, TICK_RATE } from './constants';
import type { Content, UnitDef } from './content';
import { Grid } from './grid';
import type { Rng } from './rng';
import type { TileMap } from './tilemap';
import { stepTargeting } from './targeting';
import { stepCombat, stepProjectiles } from './combat';
import { stepFormation, stepMovement } from './movement';

export class World {
  tick = 0;

  // --- entities (structure of arrays; index = entity slot) ---
  /** One past the highest slot ever used: loops run 0..high. */
  high = 0;
  readonly alive = new Uint8Array(MAX_ENTITIES);
  /** Bumped when a slot is reused, so stale references can be detected. */
  readonly gen = new Uint32Array(MAX_ENTITIES);
  readonly faction = new Uint8Array(MAX_ENTITIES);
  readonly def = new Uint16Array(MAX_ENTITIES);
  readonly x = new Float32Array(MAX_ENTITIES);
  readonly y = new Float32Array(MAX_ENTITIES);
  /** Position at the previous tick, for render interpolation. */
  readonly px = new Float32Array(MAX_ENTITIES);
  readonly py = new Float32Array(MAX_ENTITIES);
  readonly vx = new Float32Array(MAX_ENTITIES);
  readonly vy = new Float32Array(MAX_ENTITIES);
  readonly knockX = new Float32Array(MAX_ENTITIES);
  readonly knockY = new Float32Array(MAX_ENTITIES);
  readonly radius = new Float32Array(MAX_ENTITIES);
  readonly mass = new Float32Array(MAX_ENTITIES);
  readonly hp = new Float32Array(MAX_ENTITIES);
  readonly maxHp = new Float32Array(MAX_ENTITIES);
  readonly target = new Int32Array(MAX_ENTITIES).fill(-1);
  readonly targetGen = new Uint32Array(MAX_ENTITIES);
  /** How many opponents currently target this entity. */
  readonly attackers = new Uint16Array(MAX_ENTITIES);
  readonly tauntUntil = new Int32Array(MAX_ENTITIES);
  /** While tick < this, a wall blocks the shot, so keep walking. */
  readonly noShotUntil = new Int32Array(MAX_ENTITIES);
  readonly readyAt = new Int32Array(MAX_ENTITIES * MAX_ACTIONS);
  readonly expiresAt = new Int32Array(MAX_ENTITIES);
  readonly owner = new Int32Array(MAX_ENTITIES).fill(-1);
  readonly ownerGen = new Uint32Array(MAX_ENTITIES);
  readonly summons = new Uint16Array(MAX_ENTITIES);
  readonly recalled = new Uint8Array(MAX_ENTITIES);
  readonly settled = new Uint8Array(MAX_ENTITIES);
  readonly slotX = new Float32Array(MAX_ENTITIES);
  readonly slotY = new Float32Array(MAX_ENTITIES);
  readonly detourX = new Float32Array(MAX_ENTITIES);
  readonly detourY = new Float32Array(MAX_ENTITIES);
  readonly detourUntil = new Int32Array(MAX_ENTITIES);
  readonly lastHitTick = new Int32Array(MAX_ENTITIES);
  readonly lastActTick = new Int32Array(MAX_ENTITIES);
  readonly aimX = new Float32Array(MAX_ENTITIES);
  readonly aimY = new Float32Array(MAX_ENTITIES);

  // --- projectiles ---
  shotHigh = 0;
  shotCount = 0;
  readonly shotAlive = new Uint8Array(MAX_SHOTS);
  readonly shotFaction = new Uint8Array(MAX_SHOTS);
  readonly shotX = new Float32Array(MAX_SHOTS);
  readonly shotY = new Float32Array(MAX_SHOTS);
  readonly shotPx = new Float32Array(MAX_SHOTS);
  readonly shotPy = new Float32Array(MAX_SHOTS);
  readonly shotVx = new Float32Array(MAX_SHOTS);
  readonly shotVy = new Float32Array(MAX_SHOTS);
  readonly shotRadius = new Float32Array(MAX_SHOTS);
  readonly shotDamage = new Float32Array(MAX_SHOTS);
  readonly shotKnock = new Float32Array(MAX_SHOTS);
  readonly shotDiesAt = new Int32Array(MAX_SHOTS);

  // --- events emitted by the latest step ---
  eventCount = 0;
  readonly evType = new Uint8Array(MAX_EVENTS);
  readonly evX = new Float32Array(MAX_EVENTS);
  readonly evY = new Float32Array(MAX_EVENTS);
  readonly evSize = new Float32Array(MAX_EVENTS);
  readonly evDef = new Uint16Array(MAX_EVENTS);
  readonly evFaction = new Uint8Array(MAX_EVENTS);

  // --- squad ---
  hero = -1;
  /** Last known hero position; stays valid while the hero is down. */
  heroX = 0;
  heroY = 0;
  heroDef: UnitDef;
  moveX = 0;
  moveY = 0;
  formationRadius = 0;
  /** Minions fight within this distance of the hero. */
  leash = 0;
  allyCount = 0;
  enemyCount = 0;

  /** Debug switches. */
  heroSafe = false;
  allSafe = false;

  // --- spatial ---
  readonly ids: [Int32Array, Int32Array] = [new Int32Array(MAX_ENTITIES), new Int32Array(MAX_ENTITIES)];
  readonly allIds = new Int32Array(MAX_ENTITIES);
  readonly grids: [Grid, Grid];
  readonly gridAll: Grid;

  private readonly free: number[] = [];
  /** Slots of entities that died this tick; reusable only next tick, so grids stay truthful. */
  private readonly dying: number[] = [];
  private readonly freeShots: number[] = [];

  constructor(readonly content: Content, readonly map: TileMap, readonly rng: Rng, heroId = content.heroes[0]!.id) {
    const { width, height } = map;
    this.grids = [
      new Grid(width, height, GRID_CELL, MAX_ENTITIES),
      new Grid(width, height, GRID_CELL, MAX_ENTITIES),
    ];
    this.gridAll = new Grid(width, height, GRID_CELL, MAX_ENTITIES);
    this.heroDef = this.requireDef(heroId);
    this.heroX = width / 2;
    this.heroY = height / 2;
    this.respawnHero();
  }

  requireDef(id: string): UnitDef {
    const def = this.content.byId.get(id);
    if (!def) throw new Error(`Unknown unit "${id}"`);
    return def;
  }

  respawnHero(): void {
    if (this.hero >= 0) return;
    this.hero = this.spawn(this.heroDef, ALLY, this.heroX, this.heroY);
  }

  /** Returns the slot, or -1 when the pool is full. */
  spawn(def: UnitDef, faction: number, x: number, y: number, owner = -1): number {
    let e: number;
    if (this.free.length) e = this.free.pop()!;
    else if (this.high < MAX_ENTITIES) e = this.high++;
    else return -1;
    this.alive[e] = 1;
    this.gen[e]!++;
    this.faction[e] = faction;
    this.def[e] = def.index;
    this.x[e] = this.px[e] = x;
    this.y[e] = this.py[e] = y;
    this.vx[e] = this.vy[e] = this.knockX[e] = this.knockY[e] = 0;
    this.radius[e] = def.radius;
    this.mass[e] = def.mass;
    this.hp[e] = this.maxHp[e] = def.hp;
    this.target[e] = -1;
    this.attackers[e] = 0;
    this.tauntUntil[e] = this.noShotUntil[e] = this.detourUntil[e] = 0;
    for (let a = 0; a < MAX_ACTIONS; a++) {
      const cd = def.actions[a]?.cooldown ?? 0;
      this.readyAt[e * MAX_ACTIONS + a] = this.tick + this.rng.int(cd + 1); // desync volleys
    }
    this.expiresAt[e] = def.lifetime ? this.tick + def.lifetime : 0;
    this.owner[e] = owner;
    this.ownerGen[e] = owner >= 0 ? this.gen[owner]! : 0;
    this.summons[e] = 0;
    this.recalled[e] = this.settled[e] = 0;
    this.slotX[e] = this.slotY[e] = 0;
    this.lastHitTick[e] = this.lastActTick[e] = -1000;
    this.aimX[e] = 0;
    this.aimY[e] = -1;
    if (faction === ALLY) this.allyCount++;
    else this.enemyCount++;
    return e;
  }

  kill(e: number): void {
    if (!this.alive[e]) return;
    this.alive[e] = 0;
    this.dying.push(e);
    if (this.faction[e] === ALLY) this.allyCount--;
    else this.enemyCount--;
    const owner = this.owner[e]!;
    if (owner >= 0 && this.gen[owner] === this.ownerGen[e] && this.summons[owner]! > 0) this.summons[owner]!--;
    if (e === this.hero) this.hero = -1;
    this.emit(Ev.Death, this.x[e]!, this.y[e]!, this.radius[e]!, this.def[e]!, this.faction[e]!);
  }

  /** (sx, sy) is where the blow came from; it sets the knockback direction. */
  damage(e: number, amount: number, sx: number, sy: number, knockback: number): void {
    if (!this.alive[e]) return;
    this.lastHitTick[e] = this.tick;
    if (knockback > 0) {
      const dx = this.x[e]! - sx;
      const dy = this.y[e]! - sy;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = knockback / Math.sqrt(this.mass[e]!);
      this.knockX[e]! += (dx / d) * k;
      this.knockY[e]! += (dy / d) * k;
    }
    if (this.heroSafe && e === this.hero) return;
    this.hp[e]! -= amount;
    if (this.hp[e]! > 0) return;
    if (this.allSafe) this.hp[e] = this.maxHp[e]!;
    else this.kill(e);
  }

  shoot(faction: number, x: number, y: number, dx: number, dy: number, speed: number, radius: number, damage: number, knock: number, reach: number): void {
    let s: number;
    if (this.freeShots.length) s = this.freeShots.pop()!;
    else if (this.shotHigh < MAX_SHOTS) s = this.shotHigh++;
    else return;
    this.shotCount++;
    this.shotAlive[s] = 1;
    this.shotFaction[s] = faction;
    this.shotX[s] = this.shotPx[s] = x;
    this.shotY[s] = this.shotPy[s] = y;
    this.shotVx[s] = dx * speed;
    this.shotVy[s] = dy * speed;
    this.shotRadius[s] = radius;
    this.shotDamage[s] = damage;
    this.shotKnock[s] = knock;
    this.shotDiesAt[s] = this.tick + Math.ceil((reach / speed) * TICK_RATE);
  }

  removeShot(s: number): void {
    this.shotAlive[s] = 0;
    this.shotCount--;
    this.freeShots.push(s);
  }

  emit(type: number, x: number, y: number, size: number, def: number, faction: number): void {
    const i = this.eventCount;
    if (i >= MAX_EVENTS) return;
    this.eventCount++;
    this.evType[i] = type;
    this.evX[i] = x;
    this.evY[i] = y;
    this.evSize[i] = size;
    this.evDef[i] = def;
    this.evFaction[i] = faction;
  }

  /** Current target if it is still the same living entity, else -1. */
  liveTarget(e: number): number {
    const t = this.target[e]!;
    return t >= 0 && this.alive[t] && this.gen[t] === this.targetGen[e] ? t : -1;
  }

  setTarget(e: number, t: number): void {
    this.target[e] = t;
    this.targetGen[e] = t >= 0 ? this.gen[t]! : 0;
  }

  /** Advance the battle by one tick (1/30 s). */
  step(): void {
    this.tick++;
    this.eventCount = 0;
    while (this.dying.length) this.free.push(this.dying.pop()!);

    for (let e = 0; e < this.high; e++) {
      this.px[e] = this.x[e]!;
      this.py[e] = this.y[e]!;
      if (this.alive[e] && this.expiresAt[e] && this.tick >= this.expiresAt[e]!) this.kill(e);
    }
    if (this.hero >= 0) {
      this.heroX = this.x[this.hero]!;
      this.heroY = this.y[this.hero]!;
    }

    let allies = 0;
    let enemies = 0;
    let all = 0;
    for (let e = 0; e < this.high; e++) {
      if (!this.alive[e]) continue;
      this.allIds[all++] = e;
      if (this.faction[e] === ALLY) this.ids[ALLY][allies++] = e;
      else this.ids[ENEMY][enemies++] = e;
    }
    this.grids[ALLY].build(this.ids[ALLY], allies, this.x, this.y);
    this.grids[ENEMY].build(this.ids[ENEMY], enemies, this.x, this.y);
    this.gridAll.build(this.allIds, all, this.x, this.y);

    stepFormation(this, allies);
    stepTargeting(this);
    stepCombat(this);
    stepMovement(this);
    stepProjectiles(this);
  }

  /** Cheap fingerprint of the battle state, for reproducibility tests. */
  hash(): number {
    let h = 2166136261 ^ this.tick;
    for (let e = 0; e < this.high; e++) {
      if (!this.alive[e]) continue;
      h = Math.imul(h ^ e, 16777619);
      h = Math.imul(h ^ Math.round(this.x[e]! * 64), 16777619);
      h = Math.imul(h ^ Math.round(this.y[e]! * 64), 16777619);
      h = Math.imul(h ^ Math.round(this.hp[e]! * 16), 16777619);
    }
    return h >>> 0;
  }
}
