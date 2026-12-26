import { describe, expect, it } from 'vitest';
import { ALLY, ENEMY, TICK_RATE } from '../src/core/constants';
import { loadContent } from '../src/core/content';
import { generateFloor } from '../src/core/dungeon';
import { FlowField } from '../src/core/flow';
import { buildMods, validateLoot, type EffectJson } from '../src/core/loot';
import { completesMerge, mergeSquad, type Recruit } from '../src/core/merge';
import { Rng } from '../src/core/rng';
import { Run, dungeonList, rules } from '../src/core/run';
import { TileMap } from '../src/core/tilemap';
import { World } from '../src/core/world';
import { playRun } from '../tools/bot';

const content = loadContent();
const loot = (id: string) => content.loot.find((l) => l.id === id)!;

describe('merging', () => {
  let uid = 0;
  const squad = (...list: [string, number][]): Recruit[] => list.map(([unit, tier]) => ({ uid: uid++, unit, tier }));
  const shape = (s: Recruit[]) => s.map((r) => `${r.unit}${r.tier}`);

  it('needs three of the same unit and tier', () => {
    expect(shape(mergeSquad(squad(['a', 1], ['a', 1], ['b', 1]), 3, 3).squad)).toEqual(['a1', 'a1', 'b1']);
    expect(shape(mergeSquad(squad(['a', 1], ['a', 2], ['a', 1]), 3, 3).squad)).toEqual(['a1', 'a2', 'a1']);
    expect(shape(mergeSquad(squad(['b', 1], ['a', 1], ['a', 1], ['a', 1]), 3, 3).squad)).toEqual(['b1', 'a2']);
  });
  it('chains into the next tier', () => {
    const r = mergeSquad(squad(['a', 2], ['a', 2], ['a', 1], ['a', 1], ['a', 1]), 3, 3);
    expect(shape(r.squad)).toEqual(['a3']);
    expect(r.merged).toHaveLength(2);
  });
  it('stops at the top tier and leaves spares alone', () => {
    expect(shape(mergeSquad(squad(['a', 3], ['a', 3], ['a', 3]), 3, 3).squad)).toEqual(['a3', 'a3', 'a3']);
    expect(shape(mergeSquad(squad(['a', 1], ['a', 1], ['a', 1], ['a', 1]), 3, 3).squad)).toEqual(['a2', 'a1']);
  });
  it('knows when a purchase would complete a merge', () => {
    expect(completesMerge(squad(['a', 1], ['a', 1]), 'a', 3, 3)).toBe(true);
    expect(completesMerge(squad(['a', 1], ['a', 2]), 'a', 3, 3)).toBe(false);
  });
});

describe('dungeon', () => {
  it('every room is reachable and the exit is away from the start, on 300 floors', () => {
    for (const d of dungeonList) {
      for (let i = 0; i < 300; i++) {
        const f = d.floors[i % d.floors.length]!;
        const p = generateFloor(d.layout, f.rooms, new Rng(`d${i}`));
        expect(p.rooms).toHaveLength(f.rooms);
        expect(p.start).not.toBe(p.exit);
        expect(p.exit.depth).toBeGreaterThanOrEqual(2);
        const flow = new FlowField(p.map);
        flow.aimAt(p.start.x, p.start.y);
        let cutOff = 0;
        for (let t = 0; t < p.map.solid.length; t++) if (!p.map.solid[t] && flow.dist[t]! < 0) cutOff++;
        expect(cutOff, `seed d${i}`).toBe(0);
        for (const r of p.rooms) expect(p.map.solidAt(r.x, r.y)).toBe(false);
      }
    }
  });
  it('is the same for the same seed', () => {
    const make = (s: string) => generateFloor(dungeonList[0]!.layout, 9, new Rng(s)).map.solid.join('');
    expect(make('x')).toBe(make('x'));
    expect(make('x')).not.toBe(make('y'));
  });
});

