import type { Content } from '../core/content';
import { sandboxConfig } from '../core/sandbox';
import { nameOf, spriteFor, t } from '../theme';
import { button, checkbox, el } from './dom';
import { setText } from './hud';

export interface DebugActions {
  spawnAlly(id: string, n: number): void;
  spawnEnemy(id: string, n: number): void;
  reset(newSeed: boolean): void;
  clearEnemies(): void;
  stress(): void;
  setWaves(on: boolean): void;
  setHeroSafe(on: boolean): void;
  setAllSafe(on: boolean): void;
  setLeash(on: boolean): void;
  setSpeed(n: number): void;
}

export interface DebugStats {
  fps: number; p99: number; logic: number; cpu: number;
  allies: number; enemies: number; shots: number; seed: string;
}

export class DebugPanel {
  readonly waves: HTMLInputElement;
  readonly heroSafe: HTMLInputElement;
  readonly allSafe: HTMLInputElement;
  private readonly values = {} as Record<keyof DebugStats, HTMLElement>;
  private readonly result = el('p', { className: 'result' });
  private readonly speeds: HTMLButtonElement[];

  constructor(root: HTMLElement, content: Content, on: DebugActions) {
    const stats = el('dl');
    const stat = (key: keyof DebugStats, label: string) => {
      this.values[key] = el('dd', { className: key });
      stats.append(el('dt', {}, label), this.values[key]);
    };
    stat('fps', t('debug.fps'));
    stat('p99', t('debug.frameP99'));
    stat('logic', t('debug.simMs'));
    stat('cpu', t('debug.cpuMs'));
    stat('allies', t('debug.allies'));
    stat('enemies', t('debug.enemies'));
    stat('shots', t('debug.shots'));
    stat('seed', t('debug.seed'));

    const row = (id: string, amounts: number[], spawn: (id: string, n: number) => void) => {
      const dot = el('span', { className: 'dot' });
      dot.style.background = spriteFor(id).color;
      return el('div', { className: 'row' },
        el('span', { className: 'name' }, dot, nameOf(id)),
        ...amounts.map((n) => {
          const b = button(t('debug.add', { n }), () => spawn(id, n));
          b.ariaLabel = `${nameOf(id)} ${t('debug.add', { n })}`;
          return b;
        }));
    };

    const waves = checkbox(t('debug.waves'), true, on.setWaves);
    const heroSafe = checkbox(t('debug.heroSafe'), false, on.setHeroSafe);
    const allSafe = checkbox(t('debug.allSafe'), false, on.setAllSafe);
    const leash = checkbox(t('debug.leash'), false, on.setLeash);
    this.waves = waves.input;
    this.heroSafe = heroSafe.input;
    this.allSafe = allSafe.input;
    this.speeds = [0.5, 1, 2, 4].map((n) => button(t('debug.speed', { n }).replace(/^\D+/, ''), () => {
      on.setSpeed(n);
      this.markSpeed(n);
    }));
    this.speeds.forEach((b, i) => (b.ariaLabel = t('debug.speed', { n: [0.5, 1, 2, 4][i]! })));
    this.markSpeed(1);

    const { allyCount: a, enemyCount: e } = sandboxConfig.stress;
    const panel = el('div', { className: 'panel debug' },
      stats,
      el('h2', {}, t('debug.scenario')),
      button(t('debug.stress', { a, e }), on.stress, 'wide primary'),
      el('div', { className: 'buttons' },
        button(t('debug.reset'), () => on.reset(false)),
        button(t('debug.newSeed'), () => on.reset(true)),
        button(t('debug.clearEnemies'), on.clearEnemies)),
      this.result,
      el('h2', {}, t('debug.spawnAllies')),
      ...content.units.filter((u) => !u.summonOnly).map((u) => row(u.id, [1, 10], on.spawnAlly)),
      el('h2', {}, t('debug.spawnEnemies')),
      ...content.enemies.map((u) => row(u.id, [5, 25], on.spawnEnemy)),
      el('h2', {}, t('debug.options')),
      el('div', { className: 'buttons' }, ...this.speeds),
      waves.node, heroSafe.node, allSafe.node, leash.node);

    const toggle = button(t('debug.hide'), () => {
      panel.hidden = !panel.hidden;
      toggle.textContent = t(panel.hidden ? 'debug.show' : 'debug.hide');
    });
    root.append(el('div', { className: 'debug-wrap' }, toggle, panel));
  }

  markSpeed(n: number): void {
    this.speeds.forEach((b, i) => (b.ariaPressed = String([0.5, 1, 2, 4][i] === n)));
  }

  setResult(text: string, kind: '' | 'pass' | 'fail' = ''): void {
    setText(this.result, text);
    this.result.className = `result ${kind}`;
  }

  update(s: DebugStats): void {
    const ms = (n: number) => t('debug.ms', { n: n.toFixed(1) });
    setText(this.values.fps, s.fps.toFixed(0));
    setText(this.values.p99, ms(s.p99));
    setText(this.values.logic, t('debug.ms', { n: s.logic.toFixed(2) }));
    setText(this.values.cpu, ms(s.cpu));
    setText(this.values.allies, String(s.allies));
    setText(this.values.enemies, String(s.enemies));
    setText(this.values.shots, String(s.shots));
    setText(this.values.seed, s.seed);
  }
}
