import { describe, expect, it } from 'vitest';
import { ALLY, ENEMY, MAX_ACTIONS, TICK_RATE, TOP_TIER } from '../src/core/constants';
import { loadContent } from '../src/core/content';
import { buildMods, validateEffects, type EffectJson } from '../src/core/loot';
import { Rng } from '../src/core/rng';
import { Run, dealList, perkList, rules } from '../src/core/run';
import { countSynergies } from '../src/core/synergy';
import { TileMap } from '../src/core/tilemap';
import { World } from '../src/core/world';
import { aboutOf } from '../src/theme';
import strings from '../src/theme/strings.json';

const content = loadContent();
const unit = (id: string) => content.byId.get(id)!;
const squad = (...list: [string, number][]) => list.map(([u, tier], uid) => ({ uid, unit: u, tier }));
const count = (id: string, ...args: Parameters<typeof countSynergies> extends [unknown, ...infer R] ? R : never) => countSynergies(content, ...args).find((s) => s.id === id)!;

const arena = (...effects: EffectJson[]) => {
  const w = new World(content, new TileMap(40, 30, 32).finalize(), new Rng('D'));
  w.mods = buildMods(effects, content.defs);
  w.kill(w.hero, true);
  return w;
};
const put = (w: World, id: string, side: number, dx: number, tier = 1, hp = 1e5) => {
  const e = w.spawn(unit(id), side, w.heroX + dx, w.heroY);
  w.hp[e] = w.maxHp[e] = hp;
  w.tier[e] = tier;
  return e;
};
const still = (w: World, e: number) => w.readyAt.fill(1e9, e * MAX_ACTIONS, (e + 1) * MAX_ACTIONS);
const run = (w: World, s: number) => { for (let i = 0; i < s * TICK_RATE; i++) w.step(); };

describe('text', () => {
  it('covers every synergy, perk, deal and top ability', () => {
    for (const s of content.synergies) {
      expect(strings.names).toHaveProperty(s.id);
      expect(strings.synergy).toHaveProperty(s.id);
    }
    for (const x of [...perkList, ...dealList, ...content.units.filter((u) => u.cost)]) {
      expect(strings.names).toHaveProperty(x.id);
      expect(aboutOf(x.id), x.id).not.toBe('');
    }
    for (const u of content.units.filter((x) => x.cost)) expect(strings.top).toHaveProperty(u.id);
  });
  it('perk effects are valid', () => {
    for (const p of perkList) if (p.effects) expect(validateEffects(p.id, p.effects, [...content.heroes, ...content.units])).toEqual([]);
  });
});

describe('synergies', () => {
  it('count copies, so merging never lowers one', () => {
    const three = count('warden', squad(['guard', 1], ['guard', 1], ['guard', 1]), 3);
    const merged = count('warden', squad(['guard', 2]), 3);
    expect(three.count).toBe(3);
    expect(merged.count).toBe(3);
    expect(count('warden', squad(['guard', 3]), 3).count).toBe(9);
  });
  it('count a unit for its class and each of its tags', () => {
    const all = countSynergies(content, squad(['guard', 1]), 3).filter((s) => s.count).map((s) => s.id);
    expect(all.sort()).toEqual(['steady', 'warden']);
  });
  it('reach levels exactly at their thresholds', () => {
    const [a, b] = content.synergies.find((s) => s.id === 'warden')!.levels.map((l) => l.at);
    const guards = (n: number) => count('warden', squad(...Array.from({ length: n }, (): [string, number] => ['guard', 1])), 3);
    expect(guards(a! - 1).level).toBe(0);
    expect(guards(a!)).toMatchObject({ level: 1, next: b });
  });
  it('boosts help only fielded groups, and the top boost goes to the largest', () => {
    const s = squad(['guard', 2], ['bow', 1]);
    expect(count('fighter', s, 3, {}, 5).count).toBe(0);
    expect(count('marksman', s, 3, {}, 5).count).toBe(6);
    expect(count('marksman', s, 3, {}, 0, 10).count).toBe(1);
    expect(count('warden', s, 3, { warden: 2 }, 0, 10).count).toBe(15);
  });
  it('change the battle through the run', () => {
    const r = new Run(content, 'syn');
    for (let i = 0; i < 6; i++) r.addMember('guard');
    expect(r.world.mods.of[unit('bow').index]!.armor).toBeGreaterThan(0);
    for (const m of r.squad.filter((x) => x.unit === 'guard').slice()) r.sell(m.uid);
    expect(r.world.mods.of[unit('bow').index]!.armor).toBe(0);
  });
});