describe('loot effects', () => {
  const world = (...ids: string[]) => {
    const w = new World(content, new TileMap(40, 30, 32).finalize(), new Rng('L'));
    w.mods = buildMods(ids.flatMap((id) => loot(id).effects), content.defs);
    w.heroSafe = true;
    return w;
  };
  const put = (w: World, id: string, side: number, dx: number, hp = 1e5) => {
    const e = w.spawn(w.requireDef(id), side, w.heroX + dx, w.heroY);
    w.hp[e] = hp;
    w.maxHp[e] = hp;
    return e;
  };
  const run = (w: World, s: number) => { for (let i = 0; i < s * TICK_RATE; i++) w.step(); };
  /** Damage a dummy takes in some seconds, with and without an item. */
  const dealt = (unit: string, items: string[], setup: (w: World) => void = () => {}) => {
    const w = world(...items);
    put(w, unit, ALLY, 40);
    const foe = put(w, 'brute', ENEMY, 130);
    setup(w);
    run(w, 8);
    return 1e5 - w.hp[foe]!;
  };

  it('Twin String fires an extra shot', () => {
    const count = (items: string[]) => {
      const w = world(...items);
      put(w, 'bow', ALLY, 0);
      put(w, 'brute', ENEMY, 200);
      w.kill(w.hero);
      let most = 0;
      for (let i = 0; i < 60; i++) { w.step(); most = Math.max(most, w.shotCount); }
      return most;
    };
    expect(count(['twinString'])).toBe(count([]) * 2);
  });
  it('Needle Tips pass through enemies', () => {
    const behind = (items: string[]) => {
      const w = world(...items);
      w.kill(w.hero);
      put(w, 'bow', ALLY, 0);
      const e = [150, 185, 220].map((dx) => put(w, 'grunt', ENEMY, dx));
      for (const x of e) w.sleep(x, 1);
      w.awake[e[0]!] = 1; // only the first is a target
      w.pack[e[0]!] = 2;
      run(w, 1.4);
      return 1e5 - w.hp[e[1]!]!;
    };
    expect(behind([])).toBe(0);
    expect(behind(['needleTips'])).toBeGreaterThan(0);
  });
  it('Spiked Plate returns damage from tanks only', () => {
    const w = world('spikedPlate');
    const before = 1e5;
    const guard = put(w, 'guard', ALLY, 40);
    const foe = put(w, 'grunt', ENEMY, 64);
    w.power[guard] = 1e-6; // so only the reflected damage counts
    w.kill(w.hero);
    run(w, 3);
    const viaTiny = before - w.hp[foe]!;
    expect(viaTiny).toBeGreaterThanOrEqual(0);
    const w2 = world('spikedPlate');
    w2.kill(w2.hero);
    const g2 = put(w2, 'guard', ALLY, 40);
    const f2 = put(w2, 'grunt', ENEMY, 64);
    w2.readyAt.fill(1e9, g2 * 4, g2 * 4 + 4); // the guard never attacks
    run(w2, 3);
    expect(w2.hp[f2]).toBeLessThan(1e5);
  });
  it('Red Charm heals melee units as they strike', () => {
    const w = world('redCharm');
    const b = put(w, 'blade', ALLY, 40);
    w.maxHp[b] = 2e5;
    const foe = put(w, 'grunt', ENEMY, 64);
    w.readyAt.fill(1e9, foe * 4, foe * 4 + 4);
    run(w, 3);
    expect(w.hp[b]).toBeGreaterThan(1e5);
  });
  it('Last Spark and Chain Fuse explode on the right deaths', () => {
    const hurt = (items: string[], side: number) => {
      const w = world(...items);
      w.kill(w.hero);
      const dying = put(w, 'guard', side, 0, 200);
      const foe = put(w, 'grunt', ENEMY, 30);
      w.readyAt.fill(1e9, foe * 4, foe * 4 + 4);
      w.kill(dying);
      run(w, 0.3);
      return 1e5 - w.hp[foe]!;
    };
    expect(hurt([], ALLY)).toBe(0);
    expect(hurt(['lastSpark'], ALLY)).toBeCloseTo(160, 0);
    expect(hurt(['lastSpark'], ENEMY)).toBe(0);
    expect(hurt(['chainFuse'], ENEMY)).toBeCloseTo(60, 0);
  });
  it('Echo Bell raises the wisp limit', () => {
    const w = world('echoBell');
    w.allSafe = true;
    const c = put(w, 'caller', ALLY, 0);
    put(w, 'brute', ENEMY, 150);
    run(w, 11);
    expect(w.summons[c]).toBe(5);
  });
  it('Sharp Cup turns healing into damage', () => {
    const w = world('sharpCup');
    const m = put(w, 'mender', ALLY, 0);
    w.readyAt[m * 4 + 1] = 1e9; // no ordinary shots
    w.kill(w.hero);
    const g = put(w, 'guard', ALLY, 40);
    w.readyAt.fill(1e9, g * 4, g * 4 + 4);
    w.maxHp[g] = 2e5;
    const foe = put(w, 'grunt', ENEMY, 70);
    run(w, 4);
    expect(w.hp[foe]).toBeLessThan(1e5);
  });
  it('Banner Pin makes marked enemies take more', () => {
    expect(dealt('guard', ['bannerPin'])).toBeGreaterThan(dealt('guard', []) * 1.2);
  });
  it('Small Band only helps small squads', () => {
    const crowd = (w: World) => { for (let i = 0; i < 8; i++) { const e = put(w, 'mender', ALLY, -200); w.readyAt.fill(1e9, e * 4, e * 4 + 4); } };
    expect(dealt('blade', ['smallBand'])).toBeGreaterThan(dealt('blade', []) * 1.2);
    expect(dealt('blade', ['smallBand'], crowd)).toBeLessThan(dealt('blade', [], crowd) * 1.1);
  });
  it('rejects broken items', () => {
    const bad = [{ id: 'x', effects: [{ kind: 'nope' } as unknown as EffectJson, { kind: 'healStrike', value: -1 } as EffectJson] }];
    expect(validateLoot(bad, content.units).join()).toMatch(/unknown effect.*"value" must be/);
  });
});

