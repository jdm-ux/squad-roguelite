# Design decisions

## Structural (expensive to change later)
- **Menus are HTML/CSS over the Phaser canvas.** Crisp text, easy scaling, easy reskin. A Godot port rebuilds menus either way.
- **Logic runs at a fixed 30 steps per second;** drawing interpolates between steps, so it looks smooth at any refresh rate and battles replay from a seed.
- **Units live in typed arrays** (one array per property, slot number = unit). Fast, no garbage, and simple to port.
- **`core/` avoids `Math.sin`, `Math.pow` and similar,** because browsers may round them differently and break replays.
- **Phaser 4**, the current stable release.

## Gameplay (cheap to change)
- The hero has a weak automatic shot; the army does the real work.
- Position is the command: minions fight within a "squad range" of the hero that grows with squad size. Walk away and they break off and catch up.
- Formation: support and callers stand inside, bows next, blades and guards outside.
- Support and summoner units hold formation. Tanks, melee and ranged units chase.
- Enemies prefer minions over the hero, and guards most of all.
- The hero pushes through crowds and cannot be body-blocked.
- Small enemies have no health bar; big enemies and all minions do, when hurt.
- Crowd test room only: a fallen hero returns after 3 seconds, and waves arrive every 9 seconds.

## Phase 2
- One dungeon is three floors with the boss on the third, about 8 to 12 minutes. Three dungeons will make a full run of 25 to 35.
- **Fallen minions return after 14 seconds; only the hero's death ends a run.** Losing merged units for good felt punishing, not relaxing.
- The shop is always open, also mid-fight and while paused. An emptied shop restocks for free, and so does a new floor.
- Merges happen by themselves. The squad holds 14 units, so merging is how it grows stronger. A full squad may still buy a unit that completes a merge.
- Tier 2 has 2.7 times the health and 2.5 times the damage; tier 3 has 7.2 and 6.5 times.
- Selling returns half of what the unit's copies cost.
- Enemies in unvisited rooms sleep until the hero comes near, so the player picks each fight. Minions ignore sleepers.
- Danger rises every 30 seconds per floor. Hunting groups come every 25 seconds, stronger each time, and pay half gold. They stop once the boss wakes.
- Each floor has two chests (pick one of three items, or gold), one free recruit and gold piles. Dead-end rooms get the chests.
- The hero regains health after 5 seconds without being hit.
- Boss attacks are announced on the floor and slow enough to walk out of.
- Rerolls came forward from phase 3, because a shop without them felt stuck.
- Tuning: a bot that explores everything should win about 70 to 80% of runs, one that rushes well under half.

## Phase 3
- 10 buyable units. Each has one class (Warden, Fighter, Marksman, Mystic) and one tag (Steady, Swift, Ember, Spirit). Eight synergies with levels at 5, 15 and 32 copies.
- **Synergies count copies, not bodies:** a tier 2 unit counts 3 and a tier 3 unit counts 9. Merging and synergies pull the same way.
- The Warden bonus covers every minion; the others help their own group. Spirit raises slain enemies as short-lived wisps, 14 at most.
- Tier 3 swaps the unit's actions for new ones (leap, stun, freeze, burning ground, revive, a hulk and so on).
- Pick 2 of 10 perks before a run. The last choice is remembered until the page is closed.
- One shrine per floor offers 3 of 6 deals, each with a real cost. Walking away is free, but uses it up.
- The squad holds 16 (was 14), the shop shows 5 units (was 4), and units you already own turn up 3.5 times as often, so plans come together.
- Fire on fire refreshes instead of piling up, both on enemies and on the ground.
- Bosses ignore stuns and are slowed by half as much.

## The Long Dance
- Three tunes, one key each (Q march, E reel, F lament), 1.2 seconds apart. **March:** close and safe, the hero too, but weaker blows. **Reel:** faster and farther, everyone takes more damage. **Lament:** the fallen return seven times as fast, weaker blows. A bot that changes tunes wins far more than one that plays a single tune.
- Leaving a floor moved from E to Space or Enter, in every world.
- Enemies are 15% stronger here than in the plain world, to pay for the tunes.
- Bone means yours, black means the living, red means danger or music.
- Merged dancers wear their parts: extra arms and a small skull at tier 2, two skulls, more arms and a crown at tier 3. So no tier dots on the field.
- The squad dances on the beat all the time and the tune sets the tempo; enemies only step when they walk. Each beat sends a ring over the ground.
- The ground is carved much fainter than in the concept picture, so the crowd stands out.
- Synergy names (Warden, Swift and so on) stay the same in every world, so knowledge carries over.
- No sound yet: music is part of the polish phase, although this world will want it most.

## Cold Salvage
- **Welding:** Wreckers carry one of eight parts and use it on you. Beat one, walk over the part, weld it with Q, E or F to one of three suggested machines, or click any machine and choose "Weld it here". The game never pauses for it.
- A machine has as many slots as its tier. Merging keeps all parts; what does not fit returns to the hold. Selling or "Take parts off" gives parts back, so nothing is lost and trying things is free.
- Parts stay on a machine that falls and returns.
- Wreckers stand in fixed numbers per floor (3, 4, 4), so every run has enough parts. The Hauler carries the crane claw.
- Merged machines are drawn as all three welded together, and welded parts are visible on the figure.
- Enemies are 40% stronger than in the plain world, to pay for the parts.
- Real low resolution: the game is drawn small and enlarged by whole pixels, so nothing is blurry or uneven. The wheel zooms in whole steps.
- Machines stand 30% farther apart, because their figures are wide.
- The title page opens on Cold Salvage; the other worlds are one click away.

## Dead Fare and the cab
- **The meter:** every kill pays its normal gold at once and adds more to the meter, times a rate that rises with danger. The meter is paid when you drive off, or when the boss falls. Die and it is lost.
- **The cab** can be called from anywhere with Space. It takes 4 seconds, stops exactly where you called it and hits whatever stands there. It then waits, and touching it drives off.
- Staying gets deadly: repo men come sooner and in larger numbers each time and grow stronger faster than elsewhere. A bot that clears each street and goes wins most; one that leaves at once is too poor, one that camps gets rich and usually dies.
- No cab on the last street: the Landlord has to be beaten.
- Streets are wider and loop more than dungeon corridors, so there is a way out when a wave comes.
- Two passengers show behind a tier 2 figure in blue; at tier 3 they become a legend with a crown and a splash.
- Yours are rimmed blue, hell's pink with horns, and the driver is the only one all in yellow.
- Printed light on the ground is dimmer than in the concept picture, so the crowd stands out. Big hits shout a word, one at a time.
- **The hub:** the game opens in the cab. The two unbuilt worlds are shown as closed roads. The plain shapes stay as a small button for testing.
