import Phaser from 'phaser';
import { DT } from '../core/constants';
import { loadContent } from '../core/content';
import { randomSeed } from '../core/rng';
import { Run } from '../core/run';
import type { World } from '../core/world';
import { InputRouter, type Command } from '../input/input';
import { buildShapeAtlas } from '../render/shapes';
import { loadArt } from '../render/art';
import { aim, fitScreen } from '../render/screen';
import { WorldView } from '../render/worldView';
import { colors, HUB, useWorld, world } from '../theme';
import { dressUi } from '../ui/dom';
import { RunHud } from '../ui/runHud';
import { Screens } from '../ui/screens';

const MAX_STEPS_PER_FRAME = 6;

/** Title screen, a run, and its ending. */
export class RunScene extends Phaser.Scene {
  run: Run | null = null;
  private readonly content = loadContent();
  private view!: WorldView;
  private router!: InputRouter;
  private screens!: Screens;
  private hud: RunHud | null = null;
  private hudRoot!: HTMLElement;
  private shownWorld: World | null = null;
  private perks: string[] = [];
  private accumulator = 0;
  private lastFrame = 0;
  private paused = false;
  private wheel = 0;
  private camX = 0;
  private camY = 0;
  private hudAt = 0;
  private mapAt = 0;

  constructor() {
    super('run');
  }

  create(): void {
    buildShapeAtlas(this);
    fitScreen(this.game);
    this.router = new InputRouter(this);
    this.view = new WorldView(this);
    const ui = document.getElementById('ui')!;
    ui.replaceChildren();
    this.hudRoot = ui.appendChild(document.createElement('div'));
    this.screens = new Screens(ui);
    const onHidden = () => this.setPaused(true);
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden));
    this.showHub();
  }

  /** The cab: choose where to go. */
  private showHub(): void {
    this.run = null;
    this.hud = null;
    this.shownWorld = null;
    this.hudRoot.replaceChildren();
    useWorld(HUB);
    dressUi();
    fitScreen(this.game);
    this.screens.hub((id) => this.changeWorld(id));
  }

  private changeWorld(id: string): void {
    useWorld(id);
    dressUi();
    fitScreen(this.game);
    this.cameras.main.setBackgroundColor(colors.background);
    loadArt(this, () => this.showTitle());
  }

  private showTitle(): void {
    this.run = null;
    this.shownWorld = null;
    this.hud = null;
    this.hudRoot.replaceChildren();
    this.screens.title((seed) => this.choosePerks(seed), () => {
      this.screens.close();
      this.scene.start('battle');
    }, () => this.showHub());
  }

  private choosePerks(seed: string): void {
    this.run = null;
    this.hud = null;
    this.hudRoot.replaceChildren();
    this.screens.perks(this.perks, (ids) => {
      this.perks = ids;
      this.begin(seed || randomSeed());
    }, () => this.showTitle());
  }

  begin(seed: string): void {
    this.screens.close();
    this.hudRoot.replaceChildren();
    this.run = new Run(this.content, seed, world().id, undefined, this.perks);
    this.accumulator = 0;
    this.paused = false;
    this.router.takeCommands();
    this.router.takePause();
    this.hud = new RunHud(this.hudRoot, {
      buy: (i) => this.command(`buy${i + 1}` as Command),
      reroll: () => this.command('reroll'),
      sell: (uid) => this.run?.sell(uid),
      weld: (uid) => this.run?.weld(uid),
      strip: (uid) => this.run?.strip(uid),
      leave: () => this.command('leave'),
      tune: (i) => this.command(`tune${i + 1}` as Command),
      resume: () => this.setPaused(false),
      quit: () => this.showTitle(),
    });
  }

  private setPaused(on: boolean): void {
    if (!this.run || this.run.state !== 'playing') return;
    this.paused = on;
    this.hud?.setPaused(on);
  }

  private command(c: Command): void {
    const { run } = this;
    if (!run || run.state === 'won' || run.state === 'lost') return;
    if (c === 'reroll') run.reroll();
    else if (c === 'leave') {
      if (!this.paused) run.leave();
    } else if (c.startsWith('tune')) run.order(Number(c.slice(4)) - 1);
    else run.buy(Number(c.slice(3)) - 1);
    this.hudAt = 0;
  }

  override update(): void {
    const now = performance.now();
    const real = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.1) : 0.016;
    this.lastFrame = now;
    this.router.poll();
    const { run, hud } = this;
    if (!run || !hud) return;

    if (this.router.takePause()) this.setPaused(!this.paused);
    for (const c of this.router.takeCommands()) this.command(c);
    const wheel = this.router.takeZoom();
    if (wheel) this.wheel = Phaser.Math.Clamp(this.wheel + wheel, -5, 5);

    const live = !this.paused && run.state === 'playing';
    const dt = live ? real : 0;
    this.accumulator += dt;
    this.syncWorld();
    for (let n = 0; this.accumulator >= DT; n++) {
      if (n >= MAX_STEPS_PER_FRAME) {
        this.accumulator = 0;
        break;
      }
      this.accumulator -= DT;
      run.step(this.router.moveX, this.router.moveY);
      this.view.consumeEvents();
      run.world.clearEvents();
    }
    // buying while paused still deserves its effect
    this.view.consumeEvents();
    run.world.clearEvents();

    this.view.setTune(run.tunes[run.tune]?.id ?? '');
    this.view.ride = run.cab;
    this.view.draw(this.accumulator / DT, dt);
    this.moveCamera(real);
    if (now >= this.hudAt) {
      this.hudAt = now + 100;
      hud.update(run);
    }
    if (now >= this.mapAt) {
      this.mapAt = now + 250;
      hud.drawMap(run);
    }
    if (!this.screens.isOpen) this.openScreenFor(run);
  }

  private openScreenFor(run: Run): void {
    if (run.state === 'shrine') {
      this.screens.shrine(run, (i) => {
        run.deal(i);
        this.screens.close();
        this.hudAt = 0;
      });
    } else if (run.state === 'choosing') {
      this.screens.loot(run, (i) => {
        run.chooseLoot(i);
        this.screens.close();
        this.hudAt = 0;
      });
    } else if (run.state === 'won' || run.state === 'lost') {
      this.screens.end(run, { again: () => this.choosePerks(''), same: () => this.begin(run.seed), title: () => this.showTitle() });
    }
  }

  /** A new floor is a new World: point the renderer and camera at it. */
  private syncWorld(): void {
    const w = this.run!.world;
    if (w === this.shownWorld) return;
    this.shownWorld = w;
    this.view.setWorld(w, this.run!.things, this.run!.plan.rooms);
    this.camX = w.heroX;
    this.camY = w.heroY;
    this.mapAt = 0;
  }

  private moveCamera(real: number): void {
    const cam = this.cameras.main;
    const hero = this.view.heroPosition(this.accumulator / DT);
    const k = 1 - Math.exp(-real * 9);
    this.camX += (hero.x - this.camX) * k;
    this.camY += (hero.y - this.camY) * k;
    // the shop covers the bottom edge, so the hero sits a little above centre
    aim(cam, this.game, this.camX, this.camY, hero, this.wheel, 0.085);
  }
}
