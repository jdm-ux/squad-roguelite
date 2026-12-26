import type { UnitDef } from './content';

/**
 * Effects are data shared by loot, perks and synergies. `who` picks the units: a role, a class,
 * a tag, a unit id, "hero", or "all" (every minion). New content reusing these kinds needs no code.
 */
export type UnitEffectKind =
  | 'extraShots' | 'pierce' | 'lifesteal' | 'thorns' | 'haste' | 'power'
  /** Share of damage ignored; negative means taking more. */
  | 'armor'
  /** Chance to avoid a hit entirely. */
  | 'dodge'
  /** Hits also burn for this share of their damage. */
  | 'burn'
  /** Every few seconds, gain a shield worth this share of max health. */
  | 'shieldPulse';

export type EffectJson =
  | { kind: UnitEffectKind; who: string; value: number }
  /** Fallen minions burst for a share of their max health. */
  | { kind: 'deathBlast'; value: number; radius: number }
  /** Slain enemies burst for a share of their max health, hurting other enemies. */
  | { kind: 'corpseBlast'; value: number; radius: number }
  | { kind: 'extraSummons'; value: number }
  /** Summons last this much longer (1 = twice as long). */
  | { kind: 'summonLife'; value: number }
  /** Healing also damages the nearest enemy to the healed unit, by this share. */
  | { kind: 'healStrike'; value: number }
  /** The hero's shots mark enemies: they take this much more damage for a while. */
  | { kind: 'heroMark'; value: number; seconds: number }
  /** With at most `max` minions: this much more damage dealt and this much less taken. */
  | { kind: 'smallSquad'; max: number; value: number }
  /** Burning enemies set others alight within this radius when they die. */
  | { kind: 'burnSpread'; value: number }
  /** Slain enemies may rise as wisps on your side: chance, and how strong they are. */
  | { kind: 'rise'; value: number; power: number }
  /** Adds to the count of your largest synergy. Read by the run, not the battle. */
  | { kind: 'boostTop'; value: number };

export interface LootJson { id: string; effects: EffectJson[] }
export interface SynergyJson { id: string; levels: { at: number; effects: EffectJson[] }[] }

const PER_UNIT: readonly string[] = ['extraShots', 'pierce', 'lifesteal', 'thorns', 'haste', 'power', 'armor', 'dodge', 'burn', 'shieldPulse'] satisfies UnitEffectKind[];
/** These may also be negative, as a drawback. */
const SIGNED: readonly string[] = ['armor', 'haste', 'power'];
const FIELDS: Record<string, string[]> = {
  deathBlast: ['value', 'radius'], corpseBlast: ['value', 'radius'], extraSummons: ['value'], summonLife: ['value'], healStrike: ['value'],
  heroMark: ['value', 'seconds'], smallSquad: ['max', 'value'], burnSpread: ['value'], rise: ['value', 'power'], boostTop: ['value'],
};

interface Groupable { id: string; role: string; class?: string; tags?: string[] }

export function validateEffects(where: string, effects: EffectJson[] | undefined, units: Groupable[]): string[] {
  const errors: string[] = [];
  if (!effects?.length) errors.push(`${where}: needs at least one effect`);
  for (const e of effects ?? []) {
    const perUnit = PER_UNIT.includes(e.kind);
    const fields = perUnit ? ['value'] : FIELDS[e.kind];
    if (!fields) {
      errors.push(`${where}: unknown effect "${e.kind}"`);
      continue;
    }
    for (const f of fields) {
      const v = (e as unknown as Record<string, unknown>)[f];
      if (typeof v !== 'number' || (!(v > 0) && !SIGNED.includes(e.kind))) errors.push(`${where}: "${f}" must be a ${SIGNED.includes(e.kind) ? '' : 'positive '}number`);
    }
    if (perUnit) {
      const { who } = e as { who: string };
      if (who !== 'all' && !units.some((u) => u.id === who || u.role === who || u.class === who || u.tags?.includes(who))) errors.push(`${where}: nobody matches "${who}"`);
    }
  }
  return errors;
}

export function validateLoot(items: LootJson[], units: Groupable[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) errors.push(`loot ${item.id}: duplicate id`);
    ids.add(item.id);
    errors.push(...validateEffects(`loot ${item.id}`, item.effects, units));
  }
  return errors;
}

export type UnitMods = Record<UnitEffectKind, number>;

/** The sum of all active effects, in the shape the battle reads. Applies to the player's side only. */
export interface Mods {
  /** One entry per unit definition, same index as content.defs. */
  of: UnitMods[];
  deathBlast: number;
  deathBlastRadius: number;
  corpseBlast: number;
  corpseBlastRadius: number;
  extraSummons: number;
  summonLife: number;
  healStrike: number;
  heroMark: number;
  heroMarkSeconds: number;
  smallSquadMax: number;
  smallSquad: number;
  burnSpread: number;
  rise: number;
  risePower: number;
}

export function buildMods(effects: readonly EffectJson[], defs: readonly UnitDef[]): Mods {
  const m: Mods = {
    of: defs.map(() => ({ extraShots: 0, pierce: 0, lifesteal: 0, thorns: 0, haste: 1, power: 1, armor: 0, dodge: 0, burn: 0, shieldPulse: 0 })),
    deathBlast: 0, deathBlastRadius: 0, corpseBlast: 0, corpseBlastRadius: 0, extraSummons: 0, summonLife: 0, healStrike: 0,
    heroMark: 0, heroMarkSeconds: 0, smallSquadMax: 0, smallSquad: 0, burnSpread: 0, rise: 0, risePower: 1,
  };
  for (const e of effects) {
    switch (e.kind) {
      case 'deathBlast': m.deathBlast += e.value; m.deathBlastRadius = Math.max(m.deathBlastRadius, e.radius); break;
      case 'corpseBlast': m.corpseBlast += e.value; m.corpseBlastRadius = Math.max(m.corpseBlastRadius, e.radius); break;
      case 'extraSummons': m.extraSummons += e.value; break;
      case 'summonLife': m.summonLife += e.value; break;
      case 'healStrike': m.healStrike += e.value; break;
      case 'heroMark': m.heroMark += e.value; m.heroMarkSeconds = Math.max(m.heroMarkSeconds, e.seconds); break;
      case 'smallSquad': m.smallSquad += e.value; m.smallSquadMax = Math.max(m.smallSquadMax, e.max); break;
      case 'burnSpread': m.burnSpread = Math.max(m.burnSpread, e.value); break;
      case 'rise': m.rise += e.value; m.risePower = Math.max(m.risePower, e.power); break;
      case 'boostTop': break;
      default:
        for (const d of defs) if (matches(d, e.who)) m.of[d.index]![e.kind] += e.value;
    }
  }
  for (const u of m.of) {
    u.armor = Math.min(0.75, u.armor);
    u.dodge = Math.min(0.6, u.dodge);
    u.haste = Math.max(0.2, u.haste);
    u.power = Math.max(0.1, u.power);
  }
  return m;
}

function matches(d: UnitDef, who: string): boolean {
  return who === 'all' ? d.role !== 'hero' : d.role === who || d.id === who || d.groups.includes(who);
}
