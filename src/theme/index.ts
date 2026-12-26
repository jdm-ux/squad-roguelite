import theme from './theme.json';
import strings from './strings.json';

export type ShapeName = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'chevron' | 'cross' | 'ringdot'
  | 'pentagon' | 'octagon' | 'chest' | 'coins' | 'cage' | 'portal';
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

export function aboutOf(id: string): string {
  return (strings.about as Record<string, string>)[id] ?? '';
}

export function topOf(id: string): string {
  return (strings.top as Record<string, string>)[id] ?? '';
}

/** Color of a class or tag. */
export function groupColor(id: string): string {
  return (colors as Record<string, string>)[id] ?? colors.uiMuted;
}

export const howToPlay: readonly string[] = strings.title.how;

/** Look up player-facing text by dotted key and fill in {placeholders}. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  let node: unknown = strings;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') return key;
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}
