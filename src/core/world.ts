import { ALLY, ENEMY, Ev, GRID_CELL, MAX_ACTIONS, MAX_ENTITIES, MAX_EVENTS, MAX_RADIUS, MAX_SHOTS, PART_SLOTS, TICK_RATE } from './constants';
import type { Content, UnitDef } from './content';
import { FlowField } from './flow';
import { Grid } from './grid';
import { buildMods, type Mods } from './loot';
import type { Rng } from './rng';
import type { TileMap } from './tilemap';
import { stepTargeting } from './targeting';
import { stepCombat, stepHazards, stepProjectiles } from './combat';
import { found, neighbours } from './nearby';
import { stepFormation, stepMovement } from './movement';

/** An area that hits everything inside it at tick `at`. */
export interface Hazard {
  x: number; y: number; radius: number; damage: number; knockback: number;
  /** Side that gets hurt. */
  hits: number;
  from: number;
  at: number;
  /** Shown on the ground as a warning. */
  warn: boolean;
}

/** Burning ground: hurts one side while it lasts. */
export interface Zone { x: number; y: number; radius: number; dps: number; hits: number; until: number }

const BURN_SECONDS = 3;
/** Burns and zones bite this often, in ticks. */
const BURN_EVERY = 10;
const SLOWED = 0.5;
const MAX_ZONES = 80;

