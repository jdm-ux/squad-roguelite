import { colors, t, world } from '../theme';

type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Buttons drop focus after a click so keys keep steering the hero. */
export function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', className }, label);
  b.addEventListener('click', () => {
    b.blur();
    onClick();
  });
  return b;
}

export function checkbox(label: string, checked: boolean, onChange: (on: boolean) => void): { node: HTMLElement; input: HTMLInputElement } {
  const input = el('input', { type: 'checkbox', checked });
  input.addEventListener('change', () => {
    input.blur();
    onChange(input.checked);
  });
  return { node: el('label', {}, input, label), input };
}

/** The current world's colors become CSS variables, and its own style sheet applies. */
export function dressUi(): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(colors)) root.style.setProperty(`--c-${k}`, v);
  root.dataset.world = world().id;
  root.style.setProperty('--title-art', world().art ? `url("${new URL(world().art!.title, document.baseURI).href}")` : 'none');
  root.style.setProperty('--hub-art', world().art?.hub ? `url("${new URL(world().art!.hub!, document.baseURI).href}")` : 'none');
  document.title = t('title.game');
}

/** --ui scales every menu with the window. */
export function initUi(): HTMLElement {
  const root = document.documentElement;
  dressUi();
  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    root.style.setProperty('--ui', String(Math.min(1.6, Math.max(0.8, s))));
  };
  fit();
  window.addEventListener('resize', fit);
  return document.getElementById('ui')!;
}
