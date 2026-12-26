# Squad roguelite

Single-player browser game: steer a fragile hero while an army of minions fights on its own.
Depth comes from builds, not reflexes. Neutral placeholder art and names; the owner adds a theme
and signature mechanic later. Never copy names, art, characters or text from existing games.

**Current phase: 2 (playable slice) built, waiting for the owner's feedback. Do not start phase 3 without it.**
(Phase 1 approved: speed test passed on the owner's laptop, steering feels good.)
Phases, layout: `docs/PLAN.md`. Decisions: `docs/DECISIONS.md` (add new ones there).

## Commands
- `npm install`, then `npm run dev` (play at the printed URL)
- `npm test`, `npm run typecheck`, `npm run build`
- `npm run bench`: logic speed at 100 vs 300 (fails above 4 ms average)
- `npm run sim [n]`: matchup table, flags strong and weak units
- `npm run sim:runs [n] [-- --builds | --loot]`: a bot plays whole runs; win rate, length, where runs end
- `npm run watch:bot [seconds]`: the bot plays in a real browser, screenshots of true fights in `artifacts/`
- `npm run check:browser`: after a build, plays the game in headless Chromium, screenshots in `artifacts/`

## Architecture rules
- `src/core/` is plain TypeScript: no Phaser, DOM, theme, `Math.random`, clocks or trigonometry (a test enforces this).
- Phaser only draws, reads input and plays audio. `render/` reads the `World` and never writes to it.
- `World.step()` is the only thing that advances a battle: fixed 30 Hz. Renderer effects come from `World` events; the scene calls `clearEvents()` after reading them.
- `Run` (`core/run.ts`) owns everything that outlives a floor: gold, squad, shop, loot, floor changes, win and lose. Each floor is a new `World`.
- Loot is data: `effects` in `loot.json`, summed by `buildMods` into `World.mods`. A new effect kind needs code in `loot.ts` and one place in combat.
- Sleeping enemies (`awake = 0`) neither act nor get targeted. Targets need line of sight; units out of sight of the hero follow `World.flow`.
- Randomness: `Rng` streams, one fork per concern (map, spawns, combat, later shop and loot).
- Hot loops: typed arrays, pooled slots, no allocation, neighbours through `Grid`, never all pairs. Targeting is spread across ticks.
- Entity references are slot + generation (`target` / `targetGen`): always go through `liveTarget()`.
- Content is JSON in `src/content/`, checked by `validateContent`. New ordinary content must need no code.
- Every name, visible text, color and sprite lives in `src/theme/`. Use `t('key')`, `nameOf(id)`, `spriteFor(id)`.
- Devices are read only in `src/input/input.ts`. Menus are HTML in `src/ui/`, sized in rem.
- Asset paths stay relative (`base: './'`).

## Working rules
- Stop after each phase, say how to run it and what to try, wait for feedback.
- Commit after each working step. Before calling a phase done: tests, sim, bench, browser check, and look at the screenshots.

## Still to come from the brief
Tests for synergies and save/load arrive with those systems. Tier 3 has no unique ability yet (phase 3). Loot slots (6) equal the chests in one dungeon; decide on replacing items when runs get longer.
