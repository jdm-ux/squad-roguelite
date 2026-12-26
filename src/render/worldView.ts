import Phaser from 'phaser';
import { ALLY, Ev, MAX_ENTITIES, PART_SLOTS } from '../core/constants';
import type { World } from '../core/world';
import type { Thing } from '../core/run';
import { artOf, colors, hex, spriteFor, world as worldTheme } from '../theme';
import { artKey } from './art';
import { BAYER, paintDeck } from './floors/deck';
import { paintChurchyard } from './floors/churchyard';
import { paintPlain, type Point } from './floors/plain';
import { paintStreet } from './floors/street';
import { ATLAS, PX_SIZE, SHAPE_RADIUS, TURNS } from './shapes';

type Img = Phaser.GameObjects.Image;

interface Look {
  frame: string; tint: number; flash: number; bar: boolean; scale: number; turns: boolean;
  /** Mostly black art: a hit has to light it up, a tint would not show. */
  dark?: boolean;
  /** Art worlds only: frames by tier and dance step, and where parts sit, by tier. */
  steps: [string, string][];
  spots: [number, number][][];
}
interface Fx { img: Img; life: number; max: number; from: number; to: number; alpha: number; rise: number; chase: boolean; x: number; y: number }

const MAX_FX = 256;
const BAR_H = 3;
/** Enemies at least this large show a health bar. */
const BIG = 16;
/** Side of a painted piece of floor, in world pixels. A whole number of art pixels (2.4). */
const CHUNK = 1152;
/** The darkness of pixel worlds, in art pixels: large enough for a wide screen zoomed out. */
const GLOOM = { key: 'gloom', w: 960, h: 480, clear: 74, full: 185, dark: 0.6 };
const HERO_DEPTH = 1e6;
const FLOORS = { plain: paintPlain, churchyard: paintChurchyard, deck: paintDeck, street: paintStreet };
/** Seconds the called cab is in sight before it stands there, and from how far it comes. */
const CAB_SECONDS = 0.4, CAB_FROM = 800;
/** Rings lie on the ground when figures stand upright. */
const FLAT = 0.6;

/** Draws a World. Reads it, never changes it. All images are pooled. */
export class WorldView {
  showLeash = false;
  /** Light falls off around the hero (pixel worlds). */
  gloomy = true;
  private world!: World;
  private looks: Look[] = [];
  private floor: { key: string; img: Img }[] = [];
  private floors = 0;
  /** The current world has pictures: figures stand upright, overlap by depth and dance. */
  private art = false;
  /** World pixels per art pixel, or 0. Everything is then placed on that grid. */
  private pixel = 0;
  private readonly gloom: Img;
  /** The called cab, where there is one: where it stops, and the ticks of the call and of its arrival. */
  ride: { x: number; y: number; from: number; at: number } | null = null;
  private readonly cab: Img;
  /** The cab that dropped the squad off drives on. */
  private dropOff: { x: number; y: number; age: number } | null = null;
  private readonly rain: Phaser.GameObjects.TileSprite;
  private wordAt = 0;
  private readonly lines: Phaser.GameObjects.Graphics;
  private reaches: { x: number; y: number; x2: number; y2: number; age: number; grab: boolean; img: Img | null }[] = [];
  private source: Thing[] = [];
  /** Pixel worlds draw rings square by square; a smooth ring would look out of place. */
  private rings: { x: number; y: number; from: number; to: number; tint: number; age: number; max: number }[] = [];
  /** Welded parts, PART_SLOTS per unit. */
  private readonly partImgs: (Img | undefined)[] = [];
  /** Counts beats of the tune; whole numbers are the moments feet land. */
  private beat = 0;
  private tuneId = '';
  private pulses: { age: number; color: number; reach: number }[] = [];
  private readonly step = new Uint8Array(MAX_ENTITIES);
  private readonly side = new Int8Array(MAX_ENTITIES);
  private readonly groundLayer: Phaser.GameObjects.Layer;
  private readonly thingLayer: Phaser.GameObjects.Layer;
  private readonly ground: Phaser.GameObjects.Graphics;
  private things: { thing: Thing; img: Img }[] = [];
  private time = 0;
  private readonly leash: Phaser.GameObjects.Graphics;
  private readonly heroRing: Img;
  private readonly unitLayer: Phaser.GameObjects.Layer;
  private readonly barLayer: Phaser.GameObjects.Layer;
  private readonly shotLayer: Phaser.GameObjects.Layer;
  private readonly fxLayer: Phaser.GameObjects.Layer;
  private readonly units: Img[] = [];
  private readonly pips: Img[] = [];
  private readonly barBack: Img[] = [];
  private readonly barFill: Img[] = [];
  private readonly shots: Img[] = [];
  private readonly fx: Fx[] = [];
  private readonly fxFree: Fx[] = [];
  /** What each unit sprite currently shows, to skip redundant setters. */
  private readonly shownGen = new Uint32Array(MAX_ENTITIES);
  private readonly shields: Img[] = [];
  /** 0 plain, 1 just hit, 2 marked by the hero, 3 burning, 4 slowed or stunned. */
  private readonly flashing = new Uint8Array(MAX_ENTITIES);

