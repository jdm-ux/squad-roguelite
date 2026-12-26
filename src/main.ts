import Phaser from 'phaser';
import { BattleScene } from './scenes/battle';
import { RunScene } from './scenes/runScene';
import { colors, useWorld } from './theme';
import { fitScreen, screenSize } from './render/screen';
import { initUi } from './ui/dom';
import './ui/ui.css';

useWorld('salvage');
initUi();

const first = screenSize();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: colors.background,
  scale: { mode: Phaser.Scale.NONE, ...first },
  render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', powerPreference: 'high-performance' },
  audio: { noAudio: true },
  banner: false,
  scene: [RunScene, BattleScene],
});

window.addEventListener('resize', () => fitScreen(game));

// For the browser check and the console.
(globalThis as Record<string, unknown>).squadGame = game;
