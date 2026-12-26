import config from '../content/sandbox.json';
import { ALLY, ENEMY, TICK_RATE } from './constants';
import type { Content } from './content';
import { Rng } from './rng';
import { makeTestRoom } from './tilemap';
import { World } from './world';

type Counts = Record<string, number>;

/** Phase 1 test room: a world plus enemy waves and the speed-test scenario. */
export class Sandbox {
  readonly world: World;
  readonly rng: Rng;
  wavesOn = true;
  wave = 0;
  private nextWaveTick: number;
  /** While set, both armies are topped up to these totals. */
  private hold: { allies: number; enemies: number } | null = null;

  constructor(readonly content: Content, readonly seed: string) {
    const root = new Rng(seed);
    this.rng = root.fork('spawns');
    const { cols, rows, tile } = config.map;
    this.world = new World(content, makeTestRoom(cols, rows, tile, root.fork('map')), root.fork('combat'));
    this.nextWaveTick = Math.round(config.waves.firstDelay * TICK_RATE);
    this.addSquad(config.startSquad);
  }

  step(): void {
    if (this.hold) this.topUp();
    else if (this.wavesOn && this.world.tick >= this.nextWaveTick) this.spawnWave();
    this.world.step();
  }

  addSquad(counts: Counts): void {
    for (const [id, n] of Object.entries(counts)) this.addAllies(id, n);
  }

  addAllies(id: string, n: number): void {
    const w = this.world;
    const def = w.requireDef(id);
    const spread = 40 + w.formationRadius;
    for (let i = 0; i < n; i++) {
      const [x, y] = this.openSpot(def.radius, () => [
        w.heroX + this.rng.range(-spread, spread),
        w.heroY + this.rng.range(-spread, spread),
      ]);
      w.spawn(def, ALLY, x, y);
    }
  }

  /** Enemies arrive in a clump some way from the hero, or scattered when spread is large. */
  addEnemies(id: string, n: number, spread = 70): void {
    const w = this.world;
    const def = w.requireDef(id);
    const [cx, cy] = this.openSpot(def.radius, () => [this.rng.range(0, w.map.width), this.rng.range(0, w.map.height)], 380);
    for (let i = 0; i < n; i++) {
      const [x, y] = this.openSpot(def.radius, () => [
        cx + this.rng.range(-spread, spread),
        cy + this.rng.range(-spread, spread),
      ]);
      w.spawn(def, ENEMY, x, y);
    }
  }

  clearEnemies(): void {
    const w = this.world;
    for (let e = 0; e < w.high; e++) if (w.alive[e] && w.faction[e] === ENEMY) w.kill(e);
  }

  /** 100 minions against 300 enemies, nobody dies, counts held steady. */
  startStress(): void {
    const w = this.world;
    this.clearEnemies();
    for (let e = 0; e < w.high; e++) if (w.alive[e] && e !== w.hero) w.kill(e);
    w.allSafe = true;
    w.heroSafe = true;
    this.addSquad(config.stress.allies);
    for (const [id, n] of Object.entries(config.stress.enemies)) this.addEnemies(id, n, 900);
    this.hold = { allies: config.stress.allyCount + 1, enemies: config.stress.enemyCount };
  }

  stopStress(): void {
    this.hold = null;
    this.world.allSafe = false;
    this.world.heroSafe = false;
  }

  private topUp(): void {
    const w = this.world;
    const missing = Math.min(10, this.hold!.enemies - w.enemyCount);
    if (missing > 0) this.addEnemies('grunt', missing, 300);
    const short = Math.min(10, this.hold!.allies - w.allyCount);
    if (short > 0) this.addAllies('blade', short);
  }

  private spawnWave(): void {
    const { interval, baseBudget, budgetPerWave, maxAlive } = config.waves;
    const costs: Counts = config.waves.costs;
    const unlock: Counts = config.waves.unlockWave;
    this.wave++;
    this.nextWaveTick = this.world.tick + Math.round(interval * TICK_RATE);
    let budget = baseBudget + budgetPerWave * this.wave;
    while (budget > 0 && this.world.enemyCount < maxAlive) {
      const open = Object.keys(costs).filter((id) => unlock[id]! <= this.wave && costs[id]! <= budget);
      if (!open.length) break;
      const id = this.rng.pick(open);
      const n = Math.min(1 + this.rng.int(6), Math.floor(budget / costs[id]!), maxAlive - this.world.enemyCount);
      budget -= n * costs[id]!;
      this.addEnemies(id, n);
    }
  }

  /** Try random points until one is on open floor (and far enough from the hero). */
  private openSpot(radius: number, propose: () => [number, number], minHeroDist = 0): [number, number] {
    const { map, heroX, heroY } = this.world;
    for (let i = 0; i < 40; i++) {
      const [x, y] = propose();
      const near = (x - heroX) ** 2 + (y - heroY) ** 2 < minHeroDist ** 2;
      const blocked =
        map.solidAt(x - radius, y - radius) || map.solidAt(x + radius, y - radius) ||
        map.solidAt(x - radius, y + radius) || map.solidAt(x + radius, y + radius);
      if (!near && !blocked) return [x, y];
    }
    return [map.width / 2, map.height / 2];
  }
}

export const sandboxConfig = config;