/** Sleeping enemies notice the hero within this distance, if nothing is in the way. */
const NOTICE = 285;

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
  /** 1 for wisps raised from slain enemies. */
  readonly riser = new Uint8Array(MAX_ENTITIES);
  /** Welded parts: index + 1 into content.parts, 0 for an empty slot. Filled from the first slot on. */
  readonly parts = new Uint8Array(MAX_ENTITIES * PART_SLOTS);
  readonly partReadyAt = new Int32Array(MAX_ENTITIES * PART_SLOTS);
  readonly partHaste = new Float32Array(MAX_ENTITIES).fill(1);
  readonly partArmor = new Float32Array(MAX_ENTITIES);
  /** Merge level, 1 and up. */
  readonly tier = new Uint8Array(MAX_ENTITIES);
  /** Multiplies damage and healing. */
  readonly power = new Float32Array(MAX_ENTITIES);
  readonly gold = new Float32Array(MAX_ENTITIES);
  /** Sleeping enemies stand still until their pack is woken. */
  readonly awake = new Uint8Array(MAX_ENTITIES);
  readonly pack = new Int16Array(MAX_ENTITIES);
  /** Damage it can still ignore, and until when. */
  readonly shield = new Float32Array(MAX_ENTITIES);
  readonly shieldUntil = new Int32Array(MAX_ENTITIES);
  readonly burnUntil = new Int32Array(MAX_ENTITIES);
  readonly burnDps = new Float32Array(MAX_ENTITIES);
  readonly slowUntil = new Int32Array(MAX_ENTITIES);
  readonly stunUntil = new Int32Array(MAX_ENTITIES);
  readonly markedUntil = new Int32Array(MAX_ENTITIES);
  /** 1 when nothing solid lies between this unit and the hero (refreshed every few ticks). */
  readonly seesHero = new Uint8Array(MAX_ENTITIES);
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
  readonly shotBurn = new Float32Array(MAX_SHOTS);
  readonly shotSlow = new Uint16Array(MAX_SHOTS);
  readonly shotStun = new Uint16Array(MAX_SHOTS);
  readonly shotGround = new Uint16Array(MAX_SHOTS);
  readonly shotSplash = new Float32Array(MAX_SHOTS);
  readonly shotPierce = new Uint8Array(MAX_SHOTS);
  readonly shotLastHit = new Int32Array(MAX_SHOTS);
  readonly shotFromHero = new Uint8Array(MAX_SHOTS);
  readonly shotDiesAt = new Int32Array(MAX_SHOTS);

  // --- events since the last clearEvents(); extra ones are dropped, so headless runs can ignore them ---
  eventCount = 0;
  readonly evType = new Uint8Array(MAX_EVENTS);
  readonly evX = new Float32Array(MAX_EVENTS);
  readonly evY = new Float32Array(MAX_EVENTS);
  readonly evSize = new Float32Array(MAX_EVENTS);
  /** Far end of things drawn as a line (claws and lightning). */
  readonly evX2 = new Float32Array(MAX_EVENTS);
  readonly evY2 = new Float32Array(MAX_EVENTS);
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
  /** Set by the tune being played: reach, spacing and walking speed of minions. */
  leashScale = 1;
  spacingScale = 1;
  paceScale = 1;
  allyCount = 0;
  enemyCount = 0;

  hazards: Hazard[] = [];
  zones: Zone[] = [];
  /** Effects of the equipped loot. */
  mods: Mods;
  /** Squad members waiting to return (set by the run), and requests to bring them back early. */
  fallen = 0;
  reviveRequests = 0;
  /** Wisps raised from slain enemies. */
  risen = 0;
  maxRisen = 14;
  shieldPulseTicks = 7 * TICK_RATE;
  /** Minions that count toward squad size: not the hero, not temporary summons. */
  minions = 0;
  /** Parts dropped by slain enemies, until the run collects them. */
  readonly dropped: { part: number; x: number; y: number }[] = [];
  kills = 0;
  goldDropped = 0;
  readonly flow: FlowField;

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

  constructor(readonly content: Content, readonly map: TileMap, readonly rng: Rng, heroId = content.heroes[0]!.id, startX = map.width / 2, startY = map.height / 2) {
    const { width, height } = map;
    this.grids = [
      new Grid(width, height, GRID_CELL, MAX_ENTITIES),
      new Grid(width, height, GRID_CELL, MAX_ENTITIES),
    ];
    this.gridAll = new Grid(width, height, GRID_CELL, MAX_ENTITIES);
    this.heroDef = this.requireDef(heroId);
    this.mods = buildMods([], content.defs);
    this.flow = new FlowField(map);
    this.heroX = startX;
    this.heroY = startY;
    this.flow.aimAt(startX, startY);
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
    this.tier[e] = 1;
    this.power[e] = 1;
    this.gold[e] = def.gold;
    this.awake[e] = 1;
    this.pack[e] = -1;
    this.markedUntil[e] = this.shieldUntil[e] = this.burnUntil[e] = this.slowUntil[e] = this.stunUntil[e] = 0;
    this.shield[e] = 0;
    this.parts.fill(0, e * PART_SLOTS, (e + 1) * PART_SLOTS);
    this.partHaste[e] = 1;
    this.partArmor[e] = 0;
    this.riser[e] = 0;
    this.seesHero[e] = 1;
    this.expiresAt[e] = def.lifetime ? this.tick + Math.round(def.lifetime * (faction === ALLY ? 1 + this.mods.summonLife : 1)) : 0;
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

  /** Strengthen a fresh unit. */
  scale(e: number, tier: number, hp: number, power: number, size = 1): void {
    this.tier[e] = tier;
    this.hp[e]! *= hp;
    this.maxHp[e]! *= hp;
    this.power[e]! *= power;
    this.radius[e] = Math.min(MAX_RADIUS, this.radius[e]! * size);
  }

  /** Fix a part to a unit. Returns false when every slot is taken. */
  weld(e: number, part: number): boolean {
    for (let i = e * PART_SLOTS; i < (e + 1) * PART_SLOTS; i++) {
      if (this.parts[i]) continue;
      const p = this.content.parts[part]!;
      this.parts[i] = part + 1;
      this.partReadyAt[i] = this.tick + this.rng.int((p.actions[0]?.cooldown ?? 0) + 1);
      const extra = this.maxHp[e]! * p.hp;
      this.maxHp[e]! += extra;
      this.hp[e]! += extra;
      this.partHaste[e]! += p.haste;
      this.partArmor[e] = 1 - (1 - this.partArmor[e]!) * (1 - p.armor);
      return true;
    }
    return false;
  }

  sleep(e: number, pack: number): void {
    this.awake[e] = 0;
    this.pack[e] = pack;
  }

  wake(e: number): void {
    if (this.awake[e]) return;
    const pack = this.pack[e]!;
    for (let o = 0; o < this.high; o++) if (this.alive[o] && this.pack[o] === pack) this.awake[o] = 1;
  }

  /** `quiet` removes a unit without counting as a death (selling, merging). */
  kill(e: number, quiet = false): void {
    if (!this.alive[e]) return;
    this.alive[e] = 0;
    this.dying.push(e);
    if (this.faction[e] === ALLY) this.allyCount--;
    else {
      this.enemyCount--;
    }
    if (!quiet && this.faction[e] === ENEMY) {
      this.kills++;
      this.goldDropped += this.gold[e]!;
      if (!this.content.defs[this.def[e]!]!.boss) {
        for (let i = e * PART_SLOTS; i < (e + 1) * PART_SLOTS; i++) if (this.parts[i]) this.dropped.push({ part: this.parts[i]! - 1, x: this.x[e]!, y: this.y[e]! });
      }
      if (this.gold[e]! > 0) this.emit(Ev.Gold, this.x[e]!, this.y[e]!, this.gold[e]!, this.def[e]!, ENEMY);
    }
    if (!quiet) this.lastWords(e);
    const owner = this.owner[e]!;
    if (owner >= 0 && this.gen[owner] === this.ownerGen[e] && this.summons[owner]! > 0) this.summons[owner]!--;
    if (e === this.hero) this.hero = -1;
    if (!quiet) this.emit(Ev.Death, this.x[e]!, this.y[e]!, this.radius[e]!, this.def[e]!, this.faction[e]!);
  }

  private readonly rising: number[] = [];

  /** Raise queued wisps. Done apart from the kill, so a death never changes the lists being walked. */
  private raise(): void {
    for (let i = 0; i < this.rising.length; i += 2) {
      const def = this.content.byId.get('wisp')!;
      const e = this.spawn(def, ALLY, this.rising[i]!, this.rising[i + 1]!);
      if (e < 0) break;
      const p = this.mods.risePower;
      this.scale(e, 1, p, p, 1 + (p - 1) * 0.1);
      this.riser[e] = 1;
      this.risen++;
      this.emit(Ev.Summon, this.x[e]!, this.y[e]!, this.radius[e]!, def.index, ALLY);
    }
    this.rising.length = 0;
  }

  private spreadBurn(e: number, radius: number): void {
    const near = neighbours(this, ENEMY, this.x[e]!, this.y[e]!, radius);
    for (let i = 0; i < near; i++) {
      const o = found[i]!;
      if (o === e) continue;
      this.burnUntil[o] = Math.max(this.burnUntil[o]!, this.tick + BURN_SECONDS * TICK_RATE);
      this.burnDps[o] = Math.max(this.burnDps[o]!, this.burnDps[e]!);
    }
  }

  /** Status effects a strike leaves behind. Bosses shrug off stuns. */
  afflict(e: number, burnTotal: number, slow: number, stun: number): void {
    if (!this.alive[e]) return;
    if (burnTotal > 0) {
      // a stronger burn replaces a weaker one; it never stacks without limit
      const dps = burnTotal / BURN_SECONDS;
      if (this.tick >= this.burnUntil[e]! || dps > this.burnDps[e]!) this.burnDps[e] = dps;
      this.burnUntil[e] = this.tick + BURN_SECONDS * TICK_RATE;
    }
    if (slow > 0) this.slowUntil[e] = Math.max(this.slowUntil[e]!, this.tick + slow);
    if (stun > 0 && !this.content.defs[this.def[e]!]!.boss) this.stunUntil[e] = Math.max(this.stunUntil[e]!, this.tick + stun);
  }

  speedFactor(e: number): number {
    if (this.tick < this.stunUntil[e]!) return 0;
    if (this.tick < this.slowUntil[e]!) return this.content.defs[this.def[e]!]!.boss ? 0.75 : SLOWED;
    return 1;
  }

  giveShield(e: number, amount: number, ticks: number): void {
    if (this.tick >= this.shieldUntil[e]! || amount > this.shield[e]!) this.shield[e] = amount;
    this.shieldUntil[e] = this.tick + ticks;
  }

  addZone(x: number, y: number, radius: number, dps: number, hits: number, ticks: number): void {
    // fire on fire burns longer and at the stronger rate; it does not pile up
    const same = this.zones.find((z) => z.hits === hits && (z.x - x) ** 2 + (z.y - y) ** 2 < (radius * 0.6) ** 2);
    if (same) {
      same.until = Math.max(same.until, this.tick + ticks);
      same.dps = Math.max(same.dps, dps);
      same.radius = Math.max(same.radius, radius);
      return;
    }
    if (this.zones.length >= MAX_ZONES) this.zones.shift();
    this.zones.push({ x, y, radius, dps, hits, until: this.tick + ticks });
  }

  private stepStatus(): void {
    const share = BURN_EVERY / TICK_RATE;
    for (let e = 0; e < this.high; e++) {
      if (!this.alive[e]) continue;
      if (this.tick < this.burnUntil[e]! && (this.tick + e) % BURN_EVERY === 0) this.damage(e, this.burnDps[e]! * share, 0, 0, 0, true);
      if (this.faction[e] === ALLY && (this.tick + e * 7) % this.shieldPulseTicks === 0) {
        const pulse = this.mods.of[this.def[e]!]!.shieldPulse;
        if (pulse > 0) this.giveShield(e, this.maxHp[e]! * pulse, this.shieldPulseTicks);
      }
    }
    if (this.tick % BURN_EVERY === 0 && this.zones.length) {
      this.zones = this.zones.filter((z) => this.tick < z.until);
      for (const z of this.zones) {
        const n = neighbours(this, z.hits, z.x, z.y, z.radius);
        const hit = found.slice(0, n);
        for (const o of hit) this.damage(o, z.dps * share, 0, 0, 0, true);
      }
    }
  }

  private lastWords(e: number): void {
    const m = this.mods;
    const ally = this.faction[e] === ALLY;
    if (this.riser[e]) this.risen--;
    if (!ally) {
      if (m.burnSpread > 0 && this.tick < this.burnUntil[e]!) this.spreadBurn(e, m.burnSpread);
      if (m.rise > 0 && this.risen < this.maxRisen && this.rng.next() < m.rise) this.rising.push(this.x[e]!, this.y[e]!);
    }
    if (e === this.hero || this.def[e] === this.heroDef.index) return;
    const share = ally ? m.deathBlast : m.corpseBlast;
    if (share <= 0) return;
    this.hazards.push({
      x: this.x[e]!, y: this.y[e]!, radius: ally ? m.deathBlastRadius : m.corpseBlastRadius,
      damage: Math.min(this.maxHp[e]!, 2000) * share, knockback: 40, hits: ENEMY,
      from: this.tick, at: this.tick + 2, warn: false,
    });
  }

  /** (sx, sy) is where the blow came from; it sets the knockback direction. */
  damage(e: number, amount: number, sx: number, sy: number, knockback: number, overTime = false): void {
    if (!this.alive[e]) return;
    if (this.faction[e] === ALLY) {
      const m = this.mods.of[this.def[e]!]!;
      if (m.dodge > 0 && !overTime && this.rng.next() < m.dodge) return;
      amount *= 1 - m.armor;
    }
    if (this.partArmor[e]! > 0) amount *= 1 - this.partArmor[e]!;
    if (!overTime) this.lastHitTick[e] = this.tick;
    if (!this.awake[e]) this.wake(e);
    if (this.tick < this.markedUntil[e]!) amount *= 1 + this.mods.heroMark;
    if (this.faction[e] === ALLY && this.mods.smallSquad > 0 && this.minions <= this.mods.smallSquadMax) amount *= Math.max(0.1, 1 - this.mods.smallSquad);
    if (knockback !== 0) {
      const dx = this.x[e]! - sx;
      const dy = this.y[e]! - sy;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = knockback / Math.sqrt(this.mass[e]!);
      this.knockX[e]! += (dx / d) * k;
      this.knockY[e]! += (dy / d) * k;
    }
    if (this.heroSafe && e === this.hero) return;
    if (this.shield[e]! > 0 && this.tick < this.shieldUntil[e]!) {
      const soaked = Math.min(this.shield[e]!, amount);
      this.shield[e]! -= soaked;
      amount -= soaked;
    }
    this.hp[e]! -= amount;
    if (this.hp[e]! > 0) return;
    if (this.allSafe) this.hp[e] = this.maxHp[e]!;
    else this.kill(e);
  }

  shoot(faction: number, x: number, y: number, dx: number, dy: number, speed: number, radius: number, damage: number, knock: number, reach: number): number {
    let s: number;
    if (this.freeShots.length) s = this.freeShots.pop()!;
    else if (this.shotHigh < MAX_SHOTS) s = this.shotHigh++;
    else return -1;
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
    this.shotSplash[s] = this.shotPierce[s] = this.shotFromHero[s] = 0;
    this.shotLastHit[s] = -1;
    this.shotDiesAt[s] = this.tick + Math.ceil((reach / speed) * TICK_RATE);
    return s;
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

  /** Something that reaches from one place to another. */
  emitLine(type: number, x: number, y: number, x2: number, y2: number, faction: number): void {
    if (this.eventCount >= MAX_EVENTS) return;
    this.evX2[this.eventCount] = x2;
    this.evY2[this.eventCount] = y2;
    this.emit(type, x, y, 0, 0, faction);
  }

  /** Whoever shows events calls this after reading them. */
  clearEvents(): void { this.eventCount = 0; }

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

    this.flow.aimAt(this.heroX, this.heroY);
    this.minions = 0;
    let allies = 0;
    let enemies = 0;
    let all = 0;
    for (let e = 0; e < this.high; e++) {
      if (!this.alive[e]) continue;
      this.allIds[all++] = e;
      if ((this.tick + e) % 6 === 0) this.look(e);
      if (this.faction[e] === ALLY) {
        this.ids[ALLY][allies++] = e;
        if (e !== this.hero && !this.expiresAt[e]) this.minions++;
      }
      else this.ids[ENEMY][enemies++] = e;
    }
    this.grids[ALLY].build(this.ids[ALLY], allies, this.x, this.y);
    this.grids[ENEMY].build(this.ids[ENEMY], enemies, this.x, this.y);
    this.gridAll.build(this.allIds, all, this.x, this.y);

    stepFormation(this, allies);
    stepTargeting(this);
    this.stepStatus();
    stepCombat(this);
    stepHazards(this);
    stepMovement(this);
    stepProjectiles(this);
    this.raise();
  }

  private look(e: number): void {
    const dx = this.heroX - this.x[e]!;
    const dy = this.heroY - this.y[e]!;
    const clear = this.map.lineClear(this.x[e]!, this.y[e]!, this.heroX, this.heroY);
    this.seesHero[e] = clear ? 1 : 0;
    if (!this.awake[e] && clear && this.hero >= 0 && dx * dx + dy * dy < NOTICE * NOTICE) this.wake(e);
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
