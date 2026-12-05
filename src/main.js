import { VIEW_H, VIEW_W } from "./gameConfig.js";
import { bindTouchControls, heldKeys, hookKeyboard } from "./managers/InputManager.js";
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

// Diagnostic: open the game with ?touches in the address to see the keys the game receives
// and Sonic's actions (Vol R, Super F, Pouvoir E, Kamehameha). Helps when a key combo does nothing.
if (/[?&]touches\b/.test(location.search)) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99;padding:6px 10px;font:14px monospace;" +
    "color:#fff;background:rgba(0,0,0,.75);border-radius:6px;pointer-events:none;white-space:pre";
  document.body.appendChild(box);
  const on = (v) => (v ? "OUI" : "non");
  const tick = () => {
    const scene = game.scene.getScene("game");
    const inp = scene?.lastInputs?.[0];
    const pl = scene?.players?.[0];
    let text = `Touches tenues : ${heldKeys().join(" + ") || "aucune"}`;
    if (inp) text += `\nVol ${on(inp.fly)} · Super ${on(inp.super)} · Pouvoir ${on(inp.power)}`;
    if (pl?.kame) text += `\nKAMEHAMEHA ${Math.round(pl.kame.charge * 100)} %`;
    box.textContent = text;
    requestAnimationFrame(tick);
  };
  tick();
}
