import dungeons from '../content/dungeons.json';
import rules from '../content/rules.json';
import { ALLY, ENEMY, Ev, TICK_RATE } from './constants';
import type { Content, UnitDef } from './content';
import { generateFloor, type DungeonJson, type FloorJson, type FloorPlan, type Room } from './dungeon';
import { buildMods, type LootJson } from './loot';
import { completesMerge, mergeSquad, type Recruit } from './merge';
import { Rng } from './rng';
import { World } from './world';

export { rules };
export const dungeonList = dungeons as unknown as DungeonJson[];

export interface Member extends Recruit {
  /** World slot and generation while on the field. */
  entity: number;
  gen: number;
  /** Floor tick at which a fallen member returns; 0 while on the field. */
  backAt: number;
}
export type ThingKind = 'chest' | 'cache' | 'recruit' | 'exit';
export interface Thing { kind: ThingKind; x: number; y: number; used: boolean; amount: number }
export interface Offer { unit: string; cost: number; sold: boolean }
export type RunState = 'playing' | 'choosing' | 'won' | 'lost';
/** Moments the interface may want to announce. */
export type Notice =
  | { kind: 'merge'; unit: string; tier: number }
  | { kind: 'recruit'; unit: string }
  | { kind: 'gold'; amount: number }
  | { kind: 'wave' }
  | { kind: 'boss' }
  | { kind: 'floor' };

const TOUCH: Record<ThingKind, number> = { chest: 34, cache: 30, recruit: 34, exit: 46 };
const MAX_TIER = rules.tiers.length;
const SEE_TILES = 9;

/** One playthrough of a dungeon. Owns the current floor's World and everything that outlives it. */
export class Run {
  readonly dungeon: DungeonJson;
  state: RunState = 'playing';
  floorIndex = -1;
  world!: World;
  plan!: FloorPlan;
  things: Thing[] = [];
  /** Tiles the hero has been near, for the minimap. */
  seen!: Uint8Array;

  gold = rules.startGold;
  squad: Member[] = [];
  loot: LootJson[] = [];
  choices: LootJson[] = [];
  offers: Offer[] = [];
  rerolls = 0;

  notices: Notice[] = [];
  boss = -1;
  bossGen = 0;
  bossAwake = false;
  waves = 0;
  stats = { ticks: 0, kills: 0, gold: 0, merges: 0 };

  private readonly shopRng: Rng;
  private readonly lootRng: Rng;
  private spawnRng!: Rng;
  private uid = 1;
  private goldSeen = 0;
  private goldPart = 0;
  private killsSeen = 0;
  private nextWave = 0;
  private endAt = 0;

  constructor(readonly content: Content, readonly seed: string, dungeonId = dungeonList[0]!.id, readonly heroId = content.heroes[0]!.id) {
    const dungeon = dungeonList.find((d) => d.id === dungeonId);
    if (!dungeon) throw new Error(`Unknown dungeon "${dungeonId}"`);
    this.dungeon = dungeon;
    const root = new Rng(seed);
    this.shopRng = root.fork('shop');
    this.lootRng = root.fork('loot');
    for (const [unit, n] of Object.entries(rules.startSquad)) for (let i = 0; i < n; i++) this.squad.push(this.member(unit));
    this.enterFloor(0);
  }

  get floor(): FloorJson { return this.dungeon.floors[this.floorIndex]!; }
  get lastFloor(): boolean { return this.floorIndex === this.dungeon.floors.length - 1; }
  /** 0 on arrival, +1 for every stretch of time spent on this floor. Fractions show progress. */
  get danger(): number { return this.world.tick / (this.dungeon.danger.seconds * TICK_RATE); }
  get rerollCost(): number { return rules.rerollBase + rules.rerollStep * this.rerolls; }
  get atExit(): boolean { return this.things.some((t) => t.kind === 'exit' && this.touching(t)); }

  step(moveX: number, moveY: number): void {
    if (this.state !== 'playing') return;
    const w = this.world;
    w.moveX = moveX;
    w.moveY = moveY;
    w.step();
    this.stats.ticks++;
    this.stats.kills += w.kills - this.killsSeen;
    this.killsSeen = w.kills;
    this.collect(w.goldDropped - this.goldSeen);
    this.goldSeen = w.goldDropped;

    if (w.hero < 0) {
      this.state = 'lost';
      return;
    }
    if (this.boss >= 0) this.watchBoss();
    if (this.endAt && w.tick >= this.endAt) {
      this.state = 'won';
      return;
    }
    if (w.tick - w.lastHitTick[w.hero]! > rules.heroRegenDelay * TICK_RATE) {
      w.hp[w.hero] = Math.min(w.maxHp[w.hero]!, w.hp[w.hero]! + rules.heroRegenPerSecond / TICK_RATE);
    }
    this.recover();
    this.touchThings();
    if (w.tick % 6 === 0) this.reveal();
    if (w.tick >= this.nextWave && !this.bossAwake && !this.endAt) this.sendWave();
  }

