import dungeons from '../content/dungeons.json';
import perks from '../content/perks.json';
import baseRules from '../content/rules.json';
import shrines from '../content/shrines.json';
import { ALLY, ENEMY, Ev, PART_SLOTS, TICK_RATE } from './constants';
import type { Content, PartDef, UnitDef } from './content';
import { generateFloor, type DungeonJson, type FloorJson, type FloorPlan, type Room } from './dungeon';
import { buildMods, type EffectJson, type LootJson } from './loot';
import { completesMerge, mergeSquad, type Recruit } from './merge';
import { Rng } from './rng';
import { countSynergies, synergyEffects, type SynergyState } from './synergy';
import { worldList, type TuneJson, type WorldJson } from './tunes';
import { World } from './world';

export { baseRules as rules };

/** Rule changes a perk may make; each number is added to the base rule. */
export interface PerkRules {
  startGold?: number; squadCap?: number; freeRerolls?: number; lootChoices?: number; waveGold?: number;
  recoverSeconds?: number; synergyAll?: number; startPromote?: number;
}
export interface PerkJson { id: string; rules?: PerkRules; effects?: EffectJson[] }
export const perkList = perks as unknown as PerkJson[];

export interface DealCost { gold?: number; heroHealth?: number; danger?: number; sacrifice?: number; waves?: number }
export interface DealReward { gold?: number; promote?: number; loot?: number; copy?: number; boost?: number }
/** A shrine offers a few of these: pay the cost, get the reward. */
export interface DealJson { id: string; cost: DealCost; reward: DealReward }
export const dealList = shrines as unknown as DealJson[];

export const dungeonList = dungeons as unknown as DungeonJson[];

export interface Member extends Recruit {
  /** World slot and generation while on the field. */
  entity: number;
  gen: number;
  /** Floor tick at which a fallen member returns; 0 while on the field. */
  backAt: number;
  /** Parts welded on, as indexes into content.parts. */
  parts: number[];
}
export type ThingKind = 'chest' | 'cache' | 'recruit' | 'shrine' | 'exit' | 'part';
/** `part` is an index into content.parts. */
export interface Thing { kind: ThingKind; x: number; y: number; used: boolean; amount: number; part?: number }
export interface Offer { unit: string; cost: number; sold: boolean }
export type RunState = 'playing' | 'choosing' | 'shrine' | 'won' | 'lost';
/** Moments the interface may want to announce. */
export type Notice =
  | { kind: 'merge'; unit: string; tier: number }
  | { kind: 'recruit'; unit: string }
  | { kind: 'synergy'; id: string; level: number }
  | { kind: 'deal'; id: string }
  | { kind: 'gold'; amount: number }
  | { kind: 'part'; id: string }
  | { kind: 'weld'; id: string; unit: string }
  | { kind: 'cab' }
  | { kind: 'fare'; amount: number }
  | { kind: 'wave' }
  | { kind: 'boss' }
  | { kind: 'floor' };

const TOUCH: Record<ThingKind, number> = { chest: 34, cache: 30, recruit: 34, shrine: 38, exit: 46, part: 60 };
const MAX_TIER = baseRules.tiers.length;
const SEE_TILES = 9;

/** One playthrough of a dungeon. Owns the current floor's World and everything that outlives it. */
export class Run {
  readonly setting: WorldJson;
  readonly dungeon: DungeonJson;
  state: RunState = 'playing';
  floorIndex = -1;
  world!: World;
  plan!: FloorPlan;
  things: Thing[] = [];
  /** Tiles the hero has been near, for the minimap. */
  seen!: Uint8Array;

  /** Base rules with the chosen perks added. */
  readonly rules = { ...baseRules, freeRerolls: 0, waveGold: 0, synergyAll: 0, startPromote: 0 };
  readonly perks: PerkJson[];
  gold = 0;
  squad: Member[] = [];
  loot: LootJson[] = [];
  choices: LootJson[] = [];
  synergies: SynergyState[] = [];
  /** Extra counts bought at shrines, by synergy. */
  boosts: Record<string, number> = {};
  deals: DealJson[] = [];
  /** Danger taken on at shrines; it lasts for the whole run. */
  extraDanger = 0;
  /** Share of the hero's health given away at shrines. */
  heroCut = 0;
  offers: Offer[] = [];
  rerolls = 0;

