export type ShapeName = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'chevron' | 'cross' | 'ringdot'
  | 'pentagon' | 'octagon' | 'chest' | 'coins' | 'cage' | 'portal';
/** `shape` and `scale` are for the plain world; worlds with art use `height`. */
export interface SpriteTheme {
  color: string;
  shape: ShapeName;
  scale?: number;
  /** How tall a person of this kind stands (100 art units), in world pixels. */
  height?: number;
}
export interface ArtFrame { frame: { x: number; y: number; w: number; h: number }; pivot: { x: number; y: number }; /** Pixels per art unit. */ k: number }
export interface FxTheme { frame: string; size: number; tint: boolean }
export interface TuneTheme { color: string; beatsPerMinute: number; reach: number }
/** Everything that makes one world look and sound like itself. Whatever it leaves out comes from the plain theme. */
export interface WorldTheme {
  id: string;
  /** World pixels from the top to the bottom of the screen at zoom 1. */
  view?: number;
  floor?: 'plain' | 'churchyard' | 'deck' | 'street';
  /** Rain falls over everything. */
  rain?: boolean;
  /** The squad walks and stands; without this, worlds with art dance on the beat. */
  walks?: boolean;
  /** Effects shouted over big hits, comic style. */
  words?: string[];
  /** Pixel art: world pixels per art pixel. The game is then drawn at that size and enlarged by whole screen pixels. */
  pixel?: number;
  /** Where welded parts sit on a figure (top, left, right), in art pixels from its feet, by name + tier. */
  spots?: Record<string, [number, number][]>;
  colors?: Record<string, string>;
  sprites?: Record<string, Partial<SpriteTheme>>;
  strings?: unknown;
  /** One picture with every frame. Units are named id + tier + a or b (two dance steps), menus use icon_id. */
  art?: { sheet: string; frames: { frames: Record<string, ArtFrame> }; title: string; /** The cab between worlds, in the world it belongs to. */ hub?: string };
  fx?: Record<string, FxTheme>;
  tunes?: Record<string, TuneTheme>;
}
