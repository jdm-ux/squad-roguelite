import Phaser from 'phaser';
import { ALLY, Ev, MAX_ENTITIES } from '../core/constants';
import type { World } from '../core/world';
import type { Thing } from '../core/run';
import { colors, hex, spriteFor } from '../theme';
import { ATLAS, PX_SIZE, SHAPE_RADIUS, TURNS } from './shapes';

type Img = Phaser.GameObjects.Image;

interface Look { frame: string; tint: number; flash: number; bar: boolean; scale: number; turns: boolean }
interface Fx { img: Img; life: number; max: number; from: number; to: number; alpha: number; rise: number; chase: boolean; x: number; y: number }

const MAX_FX = 256;
const BAR_H = 3;
/** Enemies at least this large show a health bar. */
const BIG = 16;

/** Draws a World. Reads it, never changes it. All images are pooled. */
export class WorldView {
  showLeash = false;
  private world!: World;
  private looks: Look[] = [];
  private floor: Img | null = null;
  private floorKey = '';
  private floors = 0;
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
  private readonly allyShot = hex(colors.allyShot);
  private readonly enemyShot = hex(colors.enemyShot);

  constructor(private readonly scene: Phaser.Scene) {
    this.groundLayer = scene.add.layer();
    this.ground = scene.add.graphics();
    this.thingLayer = scene.add.layer();
    this.leash = scene.add.graphics();
    this.heroRing = scene.add.image(0, 0, ATLAS, 'ring').setTint(hex(colors.ring)).setAlpha(0.8);
    this.unitLayer = scene.add.layer();
    this.barLayer = scene.add.layer();
    this.shotLayer = scene.add.layer();
    this.fxLayer = scene.add.layer();
  }

