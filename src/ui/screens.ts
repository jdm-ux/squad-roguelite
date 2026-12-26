import type { Run } from '../core/run';
import { rules } from '../core/run';
import { TICK_RATE } from '../core/constants';
import { iconUrl } from '../render/shapes';
import { aboutOf, howToPlay, nameOf, t } from '../theme';
import { button, el } from './dom';

/** Full-screen menus. Only one is open at a time. */
export class Screens {
  private open: HTMLElement | null = null;
  constructor(private readonly root: HTMLElement) {}

  get isOpen(): boolean { return this.open !== null; }

  close(): void {
    this.open?.remove();
    this.open = null;
  }

  private show(className: string, ...children: (Node | string)[]): void {
    this.close();
    this.open = el('div', { className: `screen ${className}`, role: 'dialog' }, ...children);
    this.root.append(this.open);
  }

  title(onStart: (seed: string) => void, onCrowd: () => void): void {
    const seed = el('input', { type: 'text', id: 'seed', maxLength: 24, placeholder: t('title.seed'), ariaLabel: t('title.seed'), autocomplete: 'off', spellcheck: false });
    this.show('title', el('h1', {}, t('title.game')),
      el('ul', {}, ...howToPlay.map((line) => el('li', {}, line))),
      button(t('title.start'), () => onStart(seed.value.trim()), 'primary big'),
      el('div', { className: 'row-line' }, seed, button(t('title.crowd'), onCrowd)));
  }

  loot(run: Run, onPick: (i: number) => void): void {
    this.show('choose', el('h1', {}, t('run.chooseTitle')),
      el('div', { className: 'choices' }, ...run.choices.map((item, i) => {
        const b = button('', () => onPick(i), 'choice');
        b.append(el('img', { src: iconUrl(item.id), alt: '' }), el('strong', {}, nameOf(item.id)), el('span', {}, aboutOf(item.id)));
        return b;
      })),
      button(t('run.skip', { n: rules.lootSkipGold }), () => onPick(-1)));
  }

  end(run: Run, on: { again(): void; same(): void; title(): void }): void {
    const won = run.state === 'won';
    const s = Math.floor(run.stats.ticks / TICK_RATE);
    const stats: [string, string | number][] = [
      [t('end.time'), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`],
      [t('end.floor'), `${run.floorIndex + 1} / ${run.dungeon.floors.length}`],
      [t('end.kills'), run.stats.kills], [t('end.gold'), run.stats.gold], [t('end.merges'), run.stats.merges], [t('end.seed'), run.seed],
    ];
    const strip = (ids: [string, number][]) => el('div', { className: 'strip' }, ...ids.map(([id, tier]) => {
      const box = el('span', { className: 'member', title: nameOf(id) }, el('img', { src: iconUrl(id), alt: nameOf(id), className: 'icon' }));
      box.append(el('span', { className: 'pips' }, '●'.repeat(tier - 1)));
      return box;
    }));
    this.show(won ? 'end won' : 'end lost', el('h1', {}, t(won ? 'end.won' : 'end.lost')),
      el('dl', {}, ...stats.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])),
      strip(run.squad.map((m): [string, number] => [m.unit, m.tier])), strip(run.loot.map((l): [string, number] => [l.id, 1])),
      el('div', { className: 'row-line' }, button(t('end.again'), on.again, 'primary big'), button(t('end.same'), on.same), button(t('end.title'), on.title)));
  }
}
