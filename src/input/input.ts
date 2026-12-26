import Phaser from 'phaser';

/**
 * The only place that reads devices. Everything else asks for intentions, so touch
 * or gamepad support means adding a source here and nothing more.
 */
export class InputRouter {
  /** Wanted direction, each axis -1..1. */
  moveX = 0;
  moveY = 0;
  private pauseQueued = false;
  private zoomSteps = 0;
  private readonly keys: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;
    kb.on('keydown-ESC', () => (this.pauseQueued = true));
    scene.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => (this.zoomSteps -= Math.sign(dy)));
    // A key released while the window is unfocused never reports it.
    scene.game.events.on(Phaser.Core.Events.BLUR, () => kb.resetKeys());
  }

  poll(): void {
    const k = this.keys;
    this.moveX = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    this.moveY = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
  }

  takePause(): boolean {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  takeZoom(): number {
    const z = this.zoomSteps;
    this.zoomSteps = 0;
    return z;
  }
}