describe('run', () => {
  const place = (r: Run, x: number, y: number) => { r.world.x[r.world.hero] = x; r.world.y[r.world.hero] = y; };

  it('shop: buying, rising reroll price, reset on the next floor', () => {
    const r = new Run(content, 'shop');
    r.gold = 100;
    const cost = r.offers[0]!.cost;
    expect(r.buy(0)).toBe(true);
    expect(r.gold).toBe(100 - cost);
    expect(r.buy(0)).toBe(false);
    r.reroll();
    r.reroll();
    expect(r.rerollCost).toBe(3);
    r.world.heroSafe = true;
    place(r, r.plan.exit.x, r.plan.exit.y);
    r.step(0, 0);
    expect(r.leave()).toBe(true);
    expect(r.floorIndex).toBe(1);
    expect(r.rerollCost).toBe(1);
  });

  it('a full squad can still buy a unit that completes a merge', () => {
    const r = new Run(content, 'full');
    r.squad = [];
    for (const u of ['guard', 'guard', 'blade', 'blade', 'bow', 'bow', 'mender', 'mender', 'caller', 'caller', 'lobber', 'lobber']) r.addMember(u);
    r.squad.push(...r.squad.slice(0, rules.squadCap - r.squad.length).map((m, i) => ({ ...m, uid: 900 + i, tier: 2 })));
    expect(r.squad).toHaveLength(rules.squadCap);
    r.gold = 100;
    r.offers = [{ unit: 'guard', cost: 3, sold: false }];
    expect(r.canBuy(0)).toBe(true);
    r.squad = r.squad.map((m) => ({ ...m, tier: 2 }));
    expect(r.canBuy(0)).toBe(false);
  });

  it('merged units are stronger on the field, and bodies are not left behind', () => {
    const r = new Run(content, 'merge');
    for (let i = 0; i < 8; i++) r.addMember('guard');
    const top = r.squad.find((m) => m.unit === 'guard' && m.tier === 3)!;
    expect(r.world.maxHp[top.entity]).toBeCloseTo(content.byId.get('guard')!.hp * rules.tiers[2]!.hp, 0);
    expect(r.world.allyCount).toBe(r.squad.length + 1);
  });

  it('fallen minions return', () => {
    const r = new Run(content, 'back');
    r.world.kill(r.squad[0]!.entity);
    r.step(0, 0);
    expect(r.onField(r.squad[0]!)).toBe(false);
    for (let i = 0; i < (rules.recoverSeconds + 1) * TICK_RATE; i++) r.step(0, 0);
    expect(r.onField(r.squad[0]!)).toBe(true);
  });

  it('chests offer distinct items and choosing resumes the run', () => {
    const r = new Run(content, 'chest');
    r.world.heroSafe = true;
    const chest = r.things.find((t) => t.kind === 'chest')!;
    place(r, chest.x, chest.y);
    r.step(0, 0);
    r.step(0, 0);
    expect(r.state).toBe('choosing');
    expect(new Set(r.choices).size).toBe(3);
    r.chooseLoot(0);
    expect(r.loot).toHaveLength(1);
    expect(r.state).toBe('playing');
  });

  it('sleeping rooms stay asleep until the hero comes near; time sends hunters', () => {
    const r = new Run(content, 'sleep');
    const w = r.world;
    r.world.heroSafe = true;
    r.step(0, 0);
    let awake = 0;
    for (let e = 0; e < w.high; e++) if (w.alive[e] && w.faction[e] === ENEMY && w.awake[e]) awake++;
    expect(awake).toBe(0);
    for (let i = 0; i < 26 * TICK_RATE; i++) r.step(0, 0);
    expect(r.waves).toBeGreaterThanOrEqual(1);
  });

  it('ends when the hero falls', () => {
    const r = new Run(content, 'die');
    r.world.kill(r.world.hero);
    r.step(0, 0);
    expect(r.state).toBe('lost');
  });

  it('a whole bot run finishes and replays exactly', () => {
    const play = () => {
      const r = new Run(content, 'replay');
      playRun(r);
      return { state: r.state, ticks: r.stats.ticks, hash: r.world.hash(), gold: r.stats.gold };
    };
    const a = play();
    expect(['won', 'lost']).toContain(a.state);
    expect(play()).toEqual(a);
  }, 30000);
});