  // ---------------------------------------------------------------- shop

  canBuy(i: number): boolean {
    const o = this.offers[i];
    return !!o && !o.sold && this.gold >= o.cost && this.hasRoomFor(o.unit) && (this.state === 'playing' || this.state === 'choosing');
  }

  hasRoomFor(unit: string): boolean {
    return this.squad.length < rules.squadCap || completesMerge(this.squad, unit, rules.copiesToMerge, MAX_TIER);
  }

  buy(i: number): boolean {
    if (!this.canBuy(i)) return false;
    const o = this.offers[i]!;
    this.gold -= o.cost;
    o.sold = true;
    this.addMember(o.unit);
    if (this.offers.every((x) => x.sold)) this.stock(); // an emptied shop restocks for free
    return true;
  }

  reroll(): boolean {
    if (this.gold < this.rerollCost || this.state === 'won' || this.state === 'lost') return false;
    this.gold -= this.rerollCost;
    this.rerolls++;
    this.stock();
    return true;
  }

  sellValue(m: Member): number {
    const copies = rules.copiesToMerge ** (m.tier - 1);
    return Math.max(1, Math.floor(this.content.byId.get(m.unit)!.cost * copies * rules.sellShare));
  }

  sell(uid: number): boolean {
    const m = this.squad.find((x) => x.uid === uid);
    if (!m || this.squad.length <= 1) return false;
    this.gold += this.sellValue(m);
    this.squad = this.squad.filter((x) => x !== m);
    this.withdraw(m);
    return true;
  }

  // ---------------------------------------------------------------- loot

  /** Take one of the offered items, or pass -1 to take gold instead. */
  chooseLoot(i: number): void {
    if (this.state !== 'choosing') return;
    const item = this.choices[i];
    if (item) this.equip(item);
    else this.earn(rules.lootSkipGold);
    this.choices = [];
    this.state = 'playing';
  }

  equip(item: LootJson): void {
    if (this.loot.length >= rules.lootSlots) this.loot.shift();
    this.loot.push(item);
    this.world.mods = buildMods(this.loot);
  }

  // ---------------------------------------------------------------- floors

  leave(): boolean {
    if (this.state !== 'playing' || !this.atExit) return false;
    this.enterFloor(this.floorIndex + 1);
    return true;
  }

  private enterFloor(index: number): void {
    this.floorIndex = index;
    const rng = new Rng(`${this.seed}/floor${index}`);
    this.spawnRng = rng.fork('spawns');
    this.plan = generateFloor(this.dungeon.layout, this.floor.rooms, rng.fork('map'));
    const { map, start } = this.plan;
    const w = new World(this.content, map, rng.fork('combat'), this.heroId, start.x, start.y);
    this.world = w;
    w.mods = buildMods(this.loot);
    this.goldSeen = this.killsSeen = this.waves = this.rerolls = 0;
    this.boss = -1;
    this.bossAwake = false;
    this.nextWave = this.dungeon.danger.waveEvery * TICK_RATE;
    this.seen = new Uint8Array(map.cols * map.rows);
    for (const m of this.squad) this.deploy(m, 70);
    this.fillRooms();
    this.stock();
    this.reveal();
    this.notices.push({ kind: 'floor' });
  }

  private fillRooms(): void {
    const { rooms, start, exit } = this.plan;
    const f = this.floor;
    this.things = [];
    // rooms off the direct path get the chests first: exploring should pay
    const others = rooms.filter((r) => r !== start && r !== exit).sort((a, b) => a.links.length - b.links.length || a.index - b.index);
    const chestRooms = others.slice(0, f.chests);
    for (const r of chestRooms) this.things.push({ kind: 'chest', x: r.x, y: r.y, used: false, amount: 0 });
    const rest = others.slice(f.chests);
    for (let i = 0; i < f.recruits && rest.length; i++) {
      const r = rest.splice(this.spawnRng.int(rest.length), 1)[0]!;
      this.things.push({ kind: 'recruit', x: r.x, y: r.y, used: false, amount: 0 });
    }
    for (let i = 0; i < f.caches; i++) {
      const [x, y] = this.spotIn(this.spawnRng.pick(rooms), 40);
      const [min, max] = f.cacheGold;
      this.things.push({ kind: 'cache', x, y, used: false, amount: min + this.spawnRng.int(max - min + 1) });
    }

    for (const r of rooms) {
      if (r === start) continue;
      if (r === exit && this.lastFloor) {
        this.boss = this.placeEnemy(this.content.byId.get(this.dungeon.boss)!, r.x, r.y, r.index, 1, 1);
        this.bossGen = this.world.gen[this.boss]!;
        continue;
      }
      const budget = f.roomBudget * (0.8 + 0.12 * r.depth) * (chestRooms.includes(r) ? 1.35 : 1);
      this.spendBudget(budget, r, r.index, f.enemyPower, 1);
    }
    if (!this.lastFloor) this.things.push({ kind: 'exit', x: exit.x, y: exit.y, used: false, amount: 0 });
  }

