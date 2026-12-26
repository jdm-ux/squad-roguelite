import type { Content } from './content';
import type { EffectJson } from './loot';
import type { Recruit } from './merge';

export interface SynergyState {
  id: string;
  count: number;
  /** Reached levels, 0 for none. */
  level: number;
  /** Count needed for the next level, or 0 at the top. */
  next: number;
}

/**
 * Every copy ever put into a unit counts, so a tier 3 unit is worth nine and merging never lowers a synergy.
 * `boosts` adds flat amounts; `boostTop` goes to whichever synergy is largest without it.
 */
export function countSynergies(content: Content, squad: readonly Recruit[], copiesToMerge: number, boosts: Record<string, number> = {}, boostAll = 0, boostTop = 0): SynergyState[] {
  const counts = new Map<string, number>();
  for (const m of squad) {
    const copies = copiesToMerge ** (m.tier - 1);
    for (const g of content.byId.get(m.unit)!.groups) counts.set(g, (counts.get(g) ?? 0) + copies);
  }
  // flat boosts help groups you actually field
  for (const [id, n] of counts) counts.set(id, n + boostAll + (boosts[id] ?? 0));
  if (boostTop && counts.size) {
    const [id, n] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));
    counts.set(id, n + boostTop);
  }
  return content.synergies.map((s) => {
    const count = counts.get(s.id) ?? 0;
    const level = s.levels.filter((l) => count >= l.at).length;
    return { id: s.id, count, level, next: s.levels[level]?.at ?? 0 };
  });
}

export function synergyEffects(content: Content, states: readonly SynergyState[]): EffectJson[] {
  return states.flatMap((s) => (s.level ? content.synergies.find((x) => x.id === s.id)!.levels[s.level - 1]!.effects : []));
}
