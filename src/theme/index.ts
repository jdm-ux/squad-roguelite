import theme from './theme.json';
import strings from './strings.json';

export type ShapeName = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'chevron' | 'cross' | 'ringdot';
export interface SpriteTheme { shape: ShapeName; color: string; scale?: number }

export const colors = theme.colors;
export const sprites = theme.sprites as unknown as Record<string, SpriteTheme>;

export const hex = (css: string): number => parseInt(css.slice(1), 16);

export function spriteFor(id: string): SpriteTheme {
  return sprites[id] ?? { shape: 'circle', color: '#ff00ff' };
}

export function nameOf(id: string): string {
  return (strings.names as Record<string, string>)[id] ?? id;
}

/** Look up player-facing text by dotted key and fill in {placeholders}. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  let node: unknown = strings;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') return key;
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}