  constructor(private readonly scene: Phaser.Scene) {
    this.groundLayer = scene.add.layer();
    this.ground = scene.add.graphics();
    this.thingLayer = scene.add.layer();
    this.leash = scene.add.graphics();
    this.heroRing = scene.add.image(0, 0, ATLAS, 'ring').setAlpha(0.8);
    this.unitLayer = scene.add.layer();
    this.gloom = scene.add.image(0, 0, ATLAS, 'px').setVisible(false);
    this.cab = scene.make.image({ key: ATLAS, frame: 'px' }, false).setVisible(false);
    this.unitLayer.add(this.cab);
    this.rain = scene.add.tileSprite(0, 0, 2600, 1700, rainTexture(scene)).setVisible(false).setAlpha(0.4);
    this.lines = scene.add.graphics();
    this.barLayer = scene.add.layer();
    this.shotLayer = scene.add.layer();
    this.fxLayer = scene.add.layer();
  }

  setWorld(world: World, things: Thing[] = [], centers: readonly Point[] = [{ x: world.map.width / 2, y: world.map.height / 2 }]): void {
    this.world = world;
    const theme = worldTheme();
    this.art = !!theme.art;
    this.pixel = theme.pixel ?? 0;
    if (this.pixel) this.makeGloom();
    this.gloom.setVisible(this.pixel > 0);
    this.rain.setVisible(!!theme.rain);
    this.ride = null;
    this.cab.setVisible(false);
    this.dropOff = theme.walks && things.length ? { x: world.heroX, y: world.heroY, age: 0 } : null;
    for (const r of this.reaches) r.img?.destroy();
    this.reaches = [];
    this.rings = [];
    this.lines.clear();
    for (const p of this.partImgs) p?.setVisible(false);
    this.pulses = [];
    this.heroRing.setTint(hex(colors.ring));
    this.looks = world.content.defs.map((d) => {
      const s = spriteFor(d.id);
      if (this.art) {
        const enemy = world.content.enemies.includes(d);
        const at = (tier: number, step: string) => (artOf(`${d.id}${tier}${step}`) ? `${d.id}${tier}${step}` : `${d.id}1${step}`);
        const k = artOf(`${d.id}1a`)?.k ?? 1;
        return {
          frame: '', tint: hex(s.color), flash: d.boss || (this.pixel && d.radius >= BIG) ? blend(0, hex(colors.hit), 0.3) : hex(enemy ? colors.hit : colors.danger), bar: !d.boss && (d.radius >= BIG || !enemy), dark: enemy,
          scale: this.pixel || ((s.height ?? d.radius * 5.2) / 100) / k, turns: false, steps: [1, 2, 3].map((t) => [at(t, 'a'), at(t, 'b')]),
          spots: [1, 2, 3].map((t) => theme.spots?.[`${d.id}${t}`] ?? theme.spots?.[`${d.id}1`] ?? []),
        };
      }
      return {
        steps: [], spots: [],
        frame: s.shape, tint: hex(s.color), flash: blend(hex(s.color), hex(colors.hit), d.boss ? 0.15 : 0.55),
        // small enemies die fast; bars over all of them would hide the crowd
        bar: d.radius >= BIG || !world.content.enemies.includes(d),
        scale: (d.radius / SHAPE_RADIUS) * (s.scale ?? 1), turns: TURNS.has(s.shape),
      };
    });
    this.shownGen.fill(0);
    this.flashing.fill(0);
    for (const list of [this.units, this.shields, this.pips, this.barBack, this.barFill, this.shots]) for (const img of list) img.setVisible(false);
    while (this.fx.length) this.retire(this.fx.length - 1);
    for (const t of this.things) t.img.destroy();
    this.things = things.map((thing) => {
      const look = spriteFor(thing.kind);
      if (this.art) {
        const img = this.make(this.unitLayer).setTexture(artKey(), thing.kind).setPosition(this.snap(thing.x), this.snap(thing.y + 14)).setDepth(thing.y + 4);
        return { thing, img: img.setScale(this.pixel || (look.height ?? 60) / 100 / artOf(thing.kind)!.k).setVisible(true) };
      }
      const img = this.make(this.thingLayer).setFrame(look.shape).setTint(hex(look.color)).setPosition(thing.x, thing.y);
      return { thing, img: img.setVisible(true) };
    });
    this.source = things;
    this.drawFloor(centers, FLOORS[theme.floor ?? 'plain'], this.pixel ? 1 / this.pixel : this.art ? 1.5 : 1);
  }

  /** The tune whose beat the squad dances to. */
  setTune(id: string): void {
    if (id === this.tuneId) return;
    this.tuneId = id;
    this.beat = Math.ceil(this.beat) - 0.001; // land the first beat at once
  }

