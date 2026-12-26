import heroes from '../content/heroes.json';
import units from '../content/units.json';
import enemies from '../content/enemies.json';
import loot from '../content/loot.json';
import parts from '../content/parts.json';
import synergies from '../content/synergies.json';
import { validateEffects, validateLoot, type LootJson, type SynergyJson } from './loot';
import { MAX_ACTIONS, MAX_RADIUS, TICK_RATE } from './constants';

export type Role = 'hero' | 'tank' | 'melee' | 'ranged' | 'support' | 'summoner';
export const ROLES: readonly Role[] = ['hero', 'tank', 'melee', 'ranged', 'support', 'summoner'];

/** Extras any strike may carry: seconds of slow, stun, or burning ground left behind. */
export interface StrikeExtras { slow?: number; stun?: number; ground?: number }

export type ActionJson = StrikeExtras & (
  | { kind: 'melee'; damage: number; range: number; cooldown: number; knockback?: number }
  | { kind: 'projectile'; damage: number; range: number; cooldown: number; speed: number; radius: number; knockback?: number; splash?: number; pierce?: number }
  | { kind: 'nova'; damage: number; radius: number; cooldown: number; minTargets: number; knockback?: number }
  | { kind: 'heal'; amount: number; range: number; cooldown: number }
  | { kind: 'taunt'; radius: number; duration: number; cooldown: number }
  /** Marks the ground under a target, then hits everything still inside after `windup`. */
  | { kind: 'slam'; damage: number; range: number; radius: number; windup: number; cooldown: number; knockback?: number }
  /** A ring of shots in all directions. */
  | { kind: 'volley'; damage: number; range: number; count: number; speed: number; radius: number; cooldown: number }
  | { kind: 'summon'; unit: string; count: number; max: number; cooldown: number }
  /** Nearby allies ignore the next `amount` of damage. */
  | { kind: 'shield'; amount: number; radius: number; duration: number; cooldown: number }
  /** Jump to the farthest visible enemy in range and hit everything around it. */
  | { kind: 'leap'; damage: number; range: number; radius: number; cooldown: number }
  /** Bring the longest-fallen squad member back at once. */
  | { kind: 'revive'; cooldown: number }
  /** Pull the farthest visible opponent in range close. Never the hero, never a boss. */
  | { kind: 'grab'; damage: number; range: number; cooldown: number }
  /** Lightning that hits the target and jumps on, `count` victims in all. */
  | { kind: 'arc'; damage: number; range: number; count: number; cooldown: number });

/** Something torn off a big machine and welded to another. The bearer's strength and bonuses apply to its actions. */
export interface PartJson {
  id: string;
  /** Jobs it suits best; only used to suggest a machine. */
  fits: Role[];
  /** Share of extra health, damage ignored, and extra speed of all the bearer's actions. */
  hp?: number; armor?: number; haste?: number;
  actions: ActionJson[];
}

export interface UnitJson {
  id: string;
  role: Role;
  /** Synergy groups: one class, any number of tags. */
  class?: string;
  tags?: string[];
  hp: number;
  speed: number;
  radius: number;
  mass: number;
  /** Higher makes opponents prefer this target. Default 1. */
  threat?: number;
  /** Seconds before it vanishes; omitted means permanent. */
  lifetime?: number;
  /** Never offered for sale or spawned directly. */
  summonOnly?: boolean;
  /** Shop price in gold (units). */
  cost?: number;
  /** Gold dropped on death (enemies); fractions add up. */
  gold?: number;
  /** What one costs when a dungeon spends its enemy budget. */
  budget?: number;
  boss?: boolean;
  /** Below this share of health, abilities recharge `haste` times as fast. */
  enrage?: { below: number; haste: number };
  actions: ActionJson[];
  /** Replaces `actions` at the top tier. */
  top?: ActionJson[];
}

export const Act = { Melee: 0, Projectile: 1, Nova: 2, Heal: 3, Taunt: 4, Summon: 5, Slam: 6, Volley: 7, Shield: 8, Leap: 9, Revive: 10, Grab: 11, Arc: 12 } as const;
export type ActKind = (typeof Act)[keyof typeof Act];
const KIND: Record<ActionJson['kind'], ActKind> = {
  melee: Act.Melee, projectile: Act.Projectile, nova: Act.Nova, heal: Act.Heal, taunt: Act.Taunt, summon: Act.Summon,
  slam: Act.Slam, volley: Act.Volley, shield: Act.Shield, leap: Act.Leap, revive: Act.Revive, grab: Act.Grab, arc: Act.Arc,
};