  setWorld(world: World, things: Thing[] = []): void {
    this.world = world;
    this.looks = world.content.defs.map((d) => {
      const s = spriteFor(d.id);
      return {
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
      const img = this.make(this.thingLayer).setFrame(look.shape).setTint(hex(look.color)).setPosition(thing.x, thing.y);
      return { thing, img: img.setVisible(true) };
    });
    this.drawFloor();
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
        case Ev.Death: this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 1.2, s * 3, 0.9, 0.28); break;
        case Ev.Heal: this.addFx('cross', x, y - size, hex(colors.heal), 0.22, 0.3, 1, 0.5, 26); break;
        case Ev.Nova: this.addFx('ring', x, y, this.looks[w.evDef[i]!]!.tint, s * 0.3, s, 0.9, 0.25); break;
        case Ev.Taunt: this.addFx('ring', x, y, hex(colors.taunt), s, s * 0.25, 0.7, 0.35); break;
        case Ev.Summon: this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 3, s, 0.9, 0.3); break;
        case Ev.Blast: this.addFx('glow', x, y, hex(colors.blast), s * 0.5, s * 1.25, 0.75, 0.25); this.addFx('ring', x, y, hex(colors.blast), s * 0.4, s, 0.8, 0.25); break;
        case Ev.Gold: this.addFx('coins', x, y, hex(colors.gold), 0.28, 0.2, 1, 0.6, 0, true); break;
        case Ev.Leap: this.addFx('glow', x, y, this.looks[w.evDef[i]!]!.tint, s * 2, s * 0.5, 0.8, 0.3); break;
        case Ev.Shield: this.addFx('ring', x, y, hex(colors.shield), s * 0.3, s, 0.7, 0.35); break;
        case Ev.Merge: this.addFx('ring', x, y, hex(colors.gold), s, s * 5, 1, 0.6); this.addFx('glow', x, y, hex(colors.gold), s * 5, s * 2, 1, 0.5); break;
        case Ev.ShotHit: this.addFx('glow', x, y, hex(colors.hit), s * 2, s * 3.5, 0.6, 0.12); break;
      }
    }
  }

  /** alpha: how far we are between the previous and the current tick, 0..1. */
  draw(alpha: number, dt: number): void {
    this.time += dt;
    this.drawGround(alpha);
    this.drawUnits(alpha);
    this.drawShots(alpha);
    this.drawFx(dt, alpha);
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
      this.shields[e] = this.make(this.barLayer).setFrame('ring').setTint(hex(colors.shield)).setAlpha(0.8);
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
          img.visible = back.visible = fill.visible = pip.visible = guard.visible = false;
        }
        continue;
      }
      const def = w.def[e]!;
      const look = this.looks[def]!;
      if (this.shownGen[e] !== w.gen[e]) {
        this.shownGen[e] = w.gen[e]!;
        this.flashing[e] = 0;
        img.setFrame(look.frame).setTint(look.tint).setScale(look.scale * (w.radius[e]! / w.content.defs[def]!.radius));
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
      img.setPosition(x, y);
      img.visible = true;
      img.alpha = w.awake[e] ? 1 : 0.5;
      guard.visible = w.shield[e]! > 0 && w.tick < w.shieldUntil[e]!;
      if (guard.visible) guard.setPosition(x, y).setScale((w.radius[e]! + 4) / SHAPE_RADIUS);
      pip.visible = w.tier[e]! > 1;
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
        img.setTint(flash === 1 ? look.flash : flash === 0 ? look.tint : blend(look.tint, hex([colors.gold, colors.burn, colors.slow][flash - 2]!), 0.55));
      }

      const f = w.hp[e]! / w.maxHp[e]!;
      const showBar = look.bar && f < 0.999;
      back.visible = fill.visible = showBar;
      if (showBar) {
        const r = w.radius[e]!;
        const width = r * 1.8;
        const by = y - r - 7;
        back.setPosition(x, by).setScale((width + 2) / PX_SIZE, (BAR_H + 2) / PX_SIZE);
        fill.setPosition(x - width / 2, by).setScale((width * Math.max(0, f)) / PX_SIZE, BAR_H / PX_SIZE);
      }
    }
    const hero = this.heroPosition(alpha);
    this.heroRing.setPosition(hero.x, hero.y).setVisible(w.hero >= 0).setScale((w.heroDef.radius + 9) / SHAPE_RADIUS);
  }

  private drawShots(alpha: number): void {
    const w = this.world;
    for (let s = this.shots.length; s < w.shotHigh; s++) this.shots[s] = this.make(this.shotLayer).setFrame('circle');
    for (let s = 0; s < this.shots.length; s++) {
      const img = this.shots[s]!;
      if (s >= w.shotHigh || !w.shotAlive[s]) {
        img.visible = false;
        continue;
      }
      img.visible = true;
      img.setPosition(lerp(w.shotPx[s]!, w.shotX[s]!, alpha), lerp(w.shotPy[s]!, w.shotY[s]!, alpha));
      img.setScale((w.shotRadius[s]! * 1.3) / SHAPE_RADIUS);
      const tint = w.shotFaction[s] === ALLY ? this.allyShot : this.enemyShot;
      if (img.tintTopLeft !== tint) img.setTint(tint);
    }
  }

  private addFx(frame: string, x: number, y: number, tint: number, from: number, to: number, alpha: number, seconds: number, rise = 0, chase = false): void {
    let f = this.fxFree.pop();
    if (!f) {
      if (this.fx.length >= MAX_FX) return;
      f = { img: this.make(this.fxLayer), life: 0, max: 1, from: 0, to: 0, alpha: 1, rise: 0, chase: false, x: 0, y: 0 };
    }
    f.life = 0;
    f.max = seconds;
    f.from = from;
    f.to = to;
    f.alpha = alpha;
    f.rise = rise;
    f.chase = chase;
    f.x = x;
    f.y = y;
    f.img.setFrame(frame).setTint(tint).setPosition(x, y).setScale(from).setAlpha(alpha).setVisible(true);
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
      f.img.setScale(lerp(f.from, f.to, k)).setAlpha(f.alpha * (1 - k));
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
    for (const z of w.zones) {
      const fade = Math.min(1, (z.until - w.tick) / 20);
      g.fillStyle(hex(colors.zone), 0.2 * fade).fillCircle(z.x, z.y, z.radius);
      g.fillStyle(hex(colors.zone), 0.16 * fade).fillCircle(z.x, z.y, z.radius * (0.6 + 0.1 * Math.sin(this.time * 9 + z.x)));
    }
    for (const h of w.hazards) {
      if (!h.warn) continue;
      const k = Math.min(1, (w.tick - h.from + alpha) / (h.at - h.from));
      g.fillStyle(hex(colors.danger), 0.18).fillCircle(h.x, h.y, h.radius);
      g.fillStyle(hex(colors.danger), 0.3).fillCircle(h.x, h.y, h.radius * k);
      g.lineStyle(2, hex(colors.danger), 0.9).strokeCircle(h.x, h.y, h.radius);
    }
    for (const { thing, img } of this.things) {
      img.visible = !thing.used;
      if (thing.used) continue;
      const pulse = 1 + Math.sin(this.time * 3) * 0.06;
      if (thing.kind === 'exit') {
        img.setScale(1.5 * pulse);
        img.rotation = this.time;
      } else img.setScale((thing.kind === 'cache' ? 0.45 : thing.kind === 'shrine' ? 0.95 : 0.7) * pulse);
    }
  }

  /** The floor never changes, so it is painted once into a texture and drawn as one image. */
  private drawFloor(): void {
    const { map } = this.world;
    const t = map.tile;
    if (this.floor) {
      this.floor.destroy();
      this.scene.textures.remove(this.floorKey);
    }
    this.floorKey = `floor${++this.floors}`;
    const tex = this.scene.textures.createCanvas(this.floorKey, map.width, map.height)!;
    const g = tex.getContext();
    g.fillStyle = colors.void;
    g.fillRect(0, 0, map.width, map.height);
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        if (!map.isSolid(c, r)) {
          g.fillStyle = ((c >> 1) + (r >> 1)) % 2 ? colors.floorA : colors.floorB;
          g.fillRect(c * t, r * t, t, t);
          continue;
        }
        // only walls that border a floor are worth showing
        let edge = false;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!map.isSolid(c + i, r + j)) edge = true;
        if (!edge) continue;
        g.fillStyle = colors.wall;
        g.fillRect(c * t, r * t, t, t);
        g.fillStyle = colors.wallTop;
        g.fillRect(c * t + 3, r * t + 3, t - 6, t - 6);
      }
    }
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.floor = this.scene.make.image({ key: this.floorKey }, false).setOrigin(0, 0);
    this.groundLayer.add(this.floor);
  }

  private make(layer: Phaser.GameObjects.Layer): Img {
    const img = this.scene.make.image({ key: ATLAS, frame: 'px' }, false);
    img.setVisible(false);
    layer.add(img);
    return img;
  }
}

/** Mix two 0xRRGGBB colors; k = 0 gives a, 1 gives b. */
function blend(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, k)) << s;
  return ch(16) | ch(8) | ch(0);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
