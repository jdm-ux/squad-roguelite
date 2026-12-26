# Squad roguelite

Single-player browser game: steer a fragile hero while an army of minions fights on its own.
Depth comes from builds, not reflexes. One game, five worlds: each has its own art, names, enemies' looks and signature mechanic
on a shared engine. Never copy names, art, characters or text from existing games.

**Current step: world 3, Dead Fare, and the cab as the way between worlds, built and waiting for the owner's feedback. Do not start world 4, Fever, without it.** (Worlds 1 and 2 are built; the owner moved on without notes.)
World order (agreed): 1 The Long Dance, 2 Cold Salvage, 3 Dead Fare (its cab is the hub), 4 Fever, 5 The Broken Window. Phase 4 (saves, unlocks, challenges, more content) is still open.
(Phases 1 to 3 built. Owner: steering feels good, speed test passed, "it's fun", likes detailed dark art, dislikes flat and cute.)
Phases, layout: `docs/PLAN.md`. Decisions: `docs/DECISIONS.md` (add new ones there).

## Commands
- `npm install`, then `npm run dev` (play at the printed URL)
- `npm test`, `npm run typecheck`, `npm run build`
- `npm run bench`: logic speed at 100 vs 300 (fails above 4 ms average)
- `npm run sim [n]`: matchup table, flags strong and weak units
- `npm run sim:runs [n] [-- --builds | --loot | --synergies | --perks]`: a bot plays whole runs; win rate, length, where runs end
- `npm run sim:runs [n] -- --tunes`: The Long Dance; changing tunes must beat any single tune (`--world=dance` works with the other tables)
- `npm run sim:runs [n] -- --welds | --parts`: Cold Salvage; welding must clearly beat never welding, and no part may dominate
- `npm run sim:runs [n] -- --meter`: Dead Fare; clearing a street must win most, leaving at once and camping must both cost wins
- `python3 tools/art/fare.py`: redraws all art of Dead Fare and the cab (halftone helpers in `comic.py`)
- `python3 tools/art/salvage.py`: redraws all art of Cold Salvage (`PREVIEW=path` also writes an overview)
- `python3 tools/art/dance.py`: redraws all art of The Long Dance (needs numpy, scipy, Pillow, Playwright)
- `npm run watch:bot [seconds] [-- --world=dance]`: the bot plays in a real browser, screenshots of true fights in `artifacts/`
- `npm run check:browser`: after a build, plays the game in headless Chromium, screenshots in `artifacts/`; `-- play` or `-- speed` runs one half (about a minute each)

## Architecture rules
- `src/core/` is plain TypeScript: no Phaser, DOM, theme, `Math.random`, clocks or trigonometry (a test enforces this).
- Phaser only draws, reads input and plays audio. `render/` reads the `World` and never writes to it.
- `World.step()` is the only thing that advances a battle: fixed 30 Hz. Renderer effects come from `World` events; the scene calls `clearEvents()` after reading them.
- `Run` (`core/run.ts`) owns everything that outlives a floor: gold, squad, shop, loot, floor changes, win and lose. Each floor is a new `World`.
- Loot, perks and synergies share one effect format (`loot.ts`), summed by `buildMods` into `World.mods` (per unit: `mods.of[defIndex]`). `Run.refresh()` rebuilds it after any change to squad, loot or boosts.
- Synergies count copies (tier 2 = 3, tier 3 = 9), so merging never lowers one. Perk `rules` add to the numbers in `rules.json`.
- Units at `TOP_TIER` use `top` in `units.json` instead of `actions`.
- `neighbours()` fills one shared list: copy it before dealing damage in a loop, since deaths may reuse it.
- A new effect kind needs code in `loot.ts` and one place in combat.
- Sleeping enemies (`awake = 0`) neither act nor get targeted. Targets need line of sight; units out of sight of the hero follow `World.flow`.
- Randomness: `Rng` streams, one fork per concern (map, spawns, combat, later shop and loot).
- Hot loops: typed arrays, pooled slots, no allocation, neighbours through `Grid`, never all pairs. Targeting is spread across ticks.
- Entity references are slot + generation (`target` / `targetGen`): always go through `liveTarget()`.
- Content is JSON in `src/content/`, checked by `validateContent`. New ordinary content must need no code.
- Every name, visible text, color and sprite lives in `src/theme/`. Use `t('key')`, `nameOf(id)`, `spriteFor(id)`.
- **Worlds** exist twice, under one id: rules in `src/content/worlds.json` (dungeon, enemy strength, tunes; types in `core/tunes.ts`) and looks in `src/theme/worlds/<id>/` (theme, strings, css, fonts, art). `useWorld(id)` switches; whatever a world leaves out falls back to the plain theme. `colors` keeps its identity, so never copy its values at import time.
- `plain` (shapes) is kept for tests, balance and comparison. New balance work on units happens there first.
- A world with `art` has one sheet: `<unit><tier><a|b>` (two dance steps), `icon_<id>`, things and effects by name. `tests/worlds.test.ts` checks that nothing is missing. Figures stand on their feet, sort by y, and the hero is always on top.
- Tunes are standing orders in `Run.play()`: they add effects to `mods` and set `World.leashScale`, `spacingScale`, `paceScale`. The beat is only drawn (`WorldView.keepTime`), logic never reads it.
- Welding (`salvage` in `worlds.json`, parts in `parts.json`): parts sit on entities (`World.parts`, 3 slots, as many usable as the tier). `Run` owns the hold and each member's `parts`; merging, selling and stripping must never lose one. Carriers use their part against the player and drop it.
- Pixel worlds set `pixel` (world units per art pixel) in their theme. `render/screen.ts` alone sizes the canvas: one art pixel is a whole number of screen pixels. Draw on that grid (`snap`), with squares, never smooth circles.
- The meter (`meter` in `worlds.json`): `Run` holds `fare` and `cab`; `leave()` calls the cab to the hero, touching it once it stands there leads on and pays. Danger settings `waveSooner`, `waveMin` and `waveBudgetStep` make staying deadly.
- The game opens in the hub (`Screens.hub`), drawn in the theme named by `HUB`. A new world with art appears there by itself; closed ones are listed in `screens.ts`.
- Theme switches for looks: `rain`, `walks` (figures walk instead of dancing on the beat), `words` (shouted over big hits), `floor` (painter in `render/floors/`).
- Devices are read only in `src/input/input.ts`. Menus are HTML in `src/ui/`, sized in rem.
- Asset paths stay relative (`base: './'`).

## Working rules
- Stop after each phase, say how to run it and what to try, wait for feedback.
- Commit after each working step. Before calling a phase done: tests, sim, bench, browser check, and look at the screenshots.

## Still to come from the brief
Tests for save/load arrive with saves (phase 4). Loot slots are 9 and one dungeon gives about 6 items; decide on replacing items when runs get longer.