/** Flat action record: every field always present so the hot loop stays monomorphic. */
export interface Action {
  kind: ActKind;
  power: number;
  range: number;
  cooldown: number;
  knockback: number;
  speed: number;
  radius: number;
  duration: number;
  minTargets: number;
  splash: number;
  pierce: number;
  slow: number;
  stun: number;
  ground: number;
  summon: number;
  count: number;
  max: number;
}

export interface UnitDef {
  index: number;
  id: string;
  role: Role;
  /** Class and tags together. */
  groups: string[];
  hp: number;
  speed: number;
  radius: number;
  mass: number;
  threat: number;
  lifetime: number;
  summonOnly: boolean;
  cost: number;
  gold: number;
  budget: number;
  boss: boolean;
  enrageBelow: number;
  enrageHaste: number;
  /** Walks toward targets. Support and summoner units hold formation instead. */
  chases: boolean;
  /** Edge-to-edge distance it wants to its target. */
  engageRange: number;
  topEngageRange: number;
  /** Formation order: low numbers stand closest to the hero. */
  rank: number;
  actions: Action[];
  topActions: Action[];
}

export interface PartDef { index: number; id: string; fits: Role[]; hp: number; armor: number; haste: number; actions: Action[] }

export interface Content {
  defs: UnitDef[];
  byId: Map<string, UnitDef>;
  synergies: SynergyJson[];
  loot: LootJson[];
  parts: PartDef[];
  heroes: UnitDef[];
  units: UnitDef[];
  enemies: UnitDef[];
}

export interface ContentJson {
  heroes: UnitJson[];
  units: UnitJson[];
  enemies: UnitJson[];
  loot: LootJson[];
  synergies: SynergyJson[];
  parts: PartJson[];
}

const RANK: Record<Role, number> = { hero: 0, support: 1, summoner: 2, ranged: 3, melee: 4, tank: 5 };

const ACTION_FIELDS: Record<ActionJson['kind'], string[]> = {
  melee: ['damage', 'range', 'cooldown'],
  projectile: ['damage', 'range', 'cooldown', 'speed', 'radius'],
  nova: ['damage', 'radius', 'cooldown', 'minTargets'],
  heal: ['amount', 'range', 'cooldown'],
  taunt: ['radius', 'duration', 'cooldown'],
  summon: ['count', 'max', 'cooldown'],
  slam: ['damage', 'range', 'radius', 'windup', 'cooldown'],
  volley: ['damage', 'range', 'count', 'speed', 'radius', 'cooldown'],
  shield: ['amount', 'radius', 'duration', 'cooldown'],
  leap: ['damage', 'range', 'radius', 'cooldown'],
  revive: ['cooldown'],
  grab: ['damage', 'range', 'cooldown'],
  arc: ['damage', 'range', 'count', 'cooldown'],
};

/** Returns readable problems; empty when the content is usable. */
export function validateContent(json: ContentJson): string[] {
  const errors: string[] = [];
  const all = [...json.heroes, ...json.units, ...json.enemies];
  const ids = new Set<string>();
  const positive = (where: string, obj: object, field: string) => {
    const v = (obj as Record<string, unknown>)[field];
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) errors.push(`${where}: "${field}" must be a positive number`);
  };
  const checkActions = (where: string, list: ActionJson[]) => list.forEach((a, i) => {
    const at = `${where}.actions[${i}]`;
    const fields = ACTION_FIELDS[a.kind];
    if (!fields) return void errors.push(`${at}: unknown kind "${a.kind}"`);
    for (const f of fields) positive(at, a, f);
    if (a.kind === 'summon' && !all.some((o) => o.id === a.unit)) errors.push(`${at}: unknown unit "${a.unit}"`);
  });
  for (const u of all) {
    const where = u.id || '(missing id)';
    if (!u.id) errors.push('an entry has no id');
    if (ids.has(u.id)) errors.push(`${where}: duplicate id`);
    ids.add(u.id);
    if (!ROLES.includes(u.role)) errors.push(`${where}: unknown role "${u.role}"`);
    for (const f of ['hp', 'speed', 'radius', 'mass']) positive(where, u, f);
    for (const f of ['threat', 'lifetime', 'cost', 'gold', 'budget'] as const) if (u[f] !== undefined) positive(where, u, f);
    if (u.radius > MAX_RADIUS) errors.push(`${where}: radius may not exceed ${MAX_RADIUS}`);
    if (!Array.isArray(u.actions) || u.actions.length > MAX_ACTIONS) {
      errors.push(`${where}: needs an "actions" list of at most ${MAX_ACTIONS}`);
      continue;
    }
    if (u.top && u.top.length > MAX_ACTIONS) errors.push(`${where}: at most ${MAX_ACTIONS} top actions`);
    for (const g of [u.class, ...(u.tags ?? [])]) if (g && !json.synergies.some((s) => s.id === g)) errors.push(`${where}: no synergy called "${g}"`);
    checkActions(where, [...u.actions, ...(u.top ?? [])]);
  }
  for (const p of json.parts) {
    const where = `part ${p.id}`;
    if (ids.has(p.id)) errors.push(`${where}: duplicate id`);
    ids.add(p.id);
    for (const f of ['hp', 'armor', 'haste'] as const) if (p[f] !== undefined) positive(where, p, f);
    if (!p.actions.length && !p.hp && !p.armor && !p.haste) errors.push(`${where}: does nothing`);
    if (p.actions.length > 1) errors.push(`${where}: at most 1 action`);
    if (!p.fits.length || p.fits.some((r) => !ROLES.includes(r))) errors.push(`${where}: "fits" needs known roles`);
    checkActions(where, p.actions);
  }
  errors.push(...validateLoot(json.loot, all));
  for (const s of json.synergies) for (const l of s.levels) errors.push(...validateEffects(`synergy ${s.id}`, l.effects, all));
  return errors;
}

