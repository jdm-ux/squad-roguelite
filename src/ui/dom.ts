import { colors } from '../theme';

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

/** Theme colors become CSS variables; --ui scales every menu with the window. */
export function initUi(): HTMLElement {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(colors)) root.style.setProperty(`--c-${k}`, v);
  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    root.style.setProperty('--ui', String(Math.min(1.6, Math.max(0.8, s))));
  };
  fit();
  window.addEventListener('resize', fit);
  return document.getElementById('ui')!;
}