  private spendBudget(budget: number, room: Room, pack: number, power: number, goldShare: number): void {
    const pool = Object.entries(this.floor.enemies).map(([id, weight]) => ({ def: this.content.byId.get(id)!, weight }));
    for (;;) {
      const open = pool.filter((p) => p.def.budget <= budget);
      if (!open.length) return;
      let roll = this.spawnRng.next() * open.reduce((s, p) => s + p.weight, 0);
      const pick = open.find((p) => (roll -= p.weight) < 0) ?? open[0]!;
      budget -= pick.def.budget;
      const [x, y] = this.spotIn(room, pick.def.radius);
      this.placeEnemy(pick.def, x, y, pack, power, goldShare);
    }
  }

  private placeEnemy(def: UnitDef, x: number, y: number, pack: number, power: number, goldShare: number): number {
    const e = this.world.spawn(def, ENEMY, x, y);
    if (e < 0) return e;
    this.world.scale(e, 1, power, power);
    this.world.gold[e]! *= goldShare;
    if (pack >= 0) this.world.sleep(e, pack);
    return e;
  }

  private sendWave(): void {
    const { danger } = this.dungeon;
    const w = this.world;
    this.nextWave = w.tick + danger.waveEvery * TICK_RATE;
    const far = this.plan.rooms.filter((r) => w.flow.distanceAt(r.x, r.y) > 16);
    if (!far.length || w.enemyCount > 250) return;
    const room = this.spawnRng.pick(far);
    const budget = (danger.waveBudget + danger.waveBudgetStep * this.waves) * (1 + this.floorIndex * 0.6);
    this.waves++;
    this.spendBudget(budget, room, -1, this.floor.enemyPower * (1 + danger.statStep * this.danger), danger.waveGold);
    this.notices.push({ kind: 'wave' });
  }

  private watchBoss(): void {
    const w = this.world;
    const up = w.alive[this.boss] && w.gen[this.boss] === this.bossGen;
    if (!up) {
      this.boss = -1;
      this.endAt = w.tick + 2 * TICK_RATE;
      w.heroSafe = true; // the fight is won; nothing stray may undo it
      // its helpers fall with it, for no extra gold; rooms never visited stay as they are
      for (let e = 0; e < w.high; e++) {
        if (!w.alive[e] || w.faction[e] !== ENEMY || !w.awake[e]) continue;
        w.gold[e] = 0;
        w.kill(e);
      }
    } else if (!this.bossAwake && w.awake[this.boss]) {
      this.bossAwake = true;
      this.notices.push({ kind: 'boss' });
    }
  }

  // ---------------------------------------------------------------- squad

  addMember(unit: string): void {
    const m = this.member(unit);
    this.squad.push(m);
    this.deploy(m, 40);
    const { squad, merged } = mergeSquad(this.squad, rules.copiesToMerge, MAX_TIER);
    this.squad = squad;
    const gone = new Set<number>();
    for (const { into, used } of merged) {
      for (const u of used) {
        this.withdraw(u);
        gone.add(u.uid);
      }
      this.withdraw(into); // the old, weaker body
      if (!squad.includes(into)) continue; // merged again straight away
      this.deploy(into, 40);
      const e = into.entity;
      if (e >= 0) this.world.emit(Ev.Merge, this.world.x[e]!, this.world.y[e]!, this.world.radius[e]!, this.world.def[e]!, ALLY);
      this.stats.merges++;
      this.notices.push({ kind: 'merge', unit: into.unit, tier: into.tier });
    }
  }

  private member(unit: string): Member {
    return { uid: this.uid++, unit, tier: 1, entity: -1, gen: 0, backAt: 0 };
  }

  onField(m: Member): boolean {
    return m.entity >= 0 && this.world.alive[m.entity] === 1 && this.world.gen[m.entity] === m.gen;
  }

  private withdraw(m: Member): void {
    if (this.onField(m)) this.world.kill(m.entity, true);
    m.entity = -1;
  }

