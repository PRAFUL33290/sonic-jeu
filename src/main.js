import { VIEW_H, VIEW_W } from "./gameConfig.js";
import { bindTouchControls, hookKeyboard } from "./managers/InputManager.js";
import { BootScene } from "./scenes/BootScene.js";
import { GameScene } from "./scenes/GameScene.js";
import { GameOverScene, MenuScene } from "./scenes/MenuScene.js";

bindTouchControls(document);
hookKeyboard();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: "#041018",
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, GameScene, GameOverScene],
  audio: { disableWebAudio: false },
});

window.__SONIC_GAME__ = game;
