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
- Phase 1 only: a fallen hero returns after 3 seconds, and waves arrive every 9 seconds.