describe('effects', () => {
  it('armor, dodge and shields reduce harm; burning hurts over time', () => {
    const w = arena({ kind: 'armor', who: 'all', value: 0.3 });
    const g = put(w, 'guard', ALLY, 0);
    w.damage(g, 100, 0, 0, 0);
    expect(w.hp[g]).toBeCloseTo(1e5 - 70, 0);
    w.giveShield(g, 50, 100);
    w.damage(g, 100, 0, 0, 0);
    expect(w.hp[g]).toBeCloseTo(1e5 - 90, 0);

    const d = arena({ kind: 'dodge', who: 'swift', value: 0.5 });
    const b = put(d, 'blade', ALLY, 0);
    for (let i = 0; i < 400; i++) d.damage(b, 1, 0, 0, 0);
    expect(1e5 - d.hp[b]!).toBeGreaterThan(150);
    expect(1e5 - d.hp[b]!).toBeLessThan(250);

    const f = arena();
    const foe = put(f, 'brute', ENEMY, 0);
    f.afflict(foe, 90, 0, 0);
    run(f, 4);
    expect(1e5 - f.hp[foe]!).toBeCloseTo(90, 0);
  });
  it('stuns hold ordinary enemies but not bosses', () => {
    const w = arena();
    const a = put(w, 'grunt', ENEMY, 100);
    const b = put(w, 'colossus', ENEMY, 300);
    w.afflict(a, 0, 0, 60);
    w.afflict(b, 0, 0, 60);
    expect(w.speedFactor(a)).toBe(0);
    expect(w.speedFactor(b)).toBe(1);
  });
  it('overlapping fire refreshes instead of piling up', () => {
    const w = arena();
    for (let i = 0; i < 5; i++) w.addZone(w.heroX + i, w.heroY, 50, 10 + i, ENEMY, 60);
    w.addZone(w.heroX + 200, w.heroY, 50, 10, ENEMY, 60);
    expect(w.zones.map((z) => z.dps)).toEqual([14, 10]);
  });
  it('slain enemies rise as wisps, up to the limit', () => {
    const w = arena({ kind: 'rise', value: 1, power: 2 });
    w.maxRisen = 5;
    for (let i = 0; i < 12; i++) w.kill(put(w, 'grunt', ENEMY, i * 10));
    w.step();
    expect(w.risen).toBeGreaterThanOrEqual(5);
    const wisps = Array.from({ length: w.high }, (_, e) => e).filter((e) => w.alive[e] && w.riser[e]).length;
    expect(wisps).toBe(w.risen);
    run(w, 13);
    expect(w.risen).toBe(0);
  });
});

describe('top tier abilities', () => {
  const foes = (w: World, ...dx: number[]) => dx.map((x) => { const e = put(w, 'grunt', ENEMY, x); still(w, e); return e; });
  const top = (id: string, w: World, dx = 0) => put(w, id, ALLY, dx, TOP_TIER);

  it('Guard shields allies', () => {
    const w = arena();
    top('guard', w);
    const pal = put(w, 'bow', ALLY, -40);
    foes(w, 60);
    let shielded = false;
    for (let i = 0; i < 240; i++) { w.step(); shielded ||= w.shield[pal]! > 0; }
    expect(shielded).toBe(true);
  });
  it('Ward drags enemies in, Breaker stuns, Chill slows', () => {
    const w = arena();
    top('ward', w);
    const [, far] = foes(w, 60, 160);
    w.mass[far!] = 1;
    let near = 1e9;
    for (let i = 0; i < 180; i++) { w.step(); near = Math.min(near, w.x[far!]! - w.heroX); }
    expect(near).toBeLessThan(110);

    const s = arena();
    top('breaker', s);
    const hit = foes(s, 40, 60, 80);
    let stunned = 0;
    for (let i = 0; i < 240; i++) { s.step(); stunned = Math.max(stunned, hit.filter((e) => s.speedFactor(e) === 0).length); }
    expect(stunned).toBeGreaterThanOrEqual(2);

    const c = arena();
    top('chill', c);
    const slow = foes(c, 150, 170);
    let slowed = 0;
    for (let i = 0; i < 120; i++) { c.step(); slowed = Math.max(slowed, slow.filter((e) => c.speedFactor(e) < 1).length); }
    expect(slowed).toBe(2);
  });
  it('Blade leaps to a far enemy', () => {
    const w = arena();
    const b = top('blade', w);
    // the far one is held in place, so there is something to leap to
    for (const e of foes(w, 50, 240)) w.stunUntil[e] = 1e9;
    let jump = 0;
    for (let i = 0; i < 200; i++) { w.step(); jump = Math.max(jump, Math.abs(w.x[b]! - w.px[b]!)); }
    expect(jump).toBeGreaterThan(80);
  });
  it('Bow pierces a line, Lobber and Torch leave burning ground', () => {
    const w = arena();
    top('bow', w);
    const line = foes(w, 120, 180, 240, 300);
    run(w, 3);
    for (const e of line) expect(w.hp[e], 'pierced').toBeLessThan(1e5);
    for (const id of ['lobber', 'torch']) {
      const z = arena();
      top(id, z);
      foes(z, 50);
      let zones = 0;
      for (let i = 0; i < 150; i++) { z.step(); zones = Math.max(zones, z.zones.length); }
      expect(zones, id).toBeGreaterThan(0);
    }
  });
  it('Caller brings one hulk instead of wisps', () => {
    const w = arena();
    top('caller', w);
    foes(w, 120);
    run(w, 8);
    const kinds = Array.from({ length: w.high }, (_, e) => e).filter((e) => w.alive[e]).map((e) => content.defs[w.def[e]!]!.id);
    expect(kinds.filter((k) => k === 'hulk')).toHaveLength(1);
    expect(kinds).not.toContain('wisp');
  });
  it('Mender brings the fallen back early', () => {
    const r = new Run(content, 'mend');
    r.addMember('mender', 3);
    const m = r.squad[0]!;
    r.world.kill(m.entity);
    let back = -1;
    for (let i = 0; i < rules.recoverSeconds * TICK_RATE && back < 0; i++) { r.step(0, 0); if (i > 1 && r.onField(m)) back = i; }
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan((rules.recoverSeconds - 2) * TICK_RATE);
  });
});

