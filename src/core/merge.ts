export interface Recruit { uid: number; unit: string; tier: number }

/**
 * Merge every set of `copies` identical units (same unit, same tier) into one of the next tier,
 * repeating until nothing merges. The oldest member survives, so its place in the list is kept.
 */
export function mergeSquad<T extends Recruit>(squad: T[], copies: number, maxTier: number): { squad: T[]; merged: { into: T; used: T[] }[] } {
  const merged: { into: T; used: T[] }[] = [];
  let current = squad.slice();
  for (;;) {
    const lead = current.find((a) => a.tier < maxTier && current.filter((b) => same(a, b)).length >= copies);
    if (!lead) return { squad: current, merged };
    const used = current.filter((b) => b !== lead && same(lead, b)).slice(0, copies - 1);
    const into = { ...lead, tier: lead.tier + 1 };
    current = current.filter((b) => !used.includes(b)).map((b) => (b === lead ? into : b));
    merged.push({ into, used });
  }
}

/** Would adding one tier-1 copy complete a merge? Lets a full squad still buy it. */
export function completesMerge(squad: readonly Recruit[], unit: string, copies: number, maxTier: number): boolean {
  return maxTier > 1 && squad.filter((r) => r.unit === unit && r.tier === 1).length >= copies - 1;
}

const same = (a: Recruit, b: Recruit) => a.unit === b.unit && a.tier === b.tier;
