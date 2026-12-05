/** Keyboard, gamepad and the on-screen buttons in index.html. */

export const touchState = {
  left: false, right: false, up: false, down: false,
  jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false,
};

const edges = { jump: false, power: false, transform: false, super: false, teleport: false, pause: false };

/** Phaser 3.80 maps names like LEFT and SPACE, not event.code (ArrowLeft, KeyX). */
const pressed = new Set();
const codeToKey = new Map();
let keyboardHooked = false;
/** True right after a dead key (` on AZERTY): the next key may type an accented letter. */
let afterDeadKey = false;

export function hookKeyboard() {
  if (keyboardHooked || typeof window === "undefined") return;
  keyboardHooked = true;
  window.addEventListener("keydown", (e) => {
    if (!e.code) return;
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    pressed.add(e.code);
    const typed = typedKey(e.key, afterDeadKey);
    afterDeadKey = e.key === "Dead";
    if (typed) {
      const kt = `key:${typed}`;
      pressed.add(kt);
      codeToKey.set(e.code, kt);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code) {
      pressed.delete(e.code);
      const kt = codeToKey.get(e.code);
      if (kt) {
        pressed.delete(kt);
        codeToKey.delete(e.code);
      }
    }
    const typed = typedKey(e.key, false);
    if (typed) pressed.delete(`key:${typed}`);
  });
  window.addEventListener("blur", () => {
    pressed.clear();
    codeToKey.clear();
  });
}

/**
 * The letter a key types, without accents. On an AZERTY keyboard ` is a "dead key": the next key
 * then types an accented letter (E gives è) or two characters ("`q"). Both count as the plain key,
 * so pressing ` for Tails never swallows the next key of player 1.
 */
function typedKey(key, afterDead) {
  if (!key || key === "Dead") return null;
  let k = key;
  if (afterDead && k.length === 2 && "`^¨´~".includes(k[0])) k = k.slice(1);
  if (k.length !== 1) return null;
  if (afterDead) k = k.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || k;
  return k.toLowerCase();
}

export function isCodeDown(code) {
  return pressed.has(code);
}

export function formatKeyLabel(code) {
  if (!code) return "?";
  if (code.startsWith("key:")) return code.slice(4).toUpperCase();
  const map = {
    ArrowLeft: "← Gauche",
    ArrowRight: "→ Droite",
    ArrowUp: "↑ Haut",
    ArrowDown: "↓ Bas",
    Space: "Espace",
    Escape: "Échap",
    Enter: "Entrée",
    ShiftLeft: "Shift G",
    ShiftRight: "Shift D",
    Backslash: "`",
    Quote: "ù",
    ControlRight: "Ctrl D",
    Numpad0: "Pav. 0",
    Numpad1: "Pav. 1",
    Numpad2: "Pav. 2",
    Numpad3: "Pav. 3",
    NumpadEnter: "Pav. Entrée",
  };
  if (map[code]) return map[code];
  if (code.startsWith("Key")) return code.slice(3);
  return code;
}

