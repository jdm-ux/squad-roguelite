import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLY, ENEMY, TICK_RATE } from '../src/core/constants';
import { compileContent, contentJson, loadContent, validateContent, type ContentJson } from '../src/core/content';
import { duel } from '../src/core/duel';
import { Grid } from '../src/core/grid';
import { Rng } from '../src/core/rng';
import { Sandbox } from '../src/core/sandbox';
import { TileMap, makeTestRoom } from '../src/core/tilemap';
import { World } from '../src/core/world';
import { aboutOf, sprites } from '../src/theme';
import strings from '../src/theme/strings.json';

const content = loadContent();
const emptyRoom = () => {
  const m = new TileMap(40, 30, 32);
  return m.finalize();
};
const world = (seed = 'T', map = emptyRoom()) => new World(content, map, new Rng(seed));
const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) w.step();
};

describe('architecture', () => {
  it('core never touches Phaser, the DOM, the theme or unseeded randomness', () => {
    for (const f of readdirSync('src/core')) {
      const src = readFileSync(`src/core/${f}`, 'utf8');
      expect(src, f).not.toMatch(/from ['"]phaser|\bdocument\.|\bwindow\.|\/theme/i);
      if (f !== 'rng.ts') expect(src, f).not.toMatch(/Math\.random|Date\.now|performance\./);
      // sin, cos and friends may differ between browsers and would break replays
      expect(src, f).not.toMatch(/Math\.(sin|cos|tan|atan2?|exp|log|pow)\(/);
    }
  });
});

describe('content', () => {
  it('is valid, and every unit has a name and a sprite', () => {
    expect(validateContent(contentJson)).toEqual([]);
    for (const d of content.defs) {
      expect(strings.names, d.id).toHaveProperty(d.id);
      expect(sprites, d.id).toHaveProperty(d.id);
    }
  });

  it('every loot item has a name, a sprite and a description', () => {
    for (const l of content.loot) {
      expect(strings.names, l.id).toHaveProperty(l.id);
      expect(sprites, l.id).toHaveProperty(l.id);
      expect(aboutOf(l.id), l.id).not.toBe('');
    }
  });

  it('reports mistakes by name', () => {
    const bad = structuredClone(contentJson) as ContentJson;
    bad.units[0]!.hp = -1;
    bad.units[1]!.id = bad.units[0]!.id;
    bad.units[4]!.actions = [{ kind: 'summon', unit: 'nobody', count: 1, max: 1, cooldown: 1 }];
    const text = validateContent(bad).join('\n');
    expect(text).toContain('"hp" must be a positive number');
    expect(text).toContain('duplicate id');
    expect(text).toContain('unknown unit "nobody"');
    expect(() => compileContent(bad)).toThrow(/Content problems/);
  });
});

describe('rng', () => {
  it('repeats for a seed and forks independently', () => {
    const list = (r: Rng) => Array.from({ length: 5 }, () => r.next());
    expect(list(new Rng('a'))).toEqual(list(new Rng('a')));
    expect(list(new Rng('a'))).not.toEqual(list(new Rng('b')));
    const root = new Rng('a');
    const before = list(root.fork('shop'));
    list(root.fork('combat'));
    expect(list(root.fork('shop'))).toEqual(before);
  });
});

describe('grid', () => {
  it('files every id exactly once, in the right cell, even out of bounds', () => {
    const r = new Rng('grid');
    const n = 500;
    const xs = Float32Array.from({ length: n }, () => r.range(-50, 1050));
    const ys = Float32Array.from({ length: n }, () => r.range(-50, 850));
    const g = new Grid(1000, 800, 48, n);
    g.build(Int32Array.from({ length: n }, (_, i) => i), n, xs, ys);
    const seen = new Set<number>();
    for (let c = 0; c < g.cols * g.rows; c++) {
      for (let i = g.cellStart[c]!; i < g.cellStart[c + 1]!; i++) {
        const id = g.items[i]!;
        expect(g.row(ys[id]!) * g.cols + g.col(xs[id]!)).toBe(c);
        seen.add(id);
      }
    }
    expect(seen.size).toBe(n);
  });
});

describe('tilemap', () => {
  it('blocks sight through walls only', () => {
    const m = new TileMap(10, 10, 32);
    m.solid[5 * 10 + 5] = 1;
    m.finalize();
    expect(m.lineClear(16, 176, 300, 176)).toBe(false);
    expect(m.lineClear(300, 176, 16, 176)).toBe(false);
    expect(m.lineClear(16, 16, 300, 16)).toBe(true);
    expect(m.lineClear(16, 40, 16, 300)).toBe(true);
  });

  it('keeps units out of walls through a long battle', () => {
    const box = new Sandbox(content, 'walls');
    box.startStress();
    for (let i = 0; i < 600; i++) box.step();
    const w = box.world;
    for (let e = 0; e < w.high; e++) if (w.alive[e]) expect(w.map.solidAt(w.x[e]!, w.y[e]!)).toBe(false);
  });

  it('builds rooms with the start area open', () => {
    for (let i = 0; i < 50; i++) {
      const m = makeTestRoom(60, 36, 32, new Rng(`room${i}`));
      expect(m.solidAt(m.width / 2, m.height / 2)).toBe(false);
    }
  });
});

describe('battle', () => {
  it('replays exactly from a seed', () => {
    const play = (seed: string) => {
      const box = new Sandbox(content, seed);
      for (let i = 0; i < 900; i++) {
        box.world.moveX = i % 200 < 100 ? 1 : -1;
        box.step();
      }
      return box.world.hash();
    };
    expect(play('same')).toBe(play('same'));
    expect(play('same')).not.toBe(play('other'));
  });

  it('minions follow the hero and stay with them', () => {
    const w = world();
    const ids = Array.from({ length: 20 }, () => w.spawn(w.requireDef('guard'), ALLY, w.heroX, w.heroY));
    w.moveX = 1;
    run(w, 2);
    w.moveX = 0;
    run(w, 3);
    for (const e of ids) expect(Math.hypot(w.x[e]! - w.heroX, w.y[e]! - w.heroY)).toBeLessThan(w.formationRadius + 60);
  });

  it('minions break off when the hero leaves', () => {
    const w = world();
    w.allSafe = true;
    const g = w.spawn(w.requireDef('guard'), ALLY, w.heroX, w.heroY);
    const b = w.spawn(w.requireDef('brute'), ENEMY, w.heroX - 100, w.heroY);
    w.maxHp[b] = w.hp[b] = 1e6;
    run(w, 1);
    w.moveX = 1;
    run(w, 2);
    w.moveX = 0;
    run(w, 2);
    expect(Math.hypot(w.x[g]! - w.heroX, w.y[g]! - w.heroY)).toBeLessThan(w.leash);
  });

  it('menders restore the most hurt minion', () => {
    const w = world();
    w.spawn(w.requireDef('mender'), ALLY, w.heroX, w.heroY);
    const g = w.spawn(w.requireDef('guard'), ALLY, w.heroX, w.heroY);
    w.hp[g] = 50;
    run(w, 5);
    const heal = w.requireDef('mender').actions[0]!.power;
    expect(w.hp[g]).toBeGreaterThanOrEqual(Math.min(50 + heal * 3, w.maxHp[g]!));
  });

  it('guards pull enemies onto themselves', () => {
    const w = world();
    w.allSafe = true;
    const g = w.spawn(w.requireDef('guard'), ALLY, w.heroX + 60, w.heroY);
    const foes = Array.from({ length: 5 }, (_, i) => w.spawn(w.requireDef('grunt'), ENEMY, w.heroX + 110, w.heroY - 40 + i * 20));
    let taunted = false;
    for (let i = 0; i < 300 && !taunted; i++) {
      w.step();
      taunted = foes.filter((e) => w.tauntUntil[e]! > w.tick && w.target[e] === g).length >= 3;
    }
    expect(taunted).toBe(true);
  });

  it('callers respect their summon limit and wisps expire', () => {
    const w = world();
    w.allSafe = true;
    const c = w.spawn(w.requireDef('caller'), ALLY, w.heroX, w.heroY);
    const foe = w.spawn(w.requireDef('brute'), ENEMY, w.heroX + 150, w.heroY);
    run(w, 11);
    expect(w.summons[c]).toBe(3);
    expect(w.allyCount).toBe(5);
    w.kill(foe);
    run(w, 13);
    expect(w.summons[c]).toBe(0);
    expect(w.allyCount).toBe(2);
  });

  it('counts stay right and slots are reused over many deaths', () => {
    const w = world();
    for (let round = 0; round < 100; round++) {
      for (let i = 0; i < 30; i++) w.spawn(w.requireDef('runner'), ENEMY, 100 + i * 5, 100);
      w.step();
      for (let e = 0; e < w.high; e++) if (w.alive[e] && w.faction[e] === ENEMY) w.kill(e);
      w.step();
    }
    expect(w.enemyCount).toBe(0);
    expect(w.high).toBeLessThan(70);
  });

  it('a full pool refuses spawns instead of breaking', () => {
    const w = world();
    for (let i = 0; i < 1100; i++) w.spawn(w.requireDef('runner'), ENEMY, 300, 300);
    expect(w.spawn(w.requireDef('runner'), ENEMY, 300, 300)).toBe(-1);
    w.step();
  });

  it('the hero can fall and come back without minions going astray', () => {
    const w = world();
    const g = w.spawn(w.requireDef('guard'), ALLY, w.heroX, w.heroY);
    w.kill(w.hero);
    run(w, 1);
    expect(w.hero).toBe(-1);
    w.respawnHero();
    run(w, 1);
    expect(w.hero).toBeGreaterThanOrEqual(0);
    expect(w.alive[g]).toBe(1);
  });

  it('enemies get around pillars to reach the hero', () => {
    for (let i = 0; i < 6; i++) {
      const w = world(`p${i}`, makeTestRoom(60, 36, 32, new Rng(`p${i}`)));
      w.allSafe = true;
      const r = new Rng(`q${i}`);
      const foes: number[] = [];
      while (foes.length < 40) {
        const x = r.range(60, w.map.width - 60);
        const y = r.range(60, w.map.height - 60);
        if (!w.map.solidAt(x, y)) foes.push(w.spawn(w.requireDef('grunt'), ENEMY, x, y));
      }
      run(w, 25);
      const lost = foes.filter((e) => Math.hypot(w.x[e]! - w.heroX, w.y[e]! - w.heroY) > 250);
      expect(lost.length).toBe(0);
    }
  });

  it('duels finish with a winner', () => {
    expect(duel(content, { guard: 4, bow: 4 }, { grunt: 4 }, 'd').win).toBe(true);
    expect(duel(content, { bow: 1 }, { brute: 8 }, 'd').win).toBe(false);
  });
});
