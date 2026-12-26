import { afterEach, describe, expect, it } from 'vitest';
import { TICK_RATE } from '../src/core/constants';
import { loadContent } from '../src/core/content';
import { validateEffects } from '../src/core/loot';
import { Run, dungeonList } from '../src/core/run';
import { worldList } from '../src/core/tunes';
import { aboutOf, artOf, colors, nameOf, t, useWorld, worldThemes } from '../src/theme';
import { playRun } from '../tools/bot';

const content = loadContent();
afterEach(() => useWorld('plain'));
const dance = (seed = 'T') => new Run(content, seed, 'dance');
const wait = (r: Run, s: number) => { for (let i = 0; i < s * TICK_RATE; i++) r.step(0, 0); };

describe('worlds', () => {
  it('have a dungeon, a theme and valid tunes', () => {
    for (const w of worldList) {
      expect(worldThemes.map((x) => x.id)).toContain(w.id);
      expect(dungeonList.map((d) => d.id)).toContain(w.dungeon);
      for (const x of w.tunes?.list ?? []) expect(validateEffects(x.id, x.effects, [...content.heroes, ...content.units])).toEqual([]);
    }
  });

  it('a world with art has every picture the game may ask for', () => {
    for (const w of worldThemes.filter((x) => x.art)) {
      useWorld(w.id);
      const has = (frame: string) => expect(artOf(frame), `${w.id}: ${frame}`).toBeDefined();
      for (const d of content.defs) for (const step of 'ab') for (const tier of d.cost ? [1, 2, 3] : [1]) has(`${d.id}${tier}${step}`);
      for (const id of ['chest', 'cache', 'recruit', 'shrine', 'exit', 'arrow', 'note', 'fireskull', 'ember']) has(id);
      for (const f of Object.values(w.fx ?? {})) has(f.frame);
      const tunes = worldList.find((x) => x.id === w.id)!.tunes?.list ?? [];
      for (const x of [...content.units.filter((u) => u.cost), ...content.loot, ...tunes]) has(`icon_${x.id}`);
      if (worldList.find((x) => x.id === w.id)!.salvage) {
        for (const p of content.parts) {
          has(`part_${p.id}`);
          has(`icon_${p.id}`);
          expect(aboutOf(p.id), p.id).not.toBe('');
          expect(nameOf(p.id)).not.toBe(p.id);
        }
        for (const d of content.units.filter((u) => u.cost)) for (const tier of [1, 2, 3]) expect(w.spots?.[`${d.id}${tier}`]?.length, d.id).toBe(3);
      }
      for (const x of tunes) {
        expect(w.tunes, x.id).toHaveProperty(x.id);
        expect(aboutOf(x.id), x.id).not.toBe('');
      }
    }
  });

  it('switching changes names and colors, and falls back to the plain text', () => {
    const plain = [nameOf('guard'), colors.void];
    useWorld('dance');
    expect(nameOf('guard')).not.toBe(plain[0]);
    expect(colors.void).not.toBe(plain[1]);
    expect(t('hud.paused')).toBe('Paused');
    expect(nameOf('steady')).toBe('Steady');
    useWorld('plain');
    expect([nameOf('guard'), colors.void]).toEqual(plain);
  });
});

describe('tunes', () => {
  it('only exist in worlds that have them', () => {
    const r = new Run(content, 'T');
    expect(r.tune).toBe(-1);
    expect(r.play(0)).toBe(false);
  });

  it('march protects, reel speeds up, and changes need a pause between them', () => {
    const r = dance();
    const bow = content.byId.get('bow')!.index;
    const hero = content.heroes[0]!.index;
    expect(r.world.mods.of[bow]!.armor).toBeGreaterThan(0);
    expect(r.world.mods.of[hero]!.armor).toBeGreaterThan(0);
    const march = { haste: r.world.mods.of[bow]!.haste, leash: r.world.leashScale };
    expect(r.play(1)).toBe(true);
    expect(r.world.mods.of[bow]!.haste).toBeGreaterThan(march.haste);
    expect(r.world.mods.of[bow]!.armor).toBeLessThan(0);
    expect(r.world.leashScale).toBeGreaterThan(march.leash);
    expect(r.play(0)).toBe(false);
    wait(r, 1.5);
    expect(r.play(0)).toBe(true);
  });

  it('lament brings the fallen back sooner', () => {
    const back = (tune: number) => {
      const r = dance();
      if (tune) r.play(tune);
      const m = r.squad[0]!;
      r.world.kill(m.entity);
      let ticks = 0;
      do {
        r.step(0, 0);
        ticks++;
      } while (!r.onField(m) && ticks < 1000);
      return ticks / TICK_RATE;
    };
    expect(back(0)).toBeCloseTo(14, 0);
    expect(back(2)).toBeLessThan(3);
  });

  it('a bot run with changing tunes replays exactly', () => {
    const once = () => {
      const r = dance('replay');
      playRun(r, {}, 3);
      return [r.stats.ticks, r.stats.kills, r.tune, r.world.hash()];
    };
    expect(once()).toEqual(once());
  });
});

