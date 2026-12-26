import type { Run } from '../core/run';
import { perkList, rules } from '../core/run';
import { TICK_RATE } from '../core/constants';
import { iconUrl } from '../render/shapes';
import { aboutOf, howToPlay, nameOf, t, worldThemes } from '../theme';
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

  /** The driver's seat: every world is a place to drive to. */
  hub(onWorld: (id: string) => void): void {
    const card = (name: string, note: string, art?: string) => {
      const face = el('span', { className: 'view' });
      if (art) face.style.backgroundImage = `url("${new URL(art, document.baseURI).href}")`;
      return [face, el('strong', {}, name), el('span', {}, note)];
    };
    const open = worldThemes.filter((w) => w.art).map((w) => {
      const b = button('', () => onWorld(w.id), 'stop');
      b.ariaLabel = t(`title.${w.id}`);
      b.append(...card(t(`title.${w.id}`), t(`hub.${w.id}`), w.art!.title));
      return b;
    });
    const closed = ['fever', 'window'].map((id) => el('div', { className: 'stop closed' }, ...card(t(`hub.${id}`), t('hub.closed'))));
    this.show('hub', el('h1', {}, t('hub.title')), el('div', { className: 'stops' }, ...open, ...closed), button(t('hub.plain'), () => onWorld('plain'), 'quiet'));
  }

  title(onStart: (seed: string) => void, onCrowd: () => void, onHub: () => void): void {
    const seed = el('input', { type: 'text', id: 'seed', maxLength: 24, placeholder: t('title.seed'), ariaLabel: t('title.seed'), autocomplete: 'off', spellcheck: false });
    this.show('title', el('h1', {}, t('title.game')), el('p', { className: 'tag' }, t('title.tag')),
      el('ul', {}, ...howToPlay().map((line) => el('li', {}, line))),
      button(t('title.start'), () => onStart(seed.value.trim()), 'primary big'),
      el('div', { className: 'row-line' }, seed, button(t('title.crowd'), onCrowd)),
      button(t('title.toHub'), onHub));
  }

  /** Pick perks, then go. `last` keeps the previous choice, so replaying is quick. */
  perks(last: string[], onGo: (ids: string[]) => void, onBack: () => void): void {
    const picked = new Set(last);
    const max = rules.perkPicks;
    const count = el('p');
    const go = button(t('perks.go'), () => onGo([...picked]), 'primary big');
    const cards = perkList.map((p) => {
      const b = button('', () => {
        if (picked.has(p.id)) picked.delete(p.id);
        else {
          if (picked.size >= max) picked.delete([...picked][0]!); // the oldest pick makes way
          picked.add(p.id);
        }
        sync();
      }, 'perk');
      b.append(el('strong', {}, nameOf(p.id)), el('span', {}, aboutOf(p.id)));
      return { id: p.id, b };
    });
    const sync = () => {
      for (const c of cards) c.b.ariaPressed = String(picked.has(c.id));
      count.textContent = t('perks.picked', { n: picked.size, max });
      go.disabled = picked.size < max;
    };
    sync();
    this.show('perks', el('h1', {}, t('perks.title', { n: max })), el('div', { className: 'perk-grid' }, ...cards.map((c) => c.b)),
      count, el('div', { className: 'row-line' }, go, button(t('perks.back'), onBack)));
  }

  shrine(run: Run, onPick: (i: number) => void): void {
    this.show('choose', el('h1', {}, t('shrine.title')),
      el('div', { className: 'choices' }, ...run.deals.map((d, i) => {
        const b = button('', () => onPick(i), 'choice deal');
        b.disabled = !run.canDeal(i);
        b.append(el('strong', {}, nameOf(d.id)), el('span', {}, aboutOf(d.id)));
        return b;
      })),
      button(t('shrine.leave'), () => onPick(-1)));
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
      [t('end.kills'), run.stats.kills], [t('end.gold'), run.stats.gold], [t('end.merges'), run.stats.merges], ...(run.setting.meter ? [[t('end.fares'), run.stats.fares] as [string, number]] : []), [t('end.seed'), run.seed],
    ];
    const strip = (ids: [string, number][]) => el('div', { className: 'strip' }, ...ids.map(([id, tier]) => {
      const box = el('span', { className: 'member', title: nameOf(id) }, el('img', { src: iconUrl(id), alt: nameOf(id), className: 'icon' }));
      box.append(el('span', { className: 'pips' }, '●'.repeat(tier - 1)));
      return box;
    }));
    this.show(won ? 'end won' : 'end lost', el('h1', {}, t(won ? 'end.won' : 'end.lost')),
      el('dl', {}, ...stats.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])),
      strip(run.squad.map((m): [string, number] => [m.unit, m.tier])), strip(run.loot.map((l): [string, number] => [l.id, 1])),
      el('p', { className: 'used-perks' }, run.perks.map((p) => nameOf(p.id)).join(', ')),
      el('div', { className: 'row-line' }, button(t('end.again'), on.again, 'primary big'), button(t('end.same'), on.same), button(t('end.title'), on.title)));
  }
}