  /** Turn new events into effects. The scene clears them afterwards. */
  consumeEvents(): void {
    const w = this.world;
    for (let i = 0; i < w.eventCount; i++) {
      const x = w.evX[i]!;
      const y = w.evY[i]!;
      const size = w.evSize[i]!;
      const s = size / SHAPE_RADIUS;
      switch (w.evType[i]) {
        case Ev.Death:
          if (this.art && w.evFaction[i] === ALLY) {
            this.addFx('bones', x, y - 8, 0xffffff, s * 1.6, s * 2.4, 1, 0.55);
            break;
          }
          this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 1.2, s * 3, 0.9, 0.28); break;
        case Ev.Heal: this.addFx('cross', x, y - size, hex(colors.heal), 0.22, 0.3, 1, 0.5, 26); break;
        case Ev.Nova: this.addFx('ring', x, y, this.looks[w.evDef[i]!]!.tint, s * 0.3, s, 0.9, 0.25); break;
        case Ev.Taunt: this.addFx('ring', x, y, hex(colors.taunt), s, s * 0.25, 0.7, 0.35); break;
        case Ev.Summon: this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 3, s, 0.9, 0.3); break;
        case Ev.Blast: this.addFx('glow', x, y, hex(colors.blast), s * 0.5, s * 1.25, 0.75, 0.25); this.addFx('ring', x, y, hex(colors.blast), s * 0.4, s, 0.8, 0.25); this.shout(x, y, size); break;
        case Ev.Gold: this.addFx('coins', x, y, hex(colors.gold), 0.28, 0.2, 1, 0.6, 0, true); break;
        case Ev.Leap: this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 2, s * 0.5, 0.8, 0.3); break;
        case Ev.Shield: this.addFx('ring', x, y, hex(colors.shield), s * 0.3, s, 0.7, 0.35); break;
        case Ev.Grab: case Ev.Arc: {
          const grab = w.evType[i] === Ev.Grab;
          const img = grab && artOf('part_claw') ? this.scene.make.image({ key: artKey(), frame: 'part_claw' }, false) : null;
          if (img) this.fxLayer.add(img.setScale(this.pixel || 1));
          this.reaches.push({ x, y: y - 24, x2: w.evX2[i]!, y2: w.evY2[i]! - 14, age: 0, grab, img });
          break;
        }
        case Ev.Merge: this.addFx('ring', x, y, hex(colors.gold), s, s * 5, 1, 0.6); this.addFx('glow', x, y, hex(colors.gold), s * 5, s * 2, 1, 0.5); break;
        case Ev.ShotHit: this.addFx('glow', x, y, hex(colors.hit), s * 2, s * 3.5, 0.6, 0.12); break;
      }
    }
  }

  /** alpha: how far we are between the previous and the current tick, 0..1. */
  draw(alpha: number, dt: number): void {
    this.time += dt;
    this.keepTime(dt);
    this.drawGround(alpha);
    this.drawUnits(alpha);
    this.drawShots(alpha);
    this.drawFx(dt, alpha);
    this.drawCab(alpha, dt);
    if (this.rain.visible) {
      const h = this.heroPosition(alpha);
      this.rain.setPosition(h.x, h.y).setTilePosition(h.x + this.time * 160, h.y - this.time * 900);
    }
    this.drawReaches(dt);
    if (this.pixel) {
      const h = this.heroPosition(alpha);
      this.gloom.setPosition(this.snap(h.x), this.snap(h.y)).setVisible(this.gloomy);
    }
    this.drawLeash(alpha);
  }

  heroPosition(alpha: number): { x: number; y: number } {
    const w = this.world;
    const h = w.hero;
    if (h < 0) return { x: w.heroX, y: w.heroY };
    return { x: lerp(w.px[h]!, w.x[h]!, alpha), y: lerp(w.py[h]!, w.y[h]!, alpha) };
  }

  private drawUnits(alpha: number): void {
    const w = this.world;
    const allyBar = hex(colors.allyBar);
    const enemyBar = hex(colors.enemyBar);
    for (let e = this.units.length; e < w.high; e++) {
      this.units[e] = this.make(this.unitLayer);
      this.side[e] = 1;
      this.shields[e] = this.make(this.thingLayer).setFrame('ring').setTint(hex(colors.shield)).setAlpha(0.8);
      this.pips[e] = this.make(this.barLayer).setTint(hex(colors.gold)).setScale(0.3);
      this.barBack[e] = this.make(this.barLayer).setTint(hex(colors.barBack));
      this.barFill[e] = this.make(this.barLayer).setOrigin(0, 0.5);
    }
    for (let e = 0; e < this.units.length; e++) {
      const img = this.units[e]!;
      const back = this.barBack[e]!;
      const fill = this.barFill[e]!;
      const pip = this.pips[e]!;
      const guard = this.shields[e]!;
      if (e >= w.high || !w.alive[e]) {
        if (img.visible) {
          this.hideParts(e);
          img.visible = back.visible = fill.visible = pip.visible = guard.visible = false;
        }
        continue;
      }
      const def = w.def[e]!;
      const look = this.looks[def]!;
      if (this.shownGen[e] !== w.gen[e]) {
        this.shownGen[e] = w.gen[e]!;
        this.flashing[e] = 0;
        // pixel art has a drawing of its own for every size, so its pixels are never stretched
        const scale = this.pixel ? look.scale : look.scale * (w.radius[e]! / w.content.defs[def]!.radius);
        if (this.art) {
          this.step[e] = 2; // neither step yet, so the first draw sets one
          img.setTexture(artKey(), look.steps[0]![0]).setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY).setScale(scale);
        } else img.setTexture(ATLAS, look.frame).setTint(look.tint).setTintMode(Phaser.TintModes.MULTIPLY).setScale(scale).setOrigin(0.5);
        img.rotation = 0;
        const tier = w.tier[e]!;
        if (tier > 1) pip.setFrame(tier === 2 ? 'pip1' : 'pip2');
        fill.setTint(w.faction[e] === ALLY ? allyBar : enemyBar);
      }
      let x = lerp(w.px[e]!, w.x[e]!, alpha);
      let y = lerp(w.py[e]!, w.y[e]!, alpha);
      const sinceAct = w.tick - w.lastActTick[e]! + alpha;
      const lunge = sinceAct < 5 ? Math.sin((sinceAct / 5) * Math.PI) * 5 : 0;
      x += w.aimX[e]! * lunge;
      y += w.aimY[e]! * lunge;
      if (this.art) {
        this.pose(e, img, look, x, y, sinceAct);
        this.drawParts(e, img, look);
      }
      else img.setPosition(x, y);
      img.visible = true;
      img.alpha = w.awake[e] ? 1 : 0.5;
      guard.visible = w.shield[e]! > 0 && w.tick < w.shieldUntil[e]!;
      if (guard.visible) {
        const s = (w.radius[e]! + (this.art ? 7 : 4)) / SHAPE_RADIUS;
        guard.setPosition(x, this.art ? y + w.radius[e]! * 0.45 : y).setScale(s, this.art ? s * FLAT : s);
      }
      pip.visible = w.tier[e]! > 1 && !this.art;
      if (pip.visible) pip.setPosition(x, y + w.radius[e]! + 5);

      if (look.turns) {
        const vx = w.vx[e]!;
        const vy = w.vy[e]!;
        const moving = vx * vx + vy * vy > 400;
        const want = sinceAct < 10 || !moving ? Math.atan2(w.aimY[e]!, w.aimX[e]!) : Math.atan2(vy, vx);
        img.rotation = Phaser.Math.Angle.RotateTo(img.rotation, want, 0.18);
      }
      const flash = w.tick - w.lastHitTick[e]! < 3 ? 1 : w.tick < w.markedUntil[e]! ? 2 : w.tick < w.burnUntil[e]! ? 3 : w.tick < Math.max(w.slowUntil[e]!, w.stunUntil[e]!) ? 4 : 0;
      if (flash !== this.flashing[e]) {
        this.flashing[e] = flash;
        const base = this.art ? 0xffffff : look.tint;
        img.setTintMode(look.dark && flash === 1 ? Phaser.TintModes.SCREEN : Phaser.TintModes.MULTIPLY);
        img.setTint(flash === 1 ? look.flash : flash === 0 ? base : blend(base, hex([colors.gold, colors.burn, colors.slow][flash - 2]!), this.art ? 0.85 : 0.55));
      }

      const f = w.hp[e]! / w.maxHp[e]!;
      const showBar = look.bar && f < 0.999;
      back.visible = fill.visible = showBar;
      if (showBar) {
        const r = w.radius[e]!;
        if (this.pixel) {
          const p = this.pixel;
          const n = Math.max(5, Math.round((r * 1.8) / p));
          const left = this.snap(x) - Math.floor(n / 2) * p;
          const top = this.snap(y + r * 0.55) + p * 2;
          back.setOrigin(0, 0).setPosition(left - p, top - p).setScale(((n + 2) * p) / PX_SIZE, (p * 3) / PX_SIZE);
          fill.setOrigin(0, 0).setPosition(left, top).setScale((Math.max(1, Math.ceil(n * f)) * p) / PX_SIZE, p / PX_SIZE);
          continue;
        }
        const width = r * 1.8;
        const by = this.art ? y + r * 0.55 + 5 : y - r - 7; // under the feet, clear of the faces behind
        back.setOrigin(0.5).setPosition(x, by).setScale((width + 2) / PX_SIZE, (BAR_H + 2) / PX_SIZE);
        fill.setOrigin(0, 0.5).setPosition(x - width / 2, by).setScale((width * Math.max(0, f)) / PX_SIZE, BAR_H / PX_SIZE);
      }
    }
    const hero = this.heroPosition(alpha);
    this.heroRing.setPosition(this.snap(hero.x), this.snap(hero.y + (this.art ? 5 : 0))).setVisible(w.hero >= 0);
    const s = (w.heroDef.radius + (this.art ? 14 : 9)) / SHAPE_RADIUS;
    this.heroRing.setScale(s, this.art ? s * FLAT : s);
  }

  private drawShots(alpha: number): void {
    const w = this.world;
    for (let s = this.shots.length; s < w.shotHigh; s++) this.shots[s] = this.make(this.shotLayer);
    for (let s = 0; s < this.shots.length; s++) {
      const img = this.shots[s]!;
      if (s >= w.shotHigh || !w.shotAlive[s]) {
        img.visible = false;
        continue;
      }
      img.visible = true;
      // pixel figures stand on their feet, so shots fly at chest height
      img.setPosition(this.snap(lerp(w.shotPx[s]!, w.shotX[s]!, alpha)), this.snap(lerp(w.shotPy[s]!, w.shotY[s]!, alpha) - (this.pixel ? 15 : 0)));
      if (this.art) {
        const ally = w.shotFaction[s] === ALLY;
        const frame = !ally ? 'ember' : w.shotFromHero[s] ? 'note' : w.shotSplash[s]! > 0 ? 'fireskull' : 'arrow';
        if (img.frame.name !== frame) img.setTexture(artKey(), frame).setTint(0xffffff);
        img.setScale(this.pixel || (ally ? 0.2 + w.shotRadius[s]! * 0.05 : (w.shotRadius[s]! * 1.5) / 13) / artOf(frame)!.k);
        img.rotation = frame === 'arrow' || frame === 'fireskull' ? Math.atan2(w.shotVy[s]!, w.shotVx[s]!) : 0;
        continue;
      }
      if (img.frame.name !== 'circle') img.setTexture(ATLAS, 'circle').setOrigin(0.5).setRotation(0);
      img.setScale((w.shotRadius[s]! * 1.3) / SHAPE_RADIUS);
      const tint = hex(w.shotFaction[s] === ALLY ? colors.allyShot : colors.enemyShot);
      if (img.tintTopLeft !== tint) img.setTint(tint);
    }
  }

  private addFx(frame: string, x: number, y: number, tint: number, from: number, to: number, alpha: number, seconds: number, rise = 0, chase = false): void {
    if (this.pixel && frame === 'ring') {
      if (this.rings.length < 24) this.rings.push({ x, y, from: (from * 29) / this.pixel, to: (to * 29) / this.pixel, tint, age: 0, max: seconds });
      return;
    }
    let f = this.fxFree.pop();
    if (!f) {
      if (this.fx.length >= MAX_FX) return;
      f = { img: this.make(this.fxLayer), life: 0, max: 1, from: 0, to: 0, alpha: 1, rise: 0, chase: false, x: 0, y: 0 };
    }
    const look = this.art ? worldTheme().fx?.[frame] : undefined;
    if (look) {
      const k = look.size / artOf(look.frame)!.k;
      from *= k;
      to *= k;
      if (!look.tint) tint = 0xffffff;
      if (this.pixel) [from, to] = [this.grain(from), this.grain(to)];
      f.img.setTexture(artKey(), look.frame);
    } else f.img.setTexture(ATLAS, frame).setOrigin(0.5);
    f.life = 0;
    f.max = seconds;
    f.from = from;
    f.to = to;
    f.alpha = alpha;
    f.rise = rise;
    f.chase = chase;
    f.x = x;
    f.y = y;
    f.img.setTint(tint).setPosition(x, y).setScale(from).setAlpha(alpha).setVisible(true);
    this.fx.push(f);
  }

  private retire(i: number): void {
    const f = this.fx[i]!;
    f.img.visible = false;
    this.fxFree.push(f);
    this.fx[i] = this.fx[this.fx.length - 1]!;
    this.fx.pop();
  }

  private drawFx(dt: number, alpha: number): void {
    const hero = this.heroPosition(alpha);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      f.life += dt;
      const k = f.life / f.max;
      if (k >= 1) {
        this.retire(i);
        continue;
      }
      const size = lerp(f.from, f.to, k);
      f.img.setScale(this.pixel && f.img.texture.key === artKey() ? this.grain(size) : size).setAlpha(f.alpha * (1 - k));
      f.img.y -= f.rise * dt;
      if (f.chase) f.img.setAlpha(1).setPosition(lerp(f.x, hero.x, k * k), lerp(f.y, hero.y, k * k));
    }
  }

  private drawLeash(alpha: number): void {
    this.leash.clear();
    if (!this.showLeash) return;
    const h = this.heroPosition(alpha);
    this.leash.lineStyle(2, hex(colors.leash), 0.6).strokeCircle(h.x, h.y, this.world.leash);
    this.leash.lineStyle(1, hex(colors.leash), 0.4).strokeCircle(h.x, h.y, this.world.formationRadius);
  }

  /** Attack warnings and the exit, all drawn flat on the floor. */
  private drawGround(alpha: number): void {
    const w = this.world;
    const g = this.ground.clear();
    const hero = this.heroPosition(alpha);
    for (const p of this.pulses) {
      // rings of music, carved into the ground
      const k = 1 - (1 - p.age) ** 2;
      const width = (60 + p.reach * 230 * k) * 2;
      g.lineStyle(5 * (1 - p.age) + 1, p.color, 0.55 * (1 - p.age)).strokeEllipse(hero.x, hero.y + 6, width, width / 1.4, 48);
      g.lineStyle(2 * (1 - p.age) + 0.5, p.color, 0.35 * (1 - p.age)).strokeEllipse(hero.x, hero.y + 6, width * 0.86, (width * 0.86) / 1.4, 48);
    }
    for (const z of w.zones) {
      const fade = Math.min(1, (z.until - w.tick) / 20);
      g.fillStyle(hex(colors.zone), 0.2 * fade).fillCircle(z.x, z.y, z.radius);
      g.fillStyle(hex(colors.zone), 0.16 * fade).fillCircle(z.x, z.y, z.radius * (0.6 + 0.1 * Math.sin(this.time * 9 + z.x)));
    }
    if (this.ride && w.tick < this.ride.at) {
      // stay in the ring: this is where the cab will stop
      const { x, y, from, at } = this.ride;
      const k = Math.min(1, (w.tick - from + alpha) / (at - from));
      g.fillStyle(hex(colors.exit), 0.12).fillEllipse(x, y + 8, 220, 154);
      g.fillStyle(hex(colors.exit), 0.35).fillEllipse(x, y + 8, 92 * k, 64 * k);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + this.time * 0.8;
        g.lineStyle(5, hex(i % 2 ? colors.exit : colors.barBack), 1).beginPath();
        for (let j = 0; j <= 3; j++) {
          const b = a + (j / 3) * (Math.PI / 8);
          const px = x + Math.cos(b) * 52, py = y + 8 + Math.sin(b) * 36;
          if (j) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.strokePath();
      }
    }
    for (const h of w.hazards) {
      if (!h.warn) continue;
      const k = Math.min(1, (w.tick - h.from + alpha) / (h.at - h.from));
      g.fillStyle(hex(colors.danger), 0.18).fillCircle(h.x, h.y, h.radius);
      g.fillStyle(hex(colors.danger), 0.3).fillCircle(h.x, h.y, h.radius * k);
      g.lineStyle(2, hex(colors.danger), 0.9).strokeCircle(h.x, h.y, h.radius);
    }
    while (this.things.length < this.source.length) this.things.push(this.addThing(this.source[this.things.length]!));
    for (const { thing, img } of this.things) {
      if (thing.kind === 'part') img.y = this.snap(thing.y + 8 + Math.sin(this.time * 4 + thing.x) * 4);
      img.visible = !thing.used && !(thing.kind === 'exit' && this.ride);
      if (thing.used || this.art) continue;
      const pulse = 1 + Math.sin(this.time * 3) * 0.06;
      if (thing.kind === 'exit') {
        img.setScale(1.5 * pulse);
        img.rotation = this.time;
      } else img.setScale((thing.kind === 'cache' ? 0.45 : thing.kind === 'shrine' ? 0.95 : 0.7) * pulse);
    }
  }

  /** The floor never changes, so it is painted once, in squares small enough for any graphics card. */
  private drawFloor(centers: readonly Point[], paint: typeof paintPlain, detail: number): void {
    const { map } = this.world;
    for (const f of this.floor) {
      f.img.destroy();
      this.scene.textures.remove(f.key);
    }
    this.floor = [];
    for (let y0 = 0; y0 < map.height; y0 += CHUNK) {
      for (let x0 = 0; x0 < map.width; x0 += CHUNK) {
        const x1 = Math.min(map.width, x0 + CHUNK), y1 = Math.min(map.height, y0 + CHUNK);
        const key = `floor${++this.floors}`;
        const tex = this.scene.textures.createCanvas(key, (x1 - x0) * detail, (y1 - y0) * detail)!;
        const g = tex.getContext();
        g.scale(detail, detail);
        g.translate(-x0, -y0);
        paint(g, map, centers, { x0, y0, x1, y1 });
        tex.refresh();
        if (!this.art || this.pixel) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
        const img = this.scene.make.image({ key }, false).setOrigin(0, 0).setPosition(x0, y0).setScale(1 / detail);
        this.groundLayer.add(img);
        this.floor.push({ key, img });
      }
    }
  }

  /** Move the music along; every beat sends a ring and a note out from the hero. */
  private keepTime(dt: number): void {
    for (const p of this.pulses) p.age += dt / 0.9;
    this.pulses = this.pulses.filter((p) => p.age < 1);
    const tune = worldTheme().tunes?.[this.tuneId];
    if (!tune) return;
    const before = Math.floor(this.beat);
    this.beat += dt * ((tune?.beatsPerMinute ?? 100) / 60);
    if (Math.floor(this.beat) === before || this.world.hero < 0) return;
    const color = hex(tune.color);
    this.pulses.push({ age: 0, color, reach: tune.reach });
    const { x, y } = this.heroPosition(1);
    this.addFx('note', x + (before % 2 ? 16 : -14), y - 48, color, 0.55, 0.8, 1, 0.9, 34);
  }

  /** A standing figure: feet on the ground, drawn over whoever stands behind, hopping in time. */
  private pose(e: number, img: Img, look: Look, x: number, y: number, sinceAct: number): void {
    const w = this.world;
    const vx = w.vx[e]!;
    const moving = vx * vx + w.vy[e]! ** 2 > 300;
    const turn = sinceAct < 14 ? w.aimX[e]! : moving ? vx / 40 : 0;
    if (Math.abs(turn) > 0.25) this.side[e] = turn < 0 ? -1 : 1;
    const ally = w.faction[e] === ALLY;
    const boss = w.content.defs[w.def[e]!]!.boss;
    let hop = 0;
    let step = 0;
    if (this.pixel) {
      // the two drawings hold the whole walk; standing machines idle slowly
      if (w.tick >= w.stunUntil[e]! && w.awake[e]) step = Math.floor(this.time * (moving ? (boss ? 3 : 7) : ally ? 1.6 : 1) + e * 0.37) & 1;
    } else if (w.tick >= w.stunUntil[e]! && w.awake[e]) {
      // the dead dance all the time; the living only walk
      const beat = ally && !worldTheme().walks ? this.beat : moving ? this.time * (boss ? 2.4 : 5) + e * 0.37 : 0;
      const k = beat % 1;
      step = (Math.floor(beat) + (ally && !(worldTheme().walks && !moving) ? e : 0)) & 1;
      hop = 4 * k * (1 - k) * (boss ? 9 : ally && !moving ? 4 : 6);
    }
    if (step !== this.step[e]) {
      this.step[e] = step;
      img.setFrame(look.steps[w.tier[e]! - 1]![step]!);
    }
    img.flipX = this.side[e]! < 0;
    if (img.flipX) img.originX = 1 - img.frame.pivotX;
    else img.originX = img.frame.pivotX;
    img.setPosition(this.snap(x), this.snap(y + w.radius[e]! * 0.55 - hop));
    img.setDepth(e === w.hero ? HERO_DEPTH : y); // whom you steer is never hidden in the crowd
  }

  private snap(v: number): number { return this.pixel ? Math.round(v / this.pixel) * this.pixel : v; }
  /** Nearest scale at which effect pixels are whole or half art pixels. */
  private grain(scale: number): number { return Math.max(0.5, Math.round((scale / this.pixel) * 2) / 2) * this.pixel; }

  private hideParts(e: number): void {
    for (let i = e * PART_SLOTS; i < (e + 1) * PART_SLOTS; i++) if (this.partImgs[i]) this.partImgs[i]!.visible = false;
  }

  /** Whatever is welded on moves with the body and is drawn just in front of it. */
  private drawParts(e: number, body: Img, look: Look): void {
    const w = this.world;
    const spots = look.spots[w.tier[e]! - 1] ?? [];
    for (let i = 0; i < PART_SLOTS; i++) {
      const slot = e * PART_SLOTS + i;
      const id = w.parts[slot]!;
      let img = this.partImgs[slot];
      if (!id || !spots[i]) {
        if (img) img.visible = false;
        continue;
      }
      if (!img) this.partImgs[slot] = img = this.make(this.unitLayer);
      const frame = `part_${w.content.parts[id - 1]!.id}`;
      if (img.frame.name !== frame) img.setTexture(artKey(), frame).setScale(this.pixel || 1);
      const s = this.pixel || 1;
      const side = this.side[e]!;
      img.flipX = side < 0;
      img.originX = side < 0 ? 1 - img.frame.pivotX : img.frame.pivotX;
      img.setPosition(body.x + spots[i]![0] * side * s, body.y + (spots[i]![1] - (this.step[e] === 1 ? 1 : 0)) * s);
      img.setDepth(body.depth + 0.01 * (i + 1));
      img.alpha = body.alpha;
      img.visible = true;
    }
  }

  /** A word in a splash, for the big hits only and one at a time. */
  private shout(x: number, y: number, size: number): void {
    const { words } = worldTheme();
    if (!words || size < 50 || this.time < this.wordAt) return;
    this.wordAt = this.time + 0.45;
    const big = size > 100 ? 1.6 : 1;
    this.addFx(words[Math.floor(this.time * 7919) % words.length]!, x, y - 34, 0xffffff, 0.8 * big, 1.05 * big, 1, 0.6 * big, 12);
  }

  private drawCab(alpha: number, dt: number): void {
    const { ride, cab, dropOff } = this;
    if (!ride && !dropOff) return void cab.setVisible(false);
    let x = 0, y = 0;
    if (ride) {
      const left = (ride.at - this.world.tick - alpha) / 30;
      cab.setVisible(left < CAB_SECONDS);
      x = ride.x - CAB_FROM * Math.max(0, left / CAB_SECONDS);
      y = ride.y;
      if (left < 0) y += Math.sin(Math.min(1, -left * 5) * Math.PI) * -7; // it bounces on its springs
    } else if (dropOff) {
      dropOff.age += dt;
      x = dropOff.x - 40 + dropOff.age ** 2 * 620;
      y = dropOff.y - 26;
      cab.setVisible(true);
      if (dropOff.age > 1.7) {
        this.dropOff = null;
        return void cab.setVisible(false);
      }
    }
    const f = artOf('exit')!;
    if (cab.frame.name !== 'exit' || cab.texture.key !== artKey()) cab.setTexture(artKey(), 'exit').setScale((spriteFor('exit').height ?? 60) / 100 / f.k);
    cab.setPosition(x, y + 22).setDepth(y + 6);
  }

  private addThing(thing: Thing): { thing: Thing; img: Img } {
    if (thing.kind === 'part') return this.addPart(thing);
    const img = this.make(this.unitLayer);
    if (this.art) img.setTexture(artKey(), thing.kind).setScale((spriteFor(thing.kind).height ?? 60) / 100 / artOf(thing.kind)!.k);
    else img.setFrame(spriteFor(thing.kind).shape).setTint(hex(spriteFor(thing.kind).color));
    return { thing, img: img.setPosition(thing.x, thing.y).setDepth(thing.y + 4) };
  }

  private addPart(thing: Thing): { thing: Thing; img: Img } {
    const id = this.world.content.parts[thing.part!]!.id;
    const img = this.make(this.unitLayer).setTexture(artKey(), `part_${id}`).setScale(this.pixel || 1);
    img.setPosition(this.snap(thing.x), this.snap(thing.y)).setDepth(thing.y + 20).setVisible(true);
    return { thing, img };
  }

  /** Claws on cables and lightning. */
  private drawReaches(dt: number): void {
    const g = this.lines.clear();
    const thin = this.pixel || 2;
    for (const r of this.reaches) {
      r.age += dt / (r.grab ? 0.45 : 0.22);
      if (r.age >= 1) {
        r.img?.destroy();
        continue;
      }
      if (r.grab) {
        // out fast, then back with the catch
        const k = r.age < 0.25 ? r.age / 0.25 : 1 - (r.age - 0.25) / 0.75;
        const x = lerp(r.x, r.x2, k), y = lerp(r.y, r.y2, k);
        g.lineStyle(thin, hex(colors.grab), 1).lineBetween(r.x, r.y, x, y);
        r.img?.setPosition(this.snap(x), this.snap(y + 18));
        continue;
      }
      const n = Math.max(2, Math.round(Math.hypot(r.x2 - r.x, r.y2 - r.y) / 16));
      const zig = (i: number) => (i === 0 || i === n ? 0 : (((i * 7919 + Math.floor(r.age * 4) * 104729) % 17) - 8) * 1.6);
      for (const [width, color, a] of [[thin * 3, colors.arc, 0.35], [thin, '#ffffff', 1]] as const) {
        g.lineStyle(width, hex(color), a * (1 - r.age * 0.6)).beginPath();
        for (let i = 0; i <= n; i++) {
          const x = lerp(r.x, r.x2, i / n) + zig(i), y = lerp(r.y, r.y2, i / n) + zig(i + 3) * (i % n ? 1 : 0);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.strokePath();
      }
    }
    this.reaches = this.reaches.filter((r) => r.age < 1);
    const p = this.pixel;
    for (const r of this.rings) {
      r.age += dt / r.max;
      const a = lerp(r.from, r.to, Math.min(1, r.age)), b = a * 0.72;
      g.fillStyle(r.tint, Math.max(0, 1 - r.age) * 0.9);
      const cx = this.snap(r.x), cy = this.snap(r.y);
      const n = Math.min(160, Math.ceil(a * 5));
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        g.fillRect(cx + Math.round(Math.cos(t) * a) * p, cy + Math.round(Math.sin(t) * b) * p, p, p);
      }
    }
    this.rings = this.rings.filter((r) => r.age < 1);
  }

  /** A lamp in the dark: clear around the hero, then darker in dithered steps. */
  private makeGloom(): void {
    const { key, w, h, clear, full, dark } = GLOOM;
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, w, h)!;
      const g = tex.getContext();
      const data = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - w / 2, (y - h / 2) * 1.3);
          const k = Math.min(1, Math.max(0, (d - clear) / (full - clear)));
          const i = (y * w + x) * 4;
          data.data[i] = 8;
          data.data[i + 1] = 9;
          data.data[i + 2] = 24;
          data.data[i + 3] = Math.min(1, Math.floor(k * 5 + BAYER[(y & 3) * 4 + (x & 3)]!) / 5) * dark * 255;
        }
      }
      g.putImageData(data, 0, 0);
      tex.refresh();
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.gloom.setTexture(key).setOrigin(0.5).setScale(this.pixel);
  }

  private make(layer: Phaser.GameObjects.Layer): Img {
    const img = this.scene.make.image({ key: ATLAS, frame: 'px' }, false);
    img.setVisible(false);
    layer.add(img);
    return img;
  }
}

/** Slanting streaks that repeat without a seam. */
function rainTexture(scene: Phaser.Scene): string {
  const key = 'rain', size = 512;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, size, size)!;
  const g = tex.getContext();
  g.strokeStyle = '#aebcff';
  for (let i = 0; i < 46; i++) {
    const x = (i * 197.3) % size, y = (i * 331.7) % size, n = 26 + ((i * 53) % 38);
    g.globalAlpha = 0.35 + ((i * 29) % 50) / 100;
    g.lineWidth = 1 + (i % 3) * 0.4;
    g.beginPath();
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx - n * 0.18, y + dy + n);
    }
    g.stroke();
  }
  tex.refresh();
  return key;
}

/** Mix two 0xRRGGBB colors; k = 0 gives a, 1 gives b. */
function blend(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, k)) << s;
  return ch(16) | ch(8) | ch(0);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
