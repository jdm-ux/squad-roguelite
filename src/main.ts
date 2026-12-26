import Phaser from 'phaser';
import { BattleScene } from './scenes/battle';
import { RunScene } from './scenes/runScene';
import { colors, useWorld } from './theme';
import { initUi } from './ui/dom';
import './ui/ui.css';

useWorld('dance');
initUi();

/** Render at device resolution, capped so high-density laptops are not overworked. */
const density = () => Math.min(window.devicePixelRatio || 1, 2);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: colors.background,
  scale: { mode: Phaser.Scale.NONE, width: innerWidth * density(), height: innerHeight * density(), zoom: 1 / density() },
  render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', powerPreference: 'high-performance' },
  audio: { noAudio: true },
  banner: false,
  scene: [RunScene, BattleScene],
});

window.addEventListener('resize', () => {
  game.scale.setZoom(1 / density());
  game.scale.resize(innerWidth * density(), innerHeight * density());
});

// For the browser check and the console.
(globalThis as Record<string, unknown>).squadGame = game;
