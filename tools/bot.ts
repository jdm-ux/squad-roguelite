import { ENEMY, TICK_RATE } from '../src/core/constants';
import { FlowField } from '../src/core/flow';
import { Rng } from '../src/core/rng';
import { type Run, type Thing } from '../src/core/run';

/** A plain, careful player: clears rooms, buys pairs, steps away from trouble. Used for balance and tests. */
export class Bot {
  moveX = 0;
  moveY = 0;
  private path: FlowField | null = null;
  private floor = -1;
  private visited = new Set<number>();
  private goal: { x: number; y: number } | null = null;
  private readonly rng: Rng;

  constructor(private readonly run: Run, private readonly opts: { /** Only buys these. */ only?: string[]; /** Leaves once danger reaches this. */ patience?: number; /** Where there is a meter: stays until then, even with every room cleared. */ linger?: boolean; /** Prefers units of these synergies. */ focus?: string[]; /** Plays only this tune. */ tune?: string; /** What to do with parts; by default the first suggestion. */ weld?: 'never' | 'random' } = {}) {
    this.rng = new Rng(`${run.seed}/bot`);
  }

  step(): void {
    const { run } = this;
    if (run.state === 'shrine') {
      const open = run.deals.map((_, i) => i).filter((i) => run.canDeal(i));
      run.deal(open.length ? this.rng.pick(open) : -1);
    }
    if (run.state === 'choosing') run.chooseLoot(this.rng.int(run.choices.length));
    if (run.world.tick % 15 === 0) {
      this.shop();
      this.music();
      this.weld();
    }
    if (run.world.tick % 5 === 0) this.think();
    run.step(this.moveX, this.moveY);
  }

  private music(): void {
    const { run } = this;
    if (!run.tunes.length) return;
    const play = (id: string) => run.play(run.tunes.findIndex((x) => x.id === id));
    if (this.opts.tune) return void play(this.opts.tune);
    const w = run.world;
    let foes = 0, hp = 0, max = 0;
    for (let e = 0; e < w.high; e++) {
      if (!w.alive[e]) continue;
      if (w.faction[e] === ENEMY) {
        if (w.awake[e] && Math.hypot(w.x[e]! - w.heroX, w.y[e]! - w.heroY) < 330) foes += w.radius[e]! / 10;
      } else if (e !== w.hero && !w.expiresAt[e]) {
        hp += w.hp[e]!;
        max += w.maxHp[e]!;
      }
    }
    const down = run.squad.filter((m) => !run.onField(m)).length / run.squad.length;
    if (down > (foes > 0 ? 0.45 : 0)) play('lament');
    else if (run.bossAwake && w.hazards.some((h) => h.warn && Math.hypot(h.x - w.heroX, h.y - w.heroY) < h.radius + 60)) play('march');
    else if (foes > 0 && (hp < max * 0.5 || (w.hero >= 0 && w.hp[w.hero]! < w.maxHp[w.hero]! * (run.bossAwake ? 0.9 : 0.7)))) play('march');
    else play('reel');
  }

  private weld(): void {
    const { run } = this;
    if (this.opts.weld === 'never') return;
    while (run.hold.length) {
      const free = run.squad.filter((m) => run.freeSlots(m) > 0);
      if (!free.length) return;
      run.weld((this.opts.weld === 'random' ? this.rng.pick(free) : run.suggested[0]!).uid);
    }
  }

  private shop(): void {
    const { run } = this;
    const count = (unit: string) => run.squad.filter((m) => m.unit === unit && m.tier === 1).length;
    for (;;) {
      const wants = run.offers
        .map((o, i) => ({ i, o, n: count(o.unit) }))
        .filter(({ i, o }) => run.canBuy(i) && (!this.opts.only || this.opts.only.includes(o.unit)))
        // near the cap, only buy what is heading for a merge
        .filter(({ n }) => run.squad.length < run.rules.squadCap - 3 || n > 0)
        .filter(({ o }) => !this.opts.focus || this.taste(o.unit) > 0 || run.squad.length < 6)
        .sort((a, b) => b.n + this.taste(b.o.unit) - a.n - this.taste(a.o.unit));
      if (!wants.length) break;
      run.buy(wants[0]!.i);
    }
    if (run.gold >= run.rerollCost + 7) run.reroll();
  }

