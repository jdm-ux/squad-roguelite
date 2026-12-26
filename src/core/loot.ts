import type { Role } from './content';

/**
 * Loot effects. An item is JSON: one or more effects with a role filter and numbers.
 * New items that reuse these kinds need no code.
 */
export type EffectJson =
  | { kind: 'extraShots'; role: Role; value: number }
  | { kind: 'pierce'; role: Role; value: number }
  | { kind: 'lifesteal'; role: Role; value: number }
  | { kind: 'thorns'; role: Role; value: number }
  | { kind: 'haste'; role: Role; value: number }
  | { kind: 'power'; role: Role; value: number }
  /** Fallen minions burst for a share of their max health. */
  | { kind: 'deathBlast'; value: number; radius: number }
  /** Slain enemies burst for a share of their max health, hurting other enemies. */
  | { kind: 'corpseBlast'; value: number; radius: number }
  | { kind: 'extraSummons'; value: number }
  /** Healing also damages the nearest enemy to the healed unit, by this share. */
  | { kind: 'healStrike'; value: number }
  /** The hero's shots mark enemies: they take this much more damage for a while. */
  | { kind: 'heroMark'; value: number; seconds: number }
  /** With at most `max` minions: this much more damage dealt and this much less taken. */
  | { kind: 'smallSquad'; max: number; value: number };

export interface LootJson { id: string; effects: EffectJson[] }

const FIELDS: Record<EffectJson['kind'], string[]> = {
  extraShots: ['value'], pierce: ['value'], lifesteal: ['value'], thorns: ['value'], haste: ['value'], power: ['value'],
  deathBlast: ['value', 'radius'], corpseBlast: ['value', 'radius'], extraSummons: ['value'], healStrike: ['value'],
  heroMark: ['value', 'seconds'], smallSquad: ['max', 'value'],
};
const BY_ROLE = ['extraShots', 'pierce', 'lifesteal', 'thorns', 'haste', 'power'];
const ROLE_NAMES = ['hero', 'tank', 'melee', 'ranged', 'support', 'summoner'];

export function validateLoot(items: LootJson[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) errors.push(`loot ${item.id}: duplicate id`);
    ids.add(item.id);
    if (!item.effects?.length) errors.push(`loot ${item.id}: needs at least one effect`);
    for (const e of item.effects ?? []) {
      const fields = FIELDS[e.kind];
      if (!fields) {
        errors.push(`loot ${item.id}: unknown effect "${e.kind}"`);
        continue;
      }
      for (const f of fields) {
        const v = (e as unknown as Record<string, unknown>)[f];
        if (typeof v !== 'number' || !(v > 0)) errors.push(`loot ${item.id}: "${f}" must be a positive number`);
      }
      if (BY_ROLE.includes(e.kind) && !ROLE_NAMES.includes((e as { role: string }).role)) errors.push(`loot ${item.id}: unknown role`);
    }
  }
  return errors;
}

type PerRole = Record<Role, number>;
const perRole = (v: number): PerRole => ({ hero: v, tank: v, melee: v, ranged: v, support: v, summoner: v });

/** The sum of all equipped loot, in the shape the battle reads. Applies to the player's side only. */
export interface Mods {
  extraShots: PerRole;
  pierce: PerRole;
  lifesteal: PerRole;
  thorns: PerRole;
  haste: PerRole;
  power: PerRole;
  deathBlast: number;
  deathBlastRadius: number;
  corpseBlast: number;
  corpseBlastRadius: number;
  extraSummons: number;
  healStrike: number;
  heroMark: number;
  heroMarkSeconds: number;
  smallSquadMax: number;
  smallSquad: number;
}

export function buildMods(items: readonly LootJson[]): Mods {
  const m: Mods = {
    extraShots: perRole(0), pierce: perRole(0), lifesteal: perRole(0), thorns: perRole(0), haste: perRole(1), power: perRole(1),
    deathBlast: 0, deathBlastRadius: 0, corpseBlast: 0, corpseBlastRadius: 0, extraSummons: 0, healStrike: 0,
    heroMark: 0, heroMarkSeconds: 0, smallSquadMax: 0, smallSquad: 0,
  };
  for (const item of items) {
    for (const e of item.effects) {
      switch (e.kind) {
        case 'extraShots': case 'pierce': case 'lifesteal': case 'thorns': case 'haste': case 'power':
          m[e.kind][e.role] += e.value;
          break;
        case 'deathBlast': m.deathBlast += e.value; m.deathBlastRadius = Math.max(m.deathBlastRadius, e.radius); break;
        case 'corpseBlast': m.corpseBlast += e.value; m.corpseBlastRadius = Math.max(m.corpseBlastRadius, e.radius); break;
        case 'extraSummons': m.extraSummons += e.value; break;
        case 'healStrike': m.healStrike += e.value; break;
        case 'heroMark': m.heroMark += e.value; m.heroMarkSeconds = Math.max(m.heroMarkSeconds, e.seconds); break;
        case 'smallSquad': m.smallSquad += e.value; m.smallSquadMax = Math.max(m.smallSquadMax, e.max); break;
      }
    }
  }
  return m;
}
