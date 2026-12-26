import worlds from '../content/worlds.json';
import type { EffectJson } from './loot';

/** A standing order for the whole squad. One plays at a time. */
export interface TuneJson {
  id: string;
  /** How far from the hero minions may fight, and how loosely they stand. 1 = normal. */
  leash: number;
  spacing: number;
  /** Walking speed of minions. 1 = normal. */
  speed: number;
  /** How fast the fallen return. 1 = normal. */
  recover: number;
  effects: EffectJson[];
}
/** One of the game's worlds: its dungeon and its own mechanic. Looks and names live in the theme. */
export interface WorldJson {
  id: string;
  dungeon: string;
  /** Multiplies the health and damage of every enemy, to make up for what the mechanic gives the player. */
  enemyPower: number;
  /** How loosely minions stand, for worlds with wide figures. 1 = normal. */
  spacing?: number;
  tunes?: { switchSeconds: number; list: TuneJson[] };
  /** Big machines carry a part, use it, and drop it when beaten: how many stand on each floor, and how strong they are. */
  salvage?: { carrier: string; perFloor: number[]; power: number; bossParts: string[] };
  /** Kills also put money on a meter. It pays more the longer you stay, and pays out when you call the cab and drive off. */
  meter?: {
    /** Share of each kill's gold that goes on the meter at danger 0, and what every level of danger adds. */
    start: number; step: number;
    /** From the call until the cab stands there, and what it does to enemies in its way. */
    arriveSeconds: number; radius: number; damage: number; knockback: number;
  };
}
export const worldList = worlds as unknown as WorldJson[];