describe('welding', () => {
  const ship = (seed = 'T') => new Run(content, seed, 'salvage');
  const part = (id: string) => content.parts.find((p) => p.id === id)!;

  it('only exists in worlds that have it', () => {
    for (const id of ['plain', 'dance']) {
      const r = new Run(content, 'T', id);
      expect(r.world.parts.every((p) => p === 0)).toBe(true);
      expect(r.weld(r.squad[0]!.uid)).toBe(false);
    }
  });

  it('big machines carry parts and drop them where they fall; walking there picks them up', () => {
    const r = ship();
    const w = r.world;
    const brute = content.byId.get('brute')!.index;
    const carriers = [...w.alive.keys()].filter((e) => w.alive[e] && w.def[e] === brute);
    expect(carriers.length).toBe(r.setting.salvage!.perFloor[0]);
    for (const e of carriers) expect(w.parts[e * 3]).toBeGreaterThan(0);
    const e = carriers[0]!;
    const id = content.parts[w.parts[e * 3]! - 1]!.id;
    const at = [w.x[e]!, w.y[e]!] as const;
    w.kill(e);
    w.heroSafe = true;
    r.step(0, 0);
    expect(r.things.filter((x) => x.kind === 'part').length).toBe(1);
    [w.x[w.hero], w.y[w.hero]] = at;
    r.step(0, 0);
    r.step(0, 0);
    expect(r.hold.map((p) => p.id)).toEqual([id]);
  });

  it('a machine holds as many parts as its tier, and gives them back when sold or stripped', () => {
    const r = ship();
    const m = r.squad[0]!;
    r.hold.push(part('door'), part('claw'));
    const hp = r.world.maxHp[m.entity]!;
    expect(r.weld(m.uid)).toBe(true);
    expect(r.world.maxHp[m.entity]!).toBeCloseTo(hp * 1.8, 1);
    expect(r.weld(m.uid)).toBe(false);
    expect(r.strip(m.uid)).toBe(true);
    expect(r.world.maxHp[m.entity]!).toBeCloseTo(hp, 1);
    expect(r.hold.map((p) => p.id)).toEqual(['claw', 'door']);
    r.weld(m.uid);
    r.sell(m.uid);
    expect(r.hold.map((p) => p.id)).toEqual(['door', 'claw']);
  });

  it('merging keeps the parts of all three, and what does not fit returns', () => {
    const r = ship();
    const have = r.squad.filter((m) => m.unit === 'blade');
    const loose = r.squad.find((m) => m.unit === 'bow')!;
    r.hold.push(part('claw'), part('coil'), part('arm'));
    r.weld(have[0]!.uid);
    r.weld(have[1]!.uid);
    r.weld(loose.uid);
    r.addMember('blade');
    const big = r.squad.find((m) => m.tier === 2)!;
    expect(big.parts.length).toBe(2);
    expect([...r.world.parts.slice(big.entity * 3, big.entity * 3 + 3)].filter(Boolean).length).toBe(2);
    // straight on to tier 3: six more copies, two of them with parts
    for (let i = 0; i < 6; i++) {
      r.addMember('blade');
      const fresh = r.squad.find((m) => m.unit === 'blade' && m.tier === 1);
      if (fresh && i % 3 === 0) {
        r.hold.unshift(part('dome'));
        r.weld(fresh.uid);
      }
    }
    const top = r.squad.find((m) => m.tier === 3)!;
    expect(top.parts.length).toBe(3);
    expect(top.parts.length + r.hold.length).toBe(4);
  });

  it('parts come back with a fallen machine', () => {
    const r = ship();
    r.world.heroSafe = true;
    const m = r.squad[0]!;
    r.hold.push(part('coil'));
    r.weld(m.uid);
    r.world.kill(m.entity);
    r.step(0, 0);
    expect(r.things.some((x) => x.kind === 'part')).toBe(false);
    wait(r, 15);
    expect(r.onField(m)).toBe(true);
    expect(r.world.parts[m.entity * 3]).toBe(part('coil').index + 1);
  });

  it('the claw hauls in a distant enemy but never the hero', () => {
    const r = ship();
    const w = r.world;
    w.allSafe = true;
    for (const x of r.squad.slice(1)) w.kill(x.entity, true);
    for (let e = 0; e < w.high; e++) if (w.faction[e] === 1) w.kill(e, true);
    r.hold.push(part('claw'));
    const m = r.squad[0]!;
    r.weld(m.uid);
    const e = w.spawn(content.byId.get('grunt')!, 1, w.x[m.entity]! + 150, w.y[m.entity]!);
    w.stunUntil[e] = 1e9;
    let nearest = 999;
    for (let i = 0; i < 150; i++) {
      w.step();
      nearest = Math.min(nearest, Math.hypot(w.x[e]! - w.x[m.entity]!, w.y[e]! - w.y[m.entity]!));
    }
    expect(nearest).toBeLessThan(60);
  });

  it('a bot run with welding replays exactly', () => {
    const once = () => {
      const r = ship('replay');
      playRun(r, {}, 3);
      return [r.stats.ticks, r.stats.kills, r.stats.welds, r.world.hash()];
    };
    expect(once()).toEqual(once());
    expect(once()[2]).toBeGreaterThan(0);
  });
});