  /** Index of the tune being played; -1 in worlds without tunes. */
  tune = -1;
  /** Run tick from which the next change of tune is allowed. */
  tuneReadyAt = 0;

  /** Parts carried along and not welded to anything yet. The first one is on offer. */
  hold: PartDef[] = [];

  /** Money on the meter, paid out on driving off. */
  fare = 0;
  /** Where the called cab stops, and the floor tick at which it does. */
  cab: { x: number; y: number; from: number; at: number } | null = null;

  notices: Notice[] = [];
  boss = -1;
  bossGen = 0;
  bossAwake = false;
  waves = 0;
  stats = { ticks: 0, kills: 0, gold: 0, merges: 0, welds: 0, fares: 0 };

  private readonly shopRng: Rng;
  private readonly lootRng: Rng;
  private spawnRng!: Rng;
  private readonly partRng: Rng;
  private partDeck: number[] = [];
  private uid = 1;
  private goldSeen = 0;
  private goldPart = 0;
  private killsSeen = 0;
  private nextWave = 0;
  private endAt = 0;

  constructor(readonly content: Content, readonly seed: string, worldId = worldList[0]!.id, readonly heroId = content.heroes[0]!.id, perkIds: readonly string[] = []) {
    const setting = worldList.find((w) => w.id === worldId);
    if (!setting) throw new Error(`Unknown world "${worldId}"`);
    this.setting = setting;
    if (setting.tunes) this.tune = 0;
    const dungeon = dungeonList.find((d) => d.id === setting.dungeon);
    if (!dungeon) throw new Error(`Unknown dungeon "${setting.dungeon}"`);
    this.dungeon = dungeon;
    this.perks = perkIds.slice(0, baseRules.perkPicks).map((id) => {
      const p = perkList.find((x) => x.id === id);
      if (!p) throw new Error(`Unknown perk "${id}"`);
      return p;
    });
    for (const p of this.perks) for (const [k, v] of Object.entries(p.rules ?? {})) (this.rules as unknown as Record<string, number>)[k]! += v;
    this.gold = this.rules.startGold;
    const root = new Rng(seed);
    this.shopRng = root.fork('shop');
    this.lootRng = root.fork('loot');
    this.partRng = root.fork('parts');
    for (const [unit, n] of Object.entries(this.rules.startSquad)) for (let i = 0; i < n; i++) this.squad.push(this.member(unit));
    for (let i = 0; i < this.rules.startPromote; i++) this.lootRng.pick(this.squad.filter((m) => m.tier === 1)).tier++;
    this.enterFloor(0);
  }

  get floor(): FloorJson { return this.dungeon.floors[this.floorIndex]!; }
  get lastFloor(): boolean { return this.floorIndex === this.dungeon.floors.length - 1; }
  /** 0 on arrival, +1 for every stretch of time spent on this floor. Fractions show progress. */
  get danger(): number { return this.extraDanger + this.world.tick / (this.dungeon.danger.seconds * TICK_RATE); }
  get rerollCost(): number {
    const paid = this.rerolls - this.rules.freeRerolls;
    return paid < 0 ? 0 : this.rules.rerollBase + this.rules.rerollStep * paid;
  }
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
    this.fare += (w.goldDropped - this.goldSeen) * this.fareRate;
    this.collect(w.goldDropped - this.goldSeen);
    this.goldSeen = w.goldDropped;

