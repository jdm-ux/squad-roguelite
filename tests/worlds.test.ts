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