  private deploy(m: Member, spread: number): void {
    const w = this.world;
    const def = this.content.byId.get(m.unit)!;
    const t = rules.tiers[m.tier - 1]!;
    let x = w.heroX;
    let y = w.heroY;
    for (let i = 0; i < 12; i++) {
      const nx = w.heroX + w.rng.range(-spread, spread);
      const ny = w.heroY + w.rng.range(-spread, spread);
      if (!w.map.lineClear(w.heroX, w.heroY, nx, ny)) continue;
      x = nx;
      y = ny;
      break;
    }
    const e = w.spawn(def, ALLY, x, y);
    m.entity = e;
    m.backAt = 0;
    if (e < 0) return;
    m.gen = w.gen[e]!;
    w.scale(e, m.tier, t.hp, t.power, t.size);
    w.emit(Ev.Summon, x, y, w.radius[e]!, def.index, ALLY);
  }

  /** Fallen members come back on their own after a while. */
  private recover(): void {
    for (const m of this.squad) {
      if (this.onField(m)) continue;
      if (!m.backAt) m.backAt = this.world.tick + rules.recoverSeconds * TICK_RATE;
      else if (this.world.tick >= m.backAt) this.deploy(m, 40);
    }
  }

  // ---------------------------------------------------------------- helpers

  private touching(t: Thing): boolean {
    const reach = TOUCH[t.kind];
    return (t.x - this.world.heroX) ** 2 + (t.y - this.world.heroY) ** 2 < reach * reach;
  }

  private touchThings(): void {
    for (const t of this.things) {
      if (t.used || t.kind === 'exit' || !this.touching(t)) continue;
      t.used = true;
      if (t.kind === 'cache') {
        this.earn(t.amount);
        this.notices.push({ kind: 'gold', amount: t.amount });
      } else if (t.kind === 'recruit') {
        // a unit you already have is likelier, so the gift often helps a merge
        const own = this.squad.filter((m) => m.tier === 1).map((m) => m.unit);
        const unit = own.length && this.lootRng.next() < 0.6 ? this.lootRng.pick(own) : this.lootRng.pick(this.forSale()).id;
        if (this.hasRoomFor(unit)) {
          this.addMember(unit);
          this.notices.push({ kind: 'recruit', unit });
        } else {
          const cost = this.content.byId.get(unit)!.cost;
          this.earn(cost);
          this.notices.push({ kind: 'gold', amount: cost });
        }
      } else {
        const pool = this.content.loot.filter((l) => !this.loot.includes(l));
        this.choices = [];
        while (this.choices.length < rules.lootChoices && pool.length) this.choices.push(pool.splice(this.lootRng.int(pool.length), 1)[0]!);
        if (this.choices.length) this.state = 'choosing';
        return;
      }
    }
  }

  private forSale(): UnitDef[] { return this.content.units.filter((u) => u.cost > 0); }

  private stock(): void {
    const pool = this.forSale();
    this.offers = Array.from({ length: rules.shopSlots }, () => {
      const u = this.shopRng.pick(pool);
      return { unit: u.id, cost: u.cost, sold: false };
    });
  }

  private earn(n: number): void {
    this.gold += n;
    this.stats.gold += n;
  }

  /** Enemies drop fractions of a coin; pay out whole ones. */
  private collect(amount: number): void {
    this.goldPart += amount;
    const whole = Math.floor(this.goldPart);
    if (whole > 0) this.earn(whole);
    this.goldPart -= whole;
  }

  private reveal(): void {
    const { map } = this.plan;
    const c0 = Math.floor(this.world.heroX / map.tile);
    const r0 = Math.floor(this.world.heroY / map.tile);
    for (let r = Math.max(0, r0 - SEE_TILES); r <= Math.min(map.rows - 1, r0 + SEE_TILES); r++) {
      for (let c = Math.max(0, c0 - SEE_TILES); c <= Math.min(map.cols - 1, c0 + SEE_TILES); c++) {
        if ((r - r0) ** 2 + (c - c0) ** 2 <= SEE_TILES ** 2) this.seen[r * map.cols + c] = 1;
      }
    }
  }

  private spotIn(room: Room, radius: number): [number, number] {
    const { map } = this.plan;
    const t = map.tile;
    for (let i = 0; i < 30; i++) {
      const x = this.spawnRng.range(room.c * t + radius, (room.c + room.w) * t - radius);
      const y = this.spawnRng.range(room.r * t + radius, (room.r + room.h) * t - radius);
      const s = Math.min(radius, t * 0.9);
      if (!map.solidAt(x, y) && !map.solidAt(x - s, y - s) && !map.solidAt(x + s, y - s) && !map.solidAt(x - s, y + s) && !map.solidAt(x + s, y + s)) return [x, y];
    }
    return [room.x, room.y];
  }
}
