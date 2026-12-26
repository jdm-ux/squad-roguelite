import { ENEMY, TICK_RATE } from '../core/constants';
import { rules as baseRules, type Member, type Notice, type Run } from '../core/run';
import { iconUrl } from '../render/shapes';
import { aboutOf, colors, groupColor, nameOf, spriteFor, t, topOf } from '../theme';
import { button, el } from './dom';
import { setText } from './hud';

/** As bound in input.ts. */
const TUNE_KEYS = ['Q', 'E', 'F'];

export interface RunActions {
  buy(i: number): void;
  reroll(): void;
  sell(uid: number): void;
  leave(): void;
  tune(i: number): void;
  /** Fix the part on offer to a squad member, or take all parts off one. */
  weld(uid: number): void;
  strip(uid: number): void;
  resume(): void;
  quit(): void;
}

const icon = (id: string, className = 'icon') => el('img', { src: iconUrl(id), alt: '', className });

/** Small colored names of a unit's class and tags. */
function groupDots(groups: string[]): HTMLElement {
  return el('span', { className: 'groups' }, ...groups.map((g) => {
    const n = el('i', {}, nameOf(g));
    n.style.color = groupColor(g);
    return n;
  }));
}

function unitTip(run: Run, id: string): HTMLElement {
  return el('span', { className: 'tip', role: 'tooltip' }, el('strong', {}, nameOf(id)), groupDots(run.content.byId.get(id)!.groups),
    el('span', {}, aboutOf(id)), el('span', { className: 'top' }, t('run.top', { text: topOf(id) })));
}

/** Everything on screen during a run. Rebuilds a part only when what it shows has changed. */
export class RunHud {
  private readonly floor = el('p', { className: 'floor-name' });
  private readonly dangerText = el('span');
  private readonly dangerFill = el('i');
  private readonly hpFill = el('i');
  private readonly hpText = el('span');
  private readonly goldText = el('p', { className: 'gold' });
  private readonly bossBox: HTMLElement;
  private readonly bossName = el('span');
  private readonly bossFill = el('i');
  private readonly toasts = el('div', { className: 'toasts', ariaLive: 'polite' });
  private readonly leave: HTMLElement;
  private readonly squad = el('div', { className: 'squad-grid' });
  private readonly squadTitle = el('h2');
  private readonly sellRow = el('div', { className: 'sell-row' });
  private readonly shop = el('div', { className: 'shop' });
  private readonly synergies = el('div', { className: 'synergies' });
  private readonly loot = el('div', { className: 'loot-grid' });
  private readonly pause: HTMLElement;
  private readonly map = el('canvas', { className: 'minimap' });
  private readonly shown = new Map<HTMLElement, string>();
  private selected = -1;
  private readonly tunes = el('div', { className: 'tunes' });

  private readonly alarm = el('div', { className: 'alarm' });

  constructor(root: HTMLElement, private readonly on: RunActions) {
    this.bossBox = el('div', { className: 'boss', hidden: true }, this.bossName, el('div', { className: 'bar boss-bar' }, this.bossFill));
    this.leave = el('div', { className: 'leave', hidden: true }, button(t('run.leave'), on.leave, 'primary'), el('p', {}, t('run.leaveNote')));
    this.pause = el('div', { className: 'pause run-pause', hidden: true },
      el('h1', {}, t('hud.paused')), el('p', {}, t('run.pausedNote')),
      button(t('hud.resume'), on.resume, 'primary'), button(t('run.quit'), on.quit));
    root.append(el('div', { className: 'run' },
      this.alarm, this.pause,
      el('div', { className: 'status panel' },
        this.floor,
        el('div', { className: 'bar hp-bar', title: t('run.health') }, this.hpFill, this.hpText),
        el('div', { className: 'bar danger-bar' }, this.dangerFill, this.dangerText)),
      this.synergies,
      this.bossBox, this.toasts, this.leave, this.map,
      el('div', { className: 'bottom' },
        this.tunes,
        el('div', { className: 'panel squad' }, this.squadTitle, this.squad, this.sellRow),
        el('div', { className: 'panel shop-box' }, el('div', { className: 'shop-row' }, this.goldText, this.shop), el('p', { className: 'keys' }, t('run.controls'))),
        el('div', { className: 'panel loot' }, el('h2', {}, t('run.loot')), this.loot))));
  }

  setPaused(on: boolean): void { this.pause.hidden = !on; }