describe('perks and shrines', () => {
  const start = (...ids: string[]) => new Run(content, 'perk', undefined, undefined, ids);
  it('perks change the rules', () => {
    expect(start('fullPurse').gold).toBe(rules.startGold + 14);
    expect(start('roomForMore').rules.squadCap).toBe(rules.squadCap + 2);
    expect(start('olderFriend').squad.filter((m) => m.tier === 2)).toHaveLength(2);
    const free = start('freeLook');
    free.gold = 1;
    free.reroll();
    free.reroll();
    expect(free.gold).toBe(1);
    expect(free.rerollCost).toBe(rules.rerollBase);
    expect(start('allOut').world.mods.of[unit('bow').index]!.power).toBeCloseTo(1.35);
    expect(() => start('nope')).toThrow(/Unknown perk/);
  });
  it('every deal can be taken and does what it says', () => {
    for (const d of dealList) {
      const r = new Run(content, `deal-${d.id}`);
      r.gold = 50;
      r.state = 'shrine';
      r.deals = [d];
      const before = { gold: r.gold, squad: r.squad.length, danger: r.danger, tier2: r.squad.filter((m) => m.tier > 1).length, hp: r.world.maxHp[r.world.hero]!, top: Math.max(...r.synergies.map((s) => s.count)) };
      expect(r.canDeal(0), d.id).toBe(true);
      expect(r.deal(0), d.id).toBe(true);
      if (d.id === 'forge') {
        expect(r.world.maxHp[r.world.hero]).toBeCloseTo(before.hp * 0.8, 0);
        expect(r.squad.filter((m) => m.tier > 1).length).toBe(before.tier2 + 1);
      }
      if (d.id === 'pact') { expect(r.state).toBe('choosing'); expect(r.danger).toBe(before.danger + 2); }
      if (d.id === 'mirror') expect(r.gold).toBe(before.gold - 12);
      if (d.id === 'tithe') { expect(r.squad.length).toBe(before.squad - 1); expect(r.gold).toBe(before.gold + 14); }
      if (d.id === 'attune') expect(Math.max(...r.synergies.map((s) => s.count))).toBe(before.top + 8);
      if (d.id === 'horn') { expect(r.waves).toBe(2); expect(r.world.enemyCount).toBeGreaterThan(0); }
    }
  });
  it('refuses deals you cannot afford, and lets you walk away', () => {
    const r = new Run(content, 'poor');
    r.gold = 0;
    r.state = 'shrine';
    r.deals = [dealList.find((d) => d.id === 'mirror')!];
    expect(r.deal(0)).toBe(false);
    expect(r.deal(-1)).toBe(true);
    expect(r.state).toBe('playing');
  });
});
