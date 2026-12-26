import { t } from '../theme';
import { button, el } from './dom';

export class Hud {
  private readonly wave = el('p', { className: 'wave' });
  private readonly banner = el('p', { className: 'banner', hidden: true });
  private readonly pause: HTMLElement;

  constructor(root: HTMLElement, onResume: () => void) {
    this.pause = el('div', { className: 'pause', hidden: true }, el('h1', {}, t('hud.paused')), button(t('hud.resume'), onResume, 'primary'));
    root.append(this.wave, this.banner, el('p', { className: 'hint' }, t('hud.controls')), this.pause);
  }

  setPaused(on: boolean): void { this.pause.hidden = !on; }
  setWave(n: number): void { setText(this.wave, n > 0 ? t('hud.wave', { n }) : ''); }
  setBanner(text: string): void {
    this.banner.hidden = !text;
    setText(this.banner, text);
  }
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