  update(run: Run): void {
    const w = run.world;
    setText(this.floor, t('run.floor', { name: nameOf(run.dungeon.id), n: run.floorIndex + 1, max: run.dungeon.floors.length }));
    setText(this.goldText, t('run.gold', { n: run.gold }));
    const hp = w.hero >= 0 ? w.hp[w.hero]! : 0;
    const max = w.hero >= 0 ? w.maxHp[w.hero]! : 1;
    this.hpFill.style.width = `${(hp / max) * 100}%`;
    setText(this.hpText, `${Math.ceil(hp)} / ${max}`);
    this.alarm.style.opacity = String(Math.min(1, Math.max(0, (0.5 - hp / max) * 2.2)));
    this.dangerFill.style.width = `${(run.danger % 1) * 100}%`;
    setText(this.dangerText, t('run.danger', { n: Math.floor(run.danger) }));

    const bossUp = run.bossAwake && run.boss >= 0;
    this.bossBox.hidden = !bossUp;
    if (bossUp) {
      setText(this.bossName, nameOf(run.dungeon.boss));
      this.bossFill.style.width = `${(w.hp[run.boss]! / w.maxHp[run.boss]!) * 100}%`;
    }
    this.leave.hidden = !run.atExit || !!run.setting.meter;

    if (run.setting.meter) this.drawMeter(run);
    else if (run.setting.salvage) this.drawWeld(run);
    else this.drawTunes(run);
    this.drawShop(run);
    this.drawSquad(run);
    this.drawLoot(run);
    this.drawSynergies(run);
    for (const n of run.notices.splice(0)) this.announce(n, run);
  }

  toast(text: string, kind = ''): void {
    const node = el('p', { className: `toast ${kind}` }, text);
    this.toasts.append(node);
    while (this.toasts.childElementCount > 4) this.toasts.firstElementChild!.remove();
    setTimeout(() => node.remove(), 2600);
  }

  private announce(n: Notice, run: Run): void {
    switch (n.kind) {
      case 'merge': this.toast(t('run.nMerge', { name: nameOf(n.unit), tier: n.tier }), 'good'); break;
      case 'synergy': this.toast(t('run.level', { name: nameOf(n.id), n: n.level }), 'good'); break;
      case 'deal': this.toast(t('run.nDeal', { name: nameOf(n.id) })); break;
      case 'recruit': this.toast(t('run.nRecruit', { name: nameOf(n.unit) }), 'good'); break;
      case 'gold': this.toast(t('run.nGold', { n: n.amount }), 'gold'); break;
      case 'part': this.toast(t('run.nPart', { name: nameOf(n.id) }), 'good'); break;
      case 'weld': this.toast(t('run.nWeld', { name: nameOf(n.id), unit: nameOf(n.unit) }), 'good'); break;
      case 'cab': this.toast(t('run.nCab'), 'gold'); break;
      case 'fare': this.toast(t('run.nFare', { n: n.amount }), 'gold big'); break;
      case 'wave': this.toast(t('run.nWave'), 'bad'); break;
      case 'boss': this.toast(t('run.nBoss', { name: nameOf(run.dungeon.boss) }), 'bad'); break;
      case 'floor': this.toast(t('run.floor', { name: nameOf(run.dungeon.id), n: run.floorIndex + 1, max: run.dungeon.floors.length }));
        if (run.setting.meter && run.floorIndex) this.wipe();
        break;
    }
  }

  /** A strip of checkers crosses the screen: the ride to the next street. */
  private wipe(): void {
    const node = el('div', { className: 'wipe' });
    this.alarm.after(node);
    setTimeout(() => node.remove(), 900);
  }

  /** What is on the meter, how fast it climbs, and the cab. */
  private drawMeter(run: Run): void {
    const wait = Math.ceil(run.cabWait);
    const rate = run.fareRate.toFixed(2);
    this.refresh(this.tunes, `${Math.floor(run.fare)}|${rate}|${wait}|${run.lastFloor}|${run.canCall}`, () => {
      const box = el('span', { className: 'label fare', tabIndex: 0 }, icon('meter'), el('strong', {}, t('run.fare', { n: Math.floor(run.fare) })), el('b', {}, t('run.rate', { n: rate })),
        el('span', { className: 'tip', role: 'tooltip' }, t('run.rateTip', { n: rate })));
      if (run.lastFloor) return [box, el('span', { className: 'label' }, t('run.noCab', { name: nameOf(run.dungeon.boss) }))];
      if (wait >= 0) return [box, el('strong', { className: 'label coming' }, wait ? t('run.coming', { n: wait }) : t('run.waiting'))];
      const b = button('', this.on.leave, 'tune primary');
      b.disabled = !run.canCall;
      b.append(el('strong', {}, t('run.call')), el('kbd', {}, 'Space'));
      return [box, b];
    });
    this.tunes.classList.add('metering');
  }

  /** Replace a part's children, but only when `key` (what it depends on) changes. */
  private refresh(node: HTMLElement, key: string, build: () => Node[]): void {
    if (this.shown.get(node) === key) return;
    this.shown.set(node, key);
    node.replaceChildren(...build());
  }