export function compileContent(json: ContentJson): Content {
  const errors = validateContent(json);
  if (errors.length) throw new Error(`Content problems:\n- ${errors.join('\n- ')}`);
  const all = [...json.heroes, ...json.units, ...json.enemies];
  const indexOf = (id: string) => all.findIndex((u) => u.id === id);
  const ticks = (s: number) => Math.max(1, Math.round(s * TICK_RATE));

  const compileAction = (a: ActionJson): Action => {
    const get = (f: string, fallback = 0) => ((a as unknown as Record<string, number>)[f] ?? fallback);
    return {
      kind: KIND[a.kind],
      power: get('damage', get('amount')),
      range: get('range', get('radius')),
      cooldown: ticks(a.cooldown),
      knockback: get('knockback'),
      speed: get('speed'),
      radius: get('radius'),
      duration: ticks(get('duration', get('windup'))),
      minTargets: get('minTargets', 1),
      splash: get('splash'),
      pierce: get('pierce'),
      slow: Math.round(get('slow') * TICK_RATE),
      stun: Math.round(get('stun') * TICK_RATE),
      ground: Math.round(get('ground') * TICK_RATE),
      summon: a.kind === 'summon' ? indexOf(a.unit) : -1,
      count: get('count'),
      max: get('max'),
    };
  };

  const defs = all.map((u, index): UnitDef => {
    const actions = u.actions.map(compileAction);
    const topActions = (u.top ?? u.actions).map(compileAction);
    const isStrike = (a: Action) => a.kind === Act.Melee || a.kind === Act.Projectile;
    const strike = actions.find(isStrike);
    return {
      index,
      id: u.id,
      role: u.role,
      groups: [...(u.class ? [u.class] : []), ...(u.tags ?? [])],
      hp: u.hp,
      speed: u.speed,
      radius: u.radius,
      mass: u.mass,
      threat: u.threat ?? 1,
      lifetime: u.lifetime ? ticks(u.lifetime) : 0,
      summonOnly: u.summonOnly ?? false,
      cost: u.cost ?? 0,
      gold: u.gold ?? 0,
      budget: u.budget ?? 0,
      boss: u.boss ?? false,
      enrageBelow: u.enrage?.below ?? 0,
      enrageHaste: u.enrage?.haste ?? 1,
      chases: !!strike && (u.role === 'tank' || u.role === 'melee' || u.role === 'ranged'),
      engageRange: strike?.range ?? 0,
      topEngageRange: topActions.find(isStrike)?.range ?? 0,
      rank: RANK[u.role],
      actions,
      topActions,
    };
  });
  const byId = new Map(defs.map((d) => [d.id, d]));
  const group = (list: UnitJson[]) => list.map((u) => byId.get(u.id)!);
  const partDefs = json.parts.map((p, index): PartDef => ({ index, id: p.id, fits: p.fits, hp: p.hp ?? 0, armor: p.armor ?? 0, haste: p.haste ?? 0, actions: p.actions.map(compileAction) }));
  return { defs, byId, loot: json.loot, parts: partDefs, synergies: json.synergies, heroes: group(json.heroes), units: group(json.units), enemies: group(json.enemies) };
}

export const contentJson = { heroes, units, enemies, loot, synergies, parts } as unknown as ContentJson;

export function loadContent(): Content {
  return compileContent(contentJson);
}
