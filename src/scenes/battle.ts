import Phaser from 'phaser';
import { DT } from '../core/constants';
import { loadContent } from '../core/content';
import { randomSeed } from '../core/rng';
import { Sandbox, sandboxConfig } from '../core/sandbox';
import { InputRouter } from '../input/input';
import { buildShapeAtlas } from '../render/shapes';
import { aim, fitScreen } from '../render/screen';
import { WorldView } from '../render/worldView';
import { t, world } from '../theme';
import { DebugPanel } from '../ui/debugPanel';
import { Hud } from '../ui/hud';
import { PerfMeter, summarize } from '../ui/perf';

const HERO_RETURN_SECONDS = 3;
const MAX_STEPS_PER_FRAME = 6;

export class BattleScene extends Phaser.Scene {
  sandbox!: Sandbox;
  private readonly content = loadContent();
  private view!: WorldView;
  private router!: InputRouter;
  private hud!: Hud;
  private debug!: DebugPanel;
  private readonly perf = new PerfMeter();
  private seed = randomSeed();
  private accumulator = 0;
  private speed = 1;
  private paused = false;
  private wheel = 0;
  private heroDownFor = 0;
  private lastFrame = 0;
  private statsAt = 0;
  private stress: { elapsed: number; frames: number[] } | null = null;

  constructor() {
    super('battle');
  }

  create(): void {
    buildShapeAtlas(this);
    this.router = new InputRouter(this);
    this.view = new WorldView(this);
    const ui = document.getElementById('ui')!;
    ui.replaceChildren();
    this.hud = new Hud(ui, () => this.setPaused(false));
    this.debug = new DebugPanel(ui, this.content, {
      spawnAlly: (id, n) => this.sandbox.addAllies(id, n),
      spawnEnemy: (id, n) => this.sandbox.addEnemies(id, n),
      reset: (fresh) => this.reset(fresh ? randomSeed() : this.seed),
      clearEnemies: () => this.sandbox.clearEnemies(),
      stress: () => this.startStress(),
      setWaves: (on) => (this.sandbox.wavesOn = on),
      setHeroSafe: (on) => (this.sandbox.world.heroSafe = on),
      setAllSafe: (on) => (this.sandbox.world.allSafe = on),
      setLeash: (on) => (this.view.showLeash = on),
      setSpeed: (n) => (this.speed = n),
    });

    let frameStart = 0;
    this.game.events.on(Phaser.Core.Events.PRE_STEP, () => (frameStart = performance.now()));
    this.game.events.on(Phaser.Core.Events.POST_RENDER, () => this.perf.cpuFrame(performance.now() - frameStart));
    this.game.events.on(Phaser.Core.Events.HIDDEN, () => {
      this.voidStress();
      this.setPaused(true);
    });
    this.reset(this.seed);
  }

  override update(): void {
    const now = performance.now();
    const real = this.lastFrame ? now - this.lastFrame : 16;
    this.lastFrame = now;
    this.perf.frame(real);

    this.router.poll();
    if (this.router.takePause()) this.setPaused(!this.paused);
    const wheel = this.router.takeZoom();
    if (wheel) this.wheel = Phaser.Math.Clamp(this.wheel + wheel, -7, 7);

    const dt = this.paused ? 0 : Math.min(real / 1000, 0.1) * this.speed;
    this.advance(dt);
    this.view.draw(this.accumulator / DT, dt);
    this.updateCamera();
    if (this.stress) this.updateStress(real);

    this.updateHero(dt);
    if (now >= this.statsAt) {
      this.statsAt = now + 250;
      const w = this.sandbox.world;
      this.debug.update({
        ...this.perf.read(), allies: Math.max(0, w.allyCount - (w.hero >= 0 ? 1 : 0)),
        enemies: w.enemyCount, shots: w.shotCount, seed: this.seed,
      });
      this.hud.setWave(this.stress ? 0 : this.sandbox.wave);
    }
  }

  private advance(dt: number): void {
    const w = this.sandbox.world;
    w.moveX = this.router.moveX;
    w.moveY = this.router.moveY;
    this.accumulator += dt;
    for (let n = 0; this.accumulator >= DT; n++) {
      if (n >= MAX_STEPS_PER_FRAME) {
        this.accumulator = 0; // hopelessly behind: slow down rather than spiral
        break;
      }
      this.accumulator -= DT;
      const start = performance.now();
      this.sandbox.step();
      this.perf.logicStep(performance.now() - start);
      this.view.consumeEvents();
      this.sandbox.world.clearEvents();
    }
  }

  private updateHero(dt: number): void {
    const w = this.sandbox.world;
    if (w.hero >= 0) {
      this.heroDownFor = 0;
      this.hud.setBanner('');
      return;
    }
    this.heroDownFor += dt;
    const left = HERO_RETURN_SECONDS - this.heroDownFor;
    if (left <= 0) w.respawnHero();
    else this.hud.setBanner(t('hud.heroDown', { seconds: Math.ceil(left) }));
  }

  private updateCamera(): void {
    const cam = this.cameras.main;
    const { map } = this.sandbox.world;
    this.view.gloomy = !this.stress;
    if (this.stress) {
      fitScreen(this.game, true);
      const { width, height } = this.scale;
      // show the whole room, so all 400 units really are on screen
      cam.setZoom(Math.min(width / map.width, height / map.height));
      cam.centerOn(map.width / 2, map.height / 2);
      return;
    }
    const hero = this.view.heroPosition(this.accumulator / DT);
    aim(cam, this.game, hero.x, hero.y, hero, this.wheel);
  }

  private reset(seed: string): void {
    this.seed = seed;
    this.stress = null;
    this.accumulator = 0;
    this.sandbox = new Sandbox(this.content, seed);
    this.sandbox.wavesOn = this.debug.waves.checked;
    this.sandbox.world.heroSafe = this.debug.heroSafe.checked;
    this.sandbox.world.allSafe = this.debug.allSafe.checked;
    this.view.setWorld(this.sandbox.world);
    this.view.setTune(Object.keys(world().tunes ?? {})[0] ?? '');
    this.debug.setResult('');
  }

  private setPaused(on: boolean): void {
    if (on) this.voidStress();
    this.paused = on;
    this.hud.setPaused(on);
  }

  private startStress(): void {
    this.reset(this.seed);
    this.setPaused(false);
    this.speed = 1;
    this.debug.markSpeed(1);
    this.sandbox.startStress();
    this.stress = { elapsed: 0, frames: [] };
  }

  private voidStress(): void {
    if (!this.stress) return;
    this.finishStress();
    this.debug.setResult(t('debug.stressVoid'));
  }

  private finishStress(): void {
    this.stress = null;
    this.reset(this.seed);
  }

  private updateStress(real: number): void {
    const s = this.stress!;
    const { warmupSeconds, measureSeconds } = sandboxConfig.stress;
    s.elapsed += real / 1000;
    if (s.elapsed > warmupSeconds) s.frames.push(real);
    const left = warmupSeconds + measureSeconds - s.elapsed;
    if (left > 0) {
      this.debug.setResult(t('debug.stressRunning', { seconds: Math.ceil(left) }));
      return;
    }
    const { fps, p99 } = summarize(s.frames);
    const w = this.sandbox.world;
    const a = w.allyCount - 1;
    const e = w.enemyCount;
    const pass = fps >= 58;
    this.finishStress();
    this.debug.setResult(t(pass ? 'debug.stressPass' : 'debug.stressFail', { fps: fps.toFixed(1), p99: p99.toFixed(1), a, e }), pass ? 'pass' : 'fail');
  }
}