  private drawTunes(run: Run): void {
    const wait = run.stats.ticks < run.tuneReadyAt;
    this.refresh(this.tunes, `${run.tune}${wait}`, () => (run.tunes.length ? [el('span', { className: 'label' }, t('run.tune')), ...run.tunes.map((x, i) => {
      const b = button('', () => this.on.tune(i), 'tune');
      b.ariaPressed = String(i === run.tune);
      b.disabled = wait && i !== run.tune;
      b.append(icon(x.id), el('strong', {}, nameOf(x.id)), el('kbd', {}, TUNE_KEYS[i]!),
        el('span', { className: 'tip', role: 'tooltip' }, el('strong', {}, nameOf(x.id)), aboutOf(x.id)));
      return b;
    })] : []));
  }

  /** The part on offer and three machines to weld it to. */
  private drawWeld(run: Run): void {
    const part = run.hold[0];
    const list = run.suggested;
    this.refresh(this.tunes, part ? `${part.id}${run.hold.length}|${list.map((m) => `${m.uid}.${m.tier}`).join()}` : '', () => {
      if (!part) return [];
      const name = nameOf(part.id);
      const what = el('span', { className: 'label part-label', tabIndex: 0 }, icon(part.id), t(list.length ? 'run.weld' : 'run.weldFull', { name }),
        el('span', { className: 'tip', role: 'tooltip' }, el('strong', {}, name), aboutOf(part.id)));
      const more = run.hold.length > 1 ? [el('span', { className: 'label' }, t('run.weldMore', { n: run.hold.length - 1 }))] : [];
      return [what, ...list.map((m, i) => {
        const b = button('', () => this.on.weld(m.uid), 'tune');
        b.append(icon(m.unit), el('strong', {}, nameOf(m.unit)), el('span', { className: 'pips' }, '●'.repeat(m.tier - 1)), el('kbd', {}, TUNE_KEYS[i]!));
        return b;
      }), ...more];
    });
    this.tunes.classList.toggle('welding', !!part);
  }

  private drawShop(run: Run): void {
    const own = (unit: string) => run.squad.filter((m) => m.unit === unit && m.tier === 1).length;
    const key = run.offers.map((o, i) => `${o.unit}${o.sold}${run.canBuy(i)}${own(o.unit)}${run.hasRoomFor(o.unit)}`).join() + run.rerollCost + (run.gold >= run.rerollCost);
    this.refresh(this.shop, key, () => [
      ...run.offers.map((o, i) => {
        const have = own(o.unit);
        const merges = have >= baseRules.copiesToMerge - 1;
        const note = o.sold ? t('run.sold') : !run.hasRoomFor(o.unit) ? t('run.full') : merges ? t('run.merges') : have ? t('run.owned', { n: have }) : '';
        const b = button('', () => this.on.buy(i), `card${merges && !o.sold ? ' merges' : ''}`);
        b.disabled = !run.canBuy(i);
        b.append(unitTip(run, o.unit), icon(o.unit), el('strong', {}, nameOf(o.unit)), el('span', { className: 'cost' }, t('run.cost', { n: o.cost })), groupDots(run.content.byId.get(o.unit)!.groups), el('small', {}, note));
        return b;
      }),
      (() => {
        const b = button('', () => this.on.reroll(), 'card reroll');
        b.disabled = run.gold < run.rerollCost;
        b.append(el('strong', {}, t('run.reroll')), el('span', { className: 'cost' }, run.rerollCost ? t('run.cost', { n: run.rerollCost }) : t('run.free')));
        return b;
      })(),
    ]);
  }