  private taste(unit: string): number {
    const groups = this.run.content.byId.get(unit)!.groups;
    return (this.opts.focus ?? []).filter((f) => groups.includes(f)).length * 3;
  }

  private think(): void {
    const { run } = this;
    const w = run.world;
    // drive off when the street gets too hot, or there is nothing left to see
    if (run.setting.meter && run.canCall && run.danger >= (this.opts.patience ?? 6)) run.leave();
    if (this.floor !== run.floorIndex) {
      this.floor = run.floorIndex;
      this.visited = new Set([run.plan.start.index]);
      this.path = new FlowField(run.plan.map);
      this.goal = null;
    }
    this.moveX = this.moveY = 0;
    for (const h of w.hazards) {
      const dx = w.heroX - h.x, dy = w.heroY - h.y;
      if (h.warn && dx * dx + dy * dy < (h.radius + 25) ** 2) return this.head(dx || 1, dy);
    }
    let near = Infinity, nx = 0, ny = 0;
    for (let e = 0; e < w.high; e++) {
      if (!w.alive[e] || w.faction[e] !== ENEMY || !w.awake[e] || !w.seesHero[e]) continue;
      const dx = w.heroX - w.x[e]!, dy = w.heroY - w.y[e]!;
      const d = Math.hypot(dx, dy) - w.radius[e]!;
      if (d < near) { near = d; nx = dx; ny = dy; }
    }
    if (run.cab && (run.cabWait > 0 || near > 60)) return this.near(run.cab, run.cabWait > 0 ? 20 : 0);
    if (near < 95) return this.head(nx, ny);
    if (near < 260) return;
    // let most of the squad recover before opening the next room
    if (run.danger < 7 && run.squad.filter((m) => run.onField(m)).length < run.squad.length * 0.7) return;

    const rooms = run.plan.rooms;
    for (const r of rooms) if (Math.hypot(r.x - w.heroX, r.y - w.heroY) < 60) this.visited.add(r.index);
    const impatient = run.danger > (this.opts.patience ?? 99);
    const exit = run.plan.exit;
    let options: { x: number; y: number }[] = [];
    if (!impatient) {
      options = [
        ...rooms.filter((r) => (r !== exit || (run.setting.meter && !run.lastFloor)) && !this.visited.has(r.index)),
        ...run.things.filter((t: Thing) => !t.used && t.kind !== 'exit'),
      ];
    }
    if (!options.length) {
      if (this.opts.linger && run.setting.meter && !run.lastFloor) return;
      if (run.leave()) return;
      options = run.setting.meter && !run.lastFloor ? [run.plan.start] : [exit];
    }
    if (!this.goal || !options.includes(this.goal)) this.goal = options.reduce((a, b) => (w.flow.distanceAt(a.x, a.y) <= w.flow.distanceAt(b.x, b.y) ? a : b));
    this.path!.aimAt(this.goal.x, this.goal.y);
    this.path!.direction(w.heroX, w.heroY);
    if (this.path!.dx || this.path!.dy) this.head(this.path!.dx, this.path!.dy);
    else this.head(this.goal.x - w.heroX, this.goal.y - w.heroY);
  }

  private near(p: { x: number; y: number }, enough: number): void {
    const dx = p.x - this.run.world.heroX, dy = p.y - this.run.world.heroY;
    if (Math.hypot(dx, dy) > enough) this.head(dx, dy);
  }

  private head(dx: number, dy: number): void {
    const d = Math.hypot(dx, dy) || 1;
    this.moveX = dx / d;
    this.moveY = dy / d;
  }
}

export function playRun(run: Run, opts: ConstructorParameters<typeof Bot>[1] = {}, maxMinutes = 25): void {
  const bot = new Bot(run, opts);
  while (run.state !== 'won' && run.state !== 'lost' && run.stats.ticks < maxMinutes * 60 * TICK_RATE) bot.step();
}