export function bindTouchControls(root = document) {
  const pad = root.querySelector("#touch");
  if (!pad || pad.dataset.bound) return;
  pad.dataset.bound = "1";
  const active = new Map();
  const set = (act, on) => {
    if (!(act in touchState)) return;
    touchState[act] = on;
    if (on && act in edges) edges[act] = true;
  };
  pad.querySelectorAll("[data-act]").forEach((el) => {
    const act = el.dataset.act;
    const down = (e) => {
      e.preventDefault();
      active.set(e.pointerId ?? "m", act);
      set(act, true);
    };
    const up = (e) => {
      const a = active.get(e.pointerId ?? "m");
      active.delete(e.pointerId ?? "m");
      if (a) set(a, false);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  });
}

export function consumeTouchEdges() {
  const out = { ...edges };
  edges.jump = edges.power = edges.transform = edges.super = edges.teleport = edges.pause = false;
  return out;
}

export class InputManager {
  constructor(scene, keys, playerIndex = 0) {
    this.scene = scene;
    this.keys = keys;
    this.playerIndex = playerIndex;
    this.kb = scene.input.keyboard;
    this.prevDown = {};
    this.snap = this.blank();
  }

  blank() {
    return {
      left: false, right: false, up: false, down: false,
      jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false,
      jumpPressed: false, powerPressed: false, transformPressed: false, superPressed: false, flyPressed: false, teleportPressed: false, pausePressed: false,
    };
  }

  just(codes, name) {
    const spaceTeleport = name === "teleport" && this.playerIndex === 0 && pressed.has("Space");
    const down = spaceTeleport || (codes || []).some((code) => code !== "Space" && pressed.has(code));
    const isPressed = down && !this.prevDown[name];
    this.prevDown[name] = down;
    return { down, pressed: isPressed };
  }

  poll() {
    const k = this.keys;
    const left = this.just(k.left, "left");
    const right = this.just(k.right, "right");
    const up = this.just(k.up, "up");
    const down = this.just(k.down, "down");
    const jump = this.just(k.jump, "jump");
    const power = this.just(k.power, "power");
    const transform = this.just(k.transform, "transform");
    const superKey = this.just(k.super, "super");
    const fly = this.just(k.fly, "fly");
    const teleport = this.just(k.teleport, "teleport");
    const pause = this.just(k.pause, "pause");
    const gp = readGamepad(this.playerIndex);
    const useTouch = this.playerIndex === 0;
    const touchEdge = useTouch ? consumeTouchEdges() : { jump: false, power: false, transform: false, super: false, teleport: false, pause: false };
    this.snap = {
      left: left.down || gp.left || (useTouch && touchState.left),
      right: right.down || gp.right || (useTouch && touchState.right),
      up: up.down || gp.up || (useTouch && touchState.up),
      down: down.down || gp.down || (useTouch && touchState.down),
      jump: jump.down || gp.jump || (useTouch && touchState.jump),
      power: power.down || gp.power || (useTouch && touchState.power),
      transform: transform.down || gp.transform || (useTouch && touchState.transform),
      super: superKey.down || gp.super || (useTouch && touchState.super),
      fly: fly.down || gp.fly,
      teleport: teleport.down || gp.teleport || (useTouch && touchState.teleport),
      pause: pause.down || gp.pause || (useTouch && touchState.pause),
      jumpPressed: jump.pressed || gp.jumpPressed || touchEdge.jump,
      powerPressed: power.pressed || gp.powerPressed || touchEdge.power,
      transformPressed: transform.pressed || gp.transformPressed || touchEdge.transform,
      superPressed: superKey.pressed || gp.superPressed || touchEdge.super,
      flyPressed: fly.pressed || gp.flyPressed,
      teleportPressed: teleport.pressed || gp.teleportPressed || touchEdge.teleport,
      pausePressed: pause.pressed || gp.pausePressed || touchEdge.pause,
    };
    return this.snap;
  }
}

const gpPrevMap = [{}, {}];

function readGamepad(index = 0) {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads() || []).filter(Boolean) : [];
  const pad = pads[index] || null;
  const gpPrev = gpPrevMap[index] || (gpPrevMap[index] = {});
  const out = {
    left: false, right: false, up: false, down: false,
    jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false,
    jumpPressed: false, powerPressed: false, transformPressed: false, superPressed: false, flyPressed: false, teleportPressed: false, pausePressed: false,
  };
  if (!pad) return out;
  const ax = pad.axes[0] || 0;
  const ay = pad.axes[1] || 0;
  out.left = ax < -0.4 || pad.buttons[14]?.pressed;
  out.right = ax > 0.4 || pad.buttons[15]?.pressed;
  out.up = ay < -0.45 || pad.buttons[12]?.pressed;
  out.down = ay > 0.45 || pad.buttons[13]?.pressed;
  const map = { jump: 0, power: 1, super: 2, transform: 3, fly: 4, teleport: 5, pause: 9 };
  for (const name of Object.keys(map)) {
    const isPressed = !!pad.buttons[map[name]]?.pressed;
    out[name] = isPressed;
    out[name + "Pressed"] = isPressed && !gpPrev[name];
    gpPrev[name] = isPressed;
  }
  return out;
}