    for (const d of w.dropped.splice(0)) this.things.push({ kind: 'part', x: d.x, y: d.y, used: false, amount: 0, part: d.part });
    if (w.hero < 0) {
      this.state = 'lost';
      return;
    }
    if (this.boss >= 0) this.watchBoss();
    if (this.endAt && w.tick >= this.endAt) {
      this.cashIn();
      this.state = 'won';
      return;
    }
    if (w.tick - w.lastHitTick[w.hero]! > this.rules.heroRegenDelay * TICK_RATE) {
      w.hp[w.hero] = Math.min(w.maxHp[w.hero]!, w.hp[w.hero]! + this.rules.heroRegenPerSecond / TICK_RATE);
    }
    while (w.reviveRequests > 0) {
      w.reviveRequests--;
      const next = this.squad.filter((m) => m.backAt && !this.onField(m)).sort((a, b) => a.backAt - b.backAt)[0];
      if (next) this.deploy(next, 40);
    }
    this.recover();
    if (this.cab && this.rideAlong()) return;
    this.touchThings();
    if (w.tick % 6 === 0) this.reveal();
    if (w.tick >= this.nextWave && !this.bossAwake && !this.endAt) this.sendWave();
  }

  // ---------------------------------------------------------------- the meter

  /** What a kill adds to the meter, as a share of its gold. Always 0 in worlds without one. */
  get fareRate(): number {
    const { meter } = this.setting;
    return meter ? meter.start + meter.step * Math.floor(this.danger) : 0;
  }
  /** Seconds until the called cab arrives; 0 once it is there, -1 if none was called. */
  get cabWait(): number { return this.cab ? Math.max(0, this.cab.at - this.world.tick) / TICK_RATE : -1; }
  get canCall(): boolean { return !!this.setting.meter && !this.cab && !this.lastFloor && this.state === 'playing'; }

  /** Call the cab to where the hero stands. */
  private callCab(): boolean {
    if (!this.canCall) return false;
    const { arriveSeconds, radius, damage, knockback } = this.setting.meter!;
    const w = this.world;
    const at = w.tick + Math.round(arriveSeconds * TICK_RATE);
    this.cab = { x: w.heroX, y: w.heroY, from: w.tick, at };
    // it does not brake for repo men, and hits as hard as they are tough
    w.hazards.push({ x: w.heroX, y: w.heroY, radius, damage: damage * this.floor.enemyPower * this.setting.enemyPower, knockback, from: w.tick, at, hits: ENEMY, warn: false });
    return true;
  }

  /** Once the cab stands there, whoever touches it is on the next street. */
  private rideAlong(): boolean {
    const { cab, world: w } = this;
    if (w.tick < cab!.at) return false;
    if (w.tick === cab!.at) {
      this.things.push({ kind: 'exit', x: cab!.x, y: cab!.y, used: false, amount: 0 });
      this.notices.push({ kind: 'cab' });
    }
    // a moment to see it land before the door closes
    if (w.tick < cab!.at + 0.7 * TICK_RATE || !this.atExit) return false;
    this.enterFloor(this.floorIndex + 1);
    return true;
  }

  private cashIn(): void {
    const amount = Math.floor(this.fare);
    this.fare = 0;
    if (!amount) return;
    this.earn(amount);
    this.stats.fares += amount;
    this.notices.push({ kind: 'fare', amount });
  }

  // ---------------------------------------------------------------- tunes

  get tunes(): readonly TuneJson[] { return this.setting.tunes?.list ?? []; }

  /** Play another tune. Changes have a short pause between them, so each one is a decision. */
  play(i: number): boolean {
    if (!this.tunes[i] || i === this.tune || this.state !== 'playing' || this.stats.ticks < this.tuneReadyAt) return false;
    this.tune = i;
    this.tuneReadyAt = this.stats.ticks + this.setting.tunes!.switchSeconds * TICK_RATE;
    this.refresh();
    return true;
  }

  // ---------------------------------------------------------------- parts

  /** One of this world's three quick orders (Q, E, F). */
  order(i: number): boolean {
    if (this.tunes.length) return this.play(i);
    const m = this.suggested[i];
    return !!m && this.weld(m.uid);
  }

  freeSlots(m: Member): number { return Math.min(m.tier, PART_SLOTS) - m.parts.length; }

  /** Three different machines for the part on offer: those it suits first, then the strongest. */
  get suggested(): Member[] {
    const part = this.hold[0];
    if (!part) return [];
    const fit = (m: Member) => {
      const i = part.fits.indexOf(this.content.byId.get(m.unit)!.role);
      return m.tier * 2 + (i < 0 ? 0 : 3 - i);
    };
    const out: Member[] = [];
    for (const m of this.squad.filter((x) => this.freeSlots(x) > 0).sort((a, b) => fit(b) - fit(a) || a.uid - b.uid)) {
      if (out.length < 3 && !out.some((o) => o.unit === m.unit && o.tier === m.tier)) out.push(m);
    }
    return out;
  }

  /** Weld the part on offer to a squad member. */
  weld(uid: number): boolean {
    const m = this.squad.find((x) => x.uid === uid);
    const part = this.hold[0];
    if (!m || !part || this.freeSlots(m) <= 0 || this.state === 'won' || this.state === 'lost') return false;
    this.hold.shift();
    m.parts.push(part.index);
    this.stats.welds++;
    if (this.onField(m)) {
      const w = this.world;
      w.weld(m.entity, part.index);
      w.emit(Ev.Merge, w.x[m.entity]!, w.y[m.entity]!, w.radius[m.entity]!, w.def[m.entity]!, ALLY);
    }
    this.notices.push({ kind: 'weld', id: part.id, unit: m.unit });
    return true;
  }

  /** Take all parts off a squad member, to use them elsewhere. */
  strip(uid: number): boolean {
    const m = this.squad.find((x) => x.uid === uid);
    if (!m || !m.parts.length || this.state === 'won' || this.state === 'lost') return false;
    const w = this.world;
    const e = this.onField(m) ? m.entity : -1;
    const at = e >= 0 ? { x: w.x[e]!, y: w.y[e]!, share: w.hp[e]! / w.maxHp[e]! } : null;
    this.reclaim(m);
    if (at) {
      this.withdraw(m);
      this.deploy(m, 40);
      if (m.entity >= 0) {
        w.x[m.entity] = w.px[m.entity] = at.x;
        w.y[m.entity] = w.py[m.entity] = at.y;
        w.hp[m.entity]! *= at.share; // no free repairs
      }
    }
    return true;
  }

  private reclaim(m: Member): void {
    this.hold.push(...m.parts.splice(0).map((i) => this.content.parts[i]!));
  }

  /** Parts come from a shuffled deck, so a run shows many different ones. */
  private nextPart(): number {
    if (!this.partDeck.length) this.partDeck = this.content.parts.map((p) => p.index);
    return this.partDeck.splice(this.partRng.int(this.partDeck.length), 1)[0]!;
  }

  // ---------------------------------------------------------------- shop

  canBuy(i: number): boolean {
    const o = this.offers[i];
    return !!o && !o.sold && this.gold >= o.cost && this.hasRoomFor(o.unit) && this.state !== 'won' && this.state !== 'lost';
  }

  hasRoomFor(unit: string): boolean {
    return this.squad.length < this.rules.squadCap || completesMerge(this.squad, unit, this.rules.copiesToMerge, MAX_TIER);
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
    const copies = this.rules.copiesToMerge ** (m.tier - 1);
    return Math.max(1, Math.floor(this.content.byId.get(m.unit)!.cost * copies * this.rules.sellShare));
  }

  sell(uid: number): boolean {
    const m = this.squad.find((x) => x.uid === uid);
    if (!m || this.squad.length <= 1) return false;
    this.gold += this.sellValue(m);
    this.dismiss(m);
    return true;
  }

  private dismiss(m: Member): void {
    this.reclaim(m);
    this.squad = this.squad.filter((x) => x !== m);
    this.withdraw(m);
    this.refresh();
  }

  /** Recount synergies and rebuild the squad's active effects. Call after any change to squad, loot or boosts. */
  private refresh(announce = true): void {
    const lootEffects = this.loot.flatMap((l) => l.effects);
    const top = lootEffects.reduce((s, e) => s + (e.kind === 'boostTop' ? e.value : 0), 0);
    const before = new Map(this.synergies.map((s) => [s.id, s.level]));
    this.synergies = countSynergies(this.content, this.squad, baseRules.copiesToMerge, this.boosts, this.rules.synergyAll, top);
    if (announce) for (const s of this.synergies) if (s.level > (before.get(s.id) ?? 0)) this.notices.push({ kind: 'synergy', id: s.id, level: s.level });
    const tune = this.tunes[this.tune];
    this.world.leashScale = tune?.leash ?? 1;
    this.world.spacingScale = (tune?.spacing ?? 1) * (this.setting.spacing ?? 1);
    this.world.paceScale = tune?.speed ?? 1;
    this.world.mods = buildMods([...this.perks.flatMap((p) => p.effects ?? []), ...lootEffects, ...(tune?.effects ?? []), ...synergyEffects(this.content, this.synergies)], this.content.defs);
  }

  // ---------------------------------------------------------------- shrines

  canDeal(i: number): boolean {
    const d = this.deals[i];
    if (!d || this.state !== 'shrine') return false;
    const { cost, reward } = d;
    if ((cost.gold ?? 0) > this.gold) return false;
    if (cost.sacrifice && (this.squad.length <= cost.sacrifice || !this.squad.some((m) => m.tier === 1))) return false;
    if (reward.promote && !this.squad.some((m) => m.tier === 1)) return false;
    if (reward.copy && !this.copySource()) return false;
    if (reward.loot && this.loot.length >= this.rules.lootSlots) return false;
    return true;
  }

  /** Take a deal, or pass -1 to walk away. */
  deal(i: number): boolean {
    if (this.state !== 'shrine') return false;
    if (i < 0) {
      this.state = 'playing';
      return true;
    }
    if (!this.canDeal(i)) return false;
    const { id, cost, reward } = this.deals[i]!;
    this.state = 'playing';
    this.gold -= cost.gold ?? 0;
    this.extraDanger += cost.danger ?? 0;
    for (let n = 0; n < (cost.sacrifice ?? 0); n++) this.dismiss(this.lootRng.pick(this.squad.filter((m) => m.tier === 1)));
    for (let n = 0; n < (cost.waves ?? 0); n++) this.sendWave();
    if (cost.heroHealth) {
      this.heroCut += cost.heroHealth;
      this.trimHero(1 - cost.heroHealth);
    }
    if (reward.gold) this.earn(reward.gold);
    if (reward.boost) {
      const best = this.synergies.reduce((a, b) => (b.count > a.count ? b : a));
      this.boosts[best.id] = (this.boosts[best.id] ?? 0) + reward.boost;
      this.refresh();
    }
    for (let n = 0; n < (reward.promote ?? 0); n++) {
      const m = this.lootRng.pick(this.squad.filter((x) => x.tier === 1));
      m.tier++;
      this.withdraw(m);
      this.deploy(m, 40);
      this.settle();
    }
    for (let n = 0; n < (reward.copy ?? 0); n++) {
      const from = this.copySource();
      if (from) this.addMember(from.unit, from.tier);
    }
    this.notices.push({ kind: 'deal', id });
    if (reward.loot) this.offerLoot();
    return true;
  }

  /** The strongest unit below the top tier, if a copy of it would fit. */
  private copySource(): Member | undefined {
    const m = this.squad.filter((x) => x.tier < MAX_TIER).sort((a, b) => b.tier - a.tier)[0];
    if (!m) return undefined;
    const twins = this.squad.filter((x) => x.unit === m.unit && x.tier === m.tier).length;
    return this.squad.length < this.rules.squadCap || twins >= baseRules.copiesToMerge - 1 ? m : undefined;
  }

  private trimHero(factor: number): void {
    const w = this.world;
    if (w.hero < 0) return;
    w.maxHp[w.hero]! *= factor;
    w.hp[w.hero] = Math.min(w.hp[w.hero]!, w.maxHp[w.hero]!);
  }

  private offerLoot(): void {
    const pool = this.content.loot.filter((l) => !this.loot.includes(l));
    this.choices = [];
    while (this.choices.length < this.rules.lootChoices && pool.length) this.choices.push(pool.splice(this.lootRng.int(pool.length), 1)[0]!);
    if (this.choices.length) this.state = 'choosing';
  }

  // ---------------------------------------------------------------- loot

  /** Take one of the offered items, or pass -1 to take gold instead. */
  chooseLoot(i: number): void {
    if (this.state !== 'choosing') return;
    const item = this.choices[i];
    if (item) this.equip(item);
    else this.earn(this.rules.lootSkipGold);
    this.choices = [];
    this.state = 'playing';
  }

  equip(item: LootJson): void {
    if (this.loot.length >= this.rules.lootSlots) this.loot.shift();
    this.loot.push(item);
    this.refresh();
  }

  // ---------------------------------------------------------------- floors

  /** Through the exit, or, where there is a meter, call the cab from anywhere. */
  leave(): boolean {
    if (this.setting.meter) return this.callCab();
    if (this.state !== 'playing' || !this.atExit) return false;
    this.enterFloor(this.floorIndex + 1);
    return true;
  }

  private enterFloor(index: number): void {
    this.cashIn();
    this.cab = null;
    this.floorIndex = index;
    const rng = new Rng(`${this.seed}/floor${index}`);
    this.spawnRng = rng.fork('spawns');
    this.plan = generateFloor(this.dungeon.layout, this.floor.rooms, rng.fork('map'));
    const { map, start } = this.plan;
    const w = new World(this.content, map, rng.fork('combat'), this.heroId, start.x, start.y);
    this.world = w;
    w.maxRisen = this.rules.maxRisen;
    w.shieldPulseTicks = this.rules.shieldPulseSeconds * TICK_RATE;
    this.refresh(false);
    this.trimHero(1 - this.heroCut);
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
    for (let i = 0; i < f.shrines && rest.length; i++) {
      const r = rest.splice(this.spawnRng.int(rest.length), 1)[0]!;
      this.things.push({ kind: 'shrine', x: r.x, y: r.y, used: false, amount: 0 });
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
        for (const id of this.setting.salvage?.bossParts ?? []) this.world.weld(this.boss, this.content.parts.find((p) => p.id === id)!.index);
        continue;
      }
      const budget = f.roomBudget * (0.8 + 0.12 * r.depth) * (chestRooms.includes(r) ? 1.35 : 1);
      this.spendBudget(budget, r, r.index, f.enemyPower, 1);
    }
    const { salvage } = this.setting;
    if (salvage) {
      const free = rooms.filter((r) => r !== start && !(r === exit && this.lastFloor));
      for (let i = 0; i < (salvage.perFloor[this.floorIndex] ?? 0) && free.length; i++) {
        const r = free.splice(this.partRng.int(free.length), 1)[0]!;
        const def = this.content.byId.get(salvage.carrier)!;
        const [x, y] = this.spotIn(r, def.radius);
        const e = this.placeEnemy(def, x, y, r.index, f.enemyPower * salvage.power, 1);
        if (e >= 0) this.world.weld(e, this.nextPart());
      }
    }
    if (!this.lastFloor && !this.setting.meter) this.things.push({ kind: 'exit', x: exit.x, y: exit.y, used: false, amount: 0 });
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
    power *= this.setting.enemyPower;
    this.world.scale(e, 1, power, power);
    this.world.gold[e]! *= goldShare;
    if (pack >= 0) this.world.sleep(e, pack);
    return e;
  }

  private sendWave(): void {
    const { danger } = this.dungeon;
    const w = this.world;
    const every = Math.max(danger.waveMin ?? 0, danger.waveEvery - (danger.waveSooner ?? 0) * (this.waves + 1));
    this.nextWave = w.tick + Math.round(every * TICK_RATE);
    const far = this.plan.rooms.filter((r) => w.flow.distanceAt(r.x, r.y) > 16);
    if (!far.length || w.enemyCount > 250) return;
    const room = this.spawnRng.pick(far);
    const budget = (danger.waveBudget + danger.waveBudgetStep * (this.waves + this.extraDanger)) * (1 + this.floorIndex * 0.6);
    this.waves++;
    this.spendBudget(budget, room, -1, this.floor.enemyPower * (1 + danger.statStep * this.danger), danger.waveGold * (1 + this.rules.waveGold));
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

  addMember(unit: string, tier = 1): void {
    const m = this.member(unit);
    m.tier = tier;
    this.squad.push(m);
    this.deploy(m, 40);
    this.settle();
  }

  /** Carry out any merges that are due, then update synergies. */
  private settle(): void {
    const { squad, merged } = mergeSquad(this.squad, this.rules.copiesToMerge, MAX_TIER);
    this.squad = squad;
    for (const { into, used } of merged) {
      // the new body keeps every part that fits; the array is shared with the old body on purpose
      for (const u of used) into.parts.push(...u.parts.splice(0));
      this.hold.push(...into.parts.splice(Math.min(into.tier, PART_SLOTS)).map((i) => this.content.parts[i]!));
      for (const u of used) this.withdraw(u);
      this.withdraw(into); // the old, weaker body
      if (!squad.includes(into)) continue; // merged again straight away
      this.deploy(into, 40);
      const e = into.entity;
      if (e >= 0) this.world.emit(Ev.Merge, this.world.x[e]!, this.world.y[e]!, this.world.radius[e]!, this.world.def[e]!, ALLY);
      this.stats.merges++;
      this.notices.push({ kind: 'merge', unit: into.unit, tier: into.tier });
    }
    this.refresh();
  }

  private member(unit: string): Member {
    return { uid: this.uid++, unit, tier: 1, entity: -1, gen: 0, backAt: 0, parts: [] };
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
    const t = this.rules.tiers[m.tier - 1]!;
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
    for (const p of m.parts) w.weld(e, p);
    w.emit(Ev.Summon, x, y, w.radius[e]!, def.index, ALLY);
  }

  /** Fallen members come back on their own after a while. */
  private recover(): void {
    let waiting = 0;
    for (const m of this.squad) {
      if (this.onField(m)) continue;
      waiting++;
      if (!m.backAt) m.backAt = this.world.tick + this.rules.recoverSeconds * TICK_RATE;
      else m.backAt -= (this.tunes[this.tune]?.recover ?? 1) - 1;
      if (this.world.tick >= m.backAt) this.deploy(m, 40);
    }
    this.world.fallen = waiting;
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
      } else if (t.kind === 'part') {
        const part = this.content.parts[t.part!]!;
        this.hold.push(part);
        this.notices.push({ kind: 'part', id: part.id });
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
      } else if (t.kind === 'shrine') {
        const pool = dealList.slice();
        this.deals = [];
        while (this.deals.length < this.rules.shrineChoices && pool.length) this.deals.push(pool.splice(this.lootRng.int(pool.length), 1)[0]!);
        this.state = 'shrine';
        return;
      } else {
        this.offerLoot();
        return;
      }
    }
  }

  private forSale(): UnitDef[] { return this.content.units.filter((u) => u.cost > 0); }

  private stock(): void {
    const pool = this.forSale();
    this.offers = Array.from({ length: this.rules.shopSlots }, () => {
      // units you already own turn up more often, so a plan can come together
      const weight = (d: UnitDef) => (this.squad.some((m) => m.unit === d.id && m.tier < MAX_TIER) ? this.rules.ownedWeight : 1);
      let roll = this.shopRng.next() * pool.reduce((s, d) => s + weight(d), 0);
      const u = pool.find((d) => (roll -= weight(d)) < 0) ?? pool[0]!;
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