describe('the meter', () => {
  const street = (seed = 'T') => {
    const r = new Run(content, seed, 'fare');
    r.world.allSafe = true;
    return r;
  };
  /** Kill one enemy worth gold and let the run notice. */
  const kill = (r: Run) => {
    const e = [...r.world.alive.keys()].find((x) => r.world.alive[x] && r.world.faction[x] === 1 && r.world.def[x] === content.byId.get('grunt')!.index)!;
    r.world.kill(e);
    r.step(0, 0);
  };

  it('only runs in worlds that have one', () => {
    for (const id of ['plain', 'dance', 'salvage']) {
      const r = new Run(content, 'T', id);
      kill(r);
      expect([r.fare, r.canCall, r.leave(), r.cab]).toEqual([0, false, false, null]);
    }
  });

  it('pays more per kill the longer you stay', () => {
    const r = street();
    kill(r);
    const early = r.fare, rate = r.fareRate;
    expect(early).toBeGreaterThan(0);
    wait(r, 45);
    expect(r.fareRate).toBeGreaterThan(rate);
    const before = r.fare;
    kill(r);
    expect(r.fare - before).toBeGreaterThan(early);
  });

  it('the cab comes to where it was called, knocks enemies about, and pays when it drives off', () => {
    const r = street();
    const w = r.world;
    kill(r);
    wait(r, 1);
    expect(r.things.some((x) => x.kind === 'exit')).toBe(false);
    const fare = Math.floor(r.fare), [x, y] = [w.heroX, w.heroY];
    expect(r.leave()).toBe(true);
    expect(r.floorIndex).toBe(0); // called, not gone
    expect([r.cab!.x, r.cab!.y]).toEqual([x, y]);
    expect(r.canCall).toBe(false);
    w.allSafe = false;
    w.heroSafe = true;
    const e = w.spawn(content.byId.get('brute')!, 1, x + 30, y);
    w.stunUntil[e] = 1e9;
    const hp = w.hp[e]!;
    const { arriveSeconds } = r.setting.meter!;
    wait(r, arriveSeconds - 0.5);
    expect(r.floorIndex).toBe(0);
    [w.x[w.hero], w.y[w.hero]] = [x + 200, y];
    wait(r, 1);
    expect(!w.alive[e] || w.hp[e]! < hp).toBe(true);
    expect(r.floorIndex).toBe(0); // it waits
    const gold = r.gold;
    [w.x[w.hero], w.y[w.hero]] = [x, y];
    wait(r, 1);
    expect(r.floorIndex).toBe(1);
    expect(r.gold - gold).toBeGreaterThanOrEqual(fare);
    expect(r.stats.fares).toBeGreaterThanOrEqual(fare);
    expect([r.fare, r.cab]).toEqual([0, null]);
  });

  it('no cab comes to the boss street, and winning there pays the last fare', () => {
    const r = street();
    while (!r.lastFloor) {
      const n = r.floorIndex;
      r.leave();
      for (let i = 0; i < 300 && r.floorIndex === n; i++) r.step(0, 0);
      r.world.allSafe = true;
    }
    expect(r.canCall).toBe(false);
    r.leave();
    expect(r.cab).toBe(null);
    kill(r);
    expect(r.fare).toBeGreaterThan(0);
    const fares = r.stats.fares;
    r.world.kill(r.boss);
    wait(r, 5);
    expect(r.state).toBe('won');
    expect(r.stats.fares).toBeGreaterThan(fares);
  });

  it('a bot run with fares replays exactly', () => {
    const once = () => {
      const r = new Run(content, 'replay', 'fare');
      playRun(r, {}, 3);
      return [r.stats.ticks, r.stats.kills, r.stats.fares, r.world.hash()];
    };
    expect(once()).toEqual(once());
    expect(once()[2]).toBeGreaterThan(0);
  });
});
