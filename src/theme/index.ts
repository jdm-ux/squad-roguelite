import theme from './theme.json';
import strings from './strings.json';

import type { ArtFrame, SpriteTheme, WorldTheme } from './types';
import { dance } from './worlds/dance';
import { fare } from './worlds/fare';
import { salvage } from './worlds/salvage';

export type * from './types';

/** The plain world is the fallback for everything a world does not define. */
const plain: WorldTheme = { id: 'plain', view: 720, floor: 'plain' };
export const worldThemes: readonly WorldTheme[] = [fare, salvage, dance, plain];
/** The world whose cab is the way between all of them. */
export const HUB = 'fare';

/** The colors of the current world. The object stays the same, its values change. */
export const colors = { ...theme.colors };
let current: WorldTheme = plain;
export let sprites = theme.sprites as unknown as Record<string, SpriteTheme>;

export const hex = (css: string): number => parseInt(css.slice(1), 16);

export const world = (): WorldTheme => current;

/** A picture of the current world, if it has one by that name. */
export const artOf = (name: string): ArtFrame | undefined => current.art?.frames.frames[name];

/** Switch every name, text, color and sprite to another world. */
export function useWorld(id: string): void {
  current = worldThemes.find((w) => w.id === id) ?? plain;
  Object.assign(colors, theme.colors, current.colors);
  const base = theme.sprites as unknown as Record<string, SpriteTheme>;
  sprites = { ...base };
  for (const [k, v] of Object.entries(current.sprites ?? {})) sprites[k] = { ...base[k]!, ...v };
}

export function spriteFor(id: string): SpriteTheme {
  return sprites[id] ?? { shape: 'circle', color: '#ff00ff' };
}

/** A text by path, from the current world or else from the plain theme. */
function look(path: readonly string[]): unknown {
  for (const source of [current.strings, strings]) {
    let node: unknown = source;
    for (const part of path) node = (node as Record<string, unknown> | undefined)?.[part];
    if (node !== undefined) return node;
  }
  return undefined;
}
const text = (section: string, id: string, fallback: string) => (look([section, id]) as string | undefined) ?? fallback;

export const nameOf = (id: string): string => text('names', id, id);
export const aboutOf = (id: string): string => text('about', id, '');
export const topOf = (id: string): string => text('top', id, '');

/** Color of a class or tag. */
export function groupColor(id: string): string {
  return (colors as Record<string, string>)[id] ?? colors.uiMuted;
}

export const howToPlay = (): readonly string[] => look(['title', 'how']) as string[];

/** Look up player-facing text by dotted key and fill in {placeholders}. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  const node = look(key.split('.'));
  if (typeof node !== 'string') return key;
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}