  private drawSquad(run: Run): void {
    setText(this.squadTitle, t('run.squad', { n: run.squad.length, max: run.rules.squadCap }));
    const wait = (m: Member) => (run.onField(m) ? 0 : Math.max(1, Math.ceil((m.backAt - run.world.tick) / TICK_RATE)));
    const chosen = run.squad.find((m) => m.uid === this.selected);
    const key = run.squad.map((m) => `${m.uid}.${m.tier}.${wait(m)}.${m.parts.length}`).join() + this.selected;
    this.refresh(this.squad, key, () => run.squad.map((m) => {
      const down = wait(m);
      const name = t('run.tier', { name: nameOf(m.unit), n: m.tier });
      const b = button('', () => (this.selected = this.selected === m.uid ? -1 : m.uid), `member${down ? ' down' : ''}`);
      b.ariaLabel = down ? t('run.back', { name, n: down }) : name;
      const tip = unitTip(run, m.unit);
      tip.querySelector('strong')!.textContent = b.ariaLabel;
      if (m.parts.length) tip.append(el('span', { className: 'top' }, m.parts.map((i) => nameOf(run.content.parts[i]!.id)).join(', ')));
      b.append(tip);
      b.ariaPressed = String(m.uid === this.selected);
      b.append(icon(m.unit), el('span', { className: 'pips' }, '●'.repeat(m.tier - 1)));
      if (m.parts.length) b.append(el('span', { className: 'bolts' }, '■'.repeat(m.parts.length)));
      if (down) b.append(el('span', { className: 'wait' }, String(down)));
      return b;
    }));
    this.refresh(this.sellRow, chosen ? `${chosen.uid}.${chosen.tier}.${chosen.parts.join('-')}.${run.hold.length}` : '', () => chosen
      ? [el('span', {}, t('run.tier', { name: nameOf(chosen.unit), n: chosen.tier })),
        ...(run.hold.length && run.freeSlots(chosen) > 0 ? [button(t('run.weldHere'), () => this.on.weld(chosen.uid), 'primary')] : []),
        ...(chosen.parts.length ? [button(t('run.strip'), () => this.on.strip(chosen.uid))] : []),
        button(t('run.sell', { n: run.sellValue(chosen) }), () => this.on.sell(chosen.uid))]
      : []);
  }

  private drawSynergies(run: Run): void {
    const shown = run.synergies.filter((s) => s.count > 0).sort((a, b) => b.level - a.level || b.count - a.count);
    this.refresh(this.synergies, shown.map((s) => `${s.id}${s.count}`).join(), () => shown.map((s) => {
      const levels = run.content.synergies.find((x) => x.id === s.id)!.levels;
      const tip = el('span', { className: 'tip side', role: 'tooltip' }, el('strong', {}, nameOf(s.id)),
        ...levels.map((l, i) => {
          const value = `${Math.round((l.effects[0] as { value: number }).value * 100)}%`;
          return el('span', { className: `level${i === s.level - 1 ? ' on' : ''}` }, `${l.at}: ${t(`synergy.${s.id}`, { v: value })}`);
        }),
        el('span', { className: 'members' }, run.content.units.filter((u) => u.cost > 0 && u.groups.includes(s.id)).map((u) => nameOf(u.id)).join(', ')));
      const row = el('div', { className: `synergy${s.level ? ' active' : ''}`, tabIndex: 0 },
        el('b', {}, nameOf(s.id)), el('span', { className: 'marks' }, '◆'.repeat(s.level) + '◇'.repeat(levels.length - s.level)),
        el('span', { className: 'count' }, s.next ? t('run.count', { n: s.count, next: s.next }) : String(s.count)), tip);
      row.style.setProperty('--group', groupColor(s.id));
      return row;
    }));
  }

  private drawLoot(run: Run): void {
    this.refresh(this.loot, run.loot.map((l) => l.id).join(), () => Array.from({ length: run.rules.lootSlots }, (_, i) => {
      const item = run.loot[i];
      if (!item) return el('div', { className: 'slot' });
      const tip = el('span', { className: 'tip', role: 'tooltip' }, el('strong', {}, nameOf(item.id)), aboutOf(item.id));
      return el('div', { className: 'slot filled', tabIndex: 0 }, icon(item.id), tip);
    }));
  }

  drawMap(run: Run): void {
    const { map } = run.plan;
    const s = 3;
    const c = this.map;
    if (c.width !== map.cols * s || c.height !== map.rows * s) {
      c.width = map.cols * s;
      c.height = map.rows * s;
    }
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = colors.mapFloor;
    for (let r = 0; r < map.rows; r++) {
      for (let k = 0; k < map.cols; k++) {
        const i = r * map.cols + k;
        if (run.seen[i] && !map.solid[i]) g.fillRect(k * s, r * s, s, s);
      }
    }
    const dot = (x: number, y: number, color: string, size: number) => {
      const i = Math.floor(y / map.tile) * map.cols + Math.floor(x / map.tile);
      if (!run.seen[i]) return;
      g.fillStyle = color;
      g.fillRect((x / map.tile) * s - size / 2, (y / map.tile) * s - size / 2, size, size);
    };
    const w = run.world;
    for (let e = 0; e < w.high; e++) if (w.alive[e] && w.faction[e] === ENEMY) dot(w.x[e]!, w.y[e]!, colors.mapEnemy, w.def[e] === w.content.byId.get(run.dungeon.boss)!.index ? 10 : 3);
    for (const th of run.things) if (!th.used) dot(th.x, th.y, spriteFor(th.kind).color, th.kind === 'exit' ? 12 : th.kind === 'cache' ? 5 : 8);
    dot(w.heroX, w.heroY, '#fff', 7);
  }
}
