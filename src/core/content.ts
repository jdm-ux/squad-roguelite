import heroes from '../content/heroes.json';
import units from '../content/units.json';
import enemies from '../content/enemies.json';
import { MAX_ACTIONS, MAX_RADIUS, TICK_RATE } from './constants';

export type Role = 'hero' | 'tank' | 'melee' | 'ranged' | 'support' | 'summoner';
export const ROLES: readonly Role[] = ['hero', 'tank', 'melee', 'ranged', 'support', 'summoner'];

export type ActionJson =
  | { kind: 'melee'; damage: number; range: number; cooldown: number; knockback?: number }
  | { kind: 'projectile'; damage: number; range: number; cooldown: number; speed: number; radius: number; knockback?: number }
  | { kind: 'nova'; damage: number; radius: number; cooldown: number; minTargets: number; knockback?: number }
  | { kind: 'heal'; amount: number; range: number; cooldown: number }
  | { kind: 'taunt'; radius: number; duration: number; cooldown: number }
  | { kind: 'summon'; unit: string; count: number; max: number; cooldown: number };

export interface UnitJson {
  id: string;
  role: Role;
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
  actions: ActionJson[];
}

export const Act = { Melee: 0, Projectile: 1, Nova: 2, Heal: 3, Taunt: 4, Summon: 5 } as const;
export type ActKind = (typeof Act)[keyof typeof Act];
const KIND: Record<ActionJson['kind'], ActKind> = {
  melee: Act.Melee, projectile: Act.Projectile, nova: Act.Nova, heal: Act.Heal, taunt: Act.Taunt, summon: Act.Summon,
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
  summon: number;
  count: number;
  max: number;
}

export interface UnitDef {
  index: number;
  id: string;
  role: Role;
  hp: number;
  speed: number;
  radius: number;
  mass: number;
  threat: number;
  lifetime: number;
  summonOnly: boolean;
  /** Walks toward targets. Support and summoner units hold formation instead. */
  chases: boolean;
  /** Edge-to-edge distance it wants to its target. */
  engageRange: number;
  /** Formation order: low numbers stand closest to the hero. */
  rank: number;
  actions: Action[];
}

export interface Content {
  defs: UnitDef[];
  byId: Map<string, UnitDef>;
  heroes: UnitDef[];
  units: UnitDef[];
  enemies: UnitDef[];
}

export interface ContentJson {
  heroes: UnitJson[];
  units: UnitJson[];
  enemies: UnitJson[];
}

const RANK: Record<Role, number> = { hero: 0, support: 1, summoner: 2, ranged: 3, melee: 4, tank: 5 };

const ACTION_FIELDS: Record<ActionJson['kind'], string[]> = {
  melee: ['damage', 'range', 'cooldown'],
  projectile: ['damage', 'range', 'cooldown', 'speed', 'radius'],
  nova: ['damage', 'radius', 'cooldown', 'minTargets'],
  heal: ['amount', 'range', 'cooldown'],
  taunt: ['radius', 'duration', 'cooldown'],
  summon: ['count', 'max', 'cooldown'],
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
  for (const u of all) {
    const where = u.id || '(missing id)';
    if (!u.id) errors.push('an entry has no id');
    if (ids.has(u.id)) errors.push(`${where}: duplicate id`);
    ids.add(u.id);
    if (!ROLES.includes(u.role)) errors.push(`${where}: unknown role "${u.role}"`);
    for (const f of ['hp', 'speed', 'radius', 'mass']) positive(where, u, f);
    for (const f of ['threat', 'lifetime'] as const) if (u[f] !== undefined) positive(where, u, f);
    if (u.radius > MAX_RADIUS) errors.push(`${where}: radius may not exceed ${MAX_RADIUS}`);
    if (!Array.isArray(u.actions) || u.actions.length > MAX_ACTIONS) {
      errors.push(`${where}: needs an "actions" list of at most ${MAX_ACTIONS}`);
      continue;
    }
    u.actions.forEach((a, i) => {
      const at = `${where}.actions[${i}]`;
      const fields = ACTION_FIELDS[a.kind];
      if (!fields) return void errors.push(`${at}: unknown kind "${a.kind}"`);
      for (const f of fields) positive(at, a, f);
      if (a.kind === 'summon' && !all.some((o) => o.id === a.unit)) errors.push(`${at}: unknown unit "${a.unit}"`);
    });
  }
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
      duration: ticks(get('duration')),
      minTargets: get('minTargets', 1),
      summon: a.kind === 'summon' ? indexOf(a.unit) : -1,
      count: get('count'),
      max: get('max'),
    };
  };

  const defs = all.map((u, index): UnitDef => {
    const actions = u.actions.map(compileAction);
    const strike = actions.find((a) => a.kind === Act.Melee || a.kind === Act.Projectile);
    return {
      index,
      id: u.id,
      role: u.role,
      hp: u.hp,
      speed: u.speed,
      radius: u.radius,
      mass: u.mass,
      threat: u.threat ?? 1,
      lifetime: u.lifetime ? ticks(u.lifetime) : 0,
      summonOnly: u.summonOnly ?? false,
      chases: !!strike && (u.role === 'tank' || u.role === 'melee' || u.role === 'ranged'),
      engageRange: strike?.range ?? 0,
      rank: RANK[u.role],
      actions,
    };
  });
  const byId = new Map(defs.map((d) => [d.id, d]));
  const group = (list: UnitJson[]) => list.map((u) => byId.get(u.id)!);
  return { defs, byId, heroes: group(json.heroes), units: group(json.units), enemies: group(json.enemies) };
}

export const contentJson = { heroes, units, enemies } as unknown as ContentJson;

export function loadContent(): Content {
  return compileContent(contentJson);
}
