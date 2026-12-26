# Plan

## Shape of the code

```
src/
  core/      Plain TypeScript game logic. No Phaser, no DOM. Portable to Godot.
    math, rng          deterministic helpers, seeded random streams
    content            JSON types, validation, compile-to-fast-structs
    grid               spatial hash (counting sort, zero allocation)
    flow               walking distances to a goal, for paths around walls
    dungeon            floor generator: rooms, corridors, pillars
    run                one playthrough: shop, squad, loot, danger, boss, win and lose
    merge, loot        three-of-a-kind rule; effects as data (loot, perks, synergies)
    synergy            counts classes and tags, picks active levels
    nearby             neighbour lookup shared by combat and world
    tilemap            walls, circle collision, line of sight
    world              entity + projectile pools (typed arrays), fixed 30 Hz step
    targeting / movement / combat   the systems the step runs
    sandbox            phase 1 test room: waves and stress scenario
  content/   JSON: units, enemies, heroes, loot, parts, perks, synergies, shrines, dungeons, rules, sandbox (later challenges)
  theme/     plain theme and text; worlds/<id>/ holds each world's own
  input/     the only module that reads devices; exposes intentions (move, pause, zoom)
  render/    Phaser views that read the World and draw it
  ui/        HTML overlay (menus, debug panel), scaled with one CSS variable
  scenes/    Phaser scenes: glue input -> core -> render
tests/       vitest
tools/       headless bench, matchup simulator, browser check
```

Flow each frame: `input -> World.step() at 30 Hz -> renderer interpolates -> screen`.

## Phases

1. **Crowd test**: room, movement, auto-battle, debug panel, performance target.
2. **Playable slice**: tile dungeon generator, run state, shop, merging, 10 loot, boss, win/lose.
3. **Build depth**: tags, synergies, rerolls, shrines, perks, top-tier abilities.
4. **Full content**: content list, unlocks, challenges, versioned saves with export/import.
5. **Polish**: sound, effects, settings, tutorial, balance, itch.io zip.

## Worlds

One game, five worlds on the shared engine: the same ten unit jobs, new art, names, hero, enemies, boss and one signature mechanic each.

1. **The Long Dance** (built): woodcut churchyard, the fiddler, three tunes.
2. **Cold Salvage** (built): pixel art wreck, the salvager, parts torn off Wreckers and welded on.
3. **Dead Fare** (built): neon comic streets, a taxi driver for the dead, a running meter. Its cab is the hub linking the worlds
4. Fever
5. The Broken Window

Each world is playable and approved before the next one starts.

## Design decisions

See `docs/DECISIONS.md`.
