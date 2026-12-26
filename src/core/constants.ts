/** Logic steps per second. Everything timed in JSON is in seconds and compiled to ticks. */
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const MAX_ENTITIES = 1024;
export const MAX_SHOTS = 1024;
export const MAX_EVENTS = 1024;
export const MAX_ACTIONS = 4;
/** Parts one machine can carry; a machine of tier n has n of these slots. */
export const PART_SLOTS = 3;
/** Units of this tier use their `top` abilities. */
export const TOP_TIER = 3;
export const MAX_RADIUS = 32;
export const GRID_CELL = 48;

export const ALLY = 0;
export const ENEMY = 1;

/** Things the renderer (and later audio) may react to. Logic never reads these. */
export const Ev = { Death: 0, Heal: 1, Nova: 2, Taunt: 3, Summon: 4, ShotHit: 5, Blast: 6, Gold: 7, Merge: 8, Leap: 9, Shield: 10, Grab: 11, Arc: 12 } as const;
