/** Keyboard, gamepad and the on-screen buttons in index.html. */

export const touchState = {
  left: false, right: false, up: false, down: false,
  jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false,
};

const edges = { jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false };

/** Buttons that are not a player action: they send the same hotkey as the keyboard (H help, V invincible). */
const HOTKEY_BUTTONS = { help: "KeyH", god: "KeyV" };

/** Phaser 3.80 maps names like LEFT and SPACE, not event.code (ArrowLeft, KeyX). */
const pressed = new Set();
const codeToKey = new Map();
let keyboardHooked = false;
/** True right after a dead key (` on AZERTY): the next key may type an accented letter. */
let afterDeadKey = false;

/**
 * Letter each physical key types, learned from plain presses (no Shift, no dead key just before).
 * After a dead key an iPad can report the next key as "`", "è" or "`f": the letter learned for that
 * key is used instead, so F stays F for player 1 whatever player 2 just pressed.
 */
const learned = new Map();
/** Before a key has been learned: letters that differ between AZERTY (the default) and the codes. */
const AZERTY_GUESS = { KeyQ: "a", KeyA: "q", KeyW: "z", KeyZ: "w", Semicolon: "m", KeyM: ",", Quote: "ù" };

/**
 * Every fresh press (not an auto-repeat) gets a number. A player sees the press on the next frame
 * even if the key was already let go (an iPad sends the dead key's press and release together)
 * or if its release was never sent (the key looked "stuck").
 */
let pressSeq = 0;
const freshAt = new Map();

/** A key whose release never comes (dead key on iPad) is let go after this long without news. */
const STUCK_MS = 1500;
const stuckTimers = new Map();

function release(code) {
  pressed.delete(code);
  const kt = codeToKey.get(code);
  if (kt) {
    pressed.delete(kt);
    codeToKey.delete(code);
  }
  clearTimeout(stuckTimers.get(code));
  stuckTimers.delete(code);
}

function letterFor(e, afterDead) {
  const plain = e.key && e.key.length === 1 && e.key !== " " && !afterDead &&
    !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
  if (plain && !learned.has(e.code)) learned.set(e.code, e.key.toLowerCase());
  if (learned.has(e.code)) return learned.get(e.code);
  if (plain) return e.key.toLowerCase();
  if (afterDead && e.code.startsWith("Key")) return AZERTY_GUESS[e.code] || e.code.slice(3).toLowerCase();
  // Several keys held (R + F + E): some keyboards report an odd e.key ("Unidentified", ""):
  // the physical key still gives its letter.
  const typed = typedKey(e.key, afterDead);
  if (!typed && /^Key[A-Z]$/.test(e.code)) return AZERTY_GUESS[e.code] || e.code.slice(3).toLowerCase();
  return typed;
}

export function hookKeyboard() {
  if (keyboardHooked || typeof window === "undefined") return;
  keyboardHooked = true;
  window.addEventListener("keydown", (e) => {
    if (!e.code) return;
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    const typed = letterFor(e, afterDeadKey);
    afterDeadKey = e.key === "Dead";
    pressed.add(e.code);
    const kt = typed ? `key:${typed}` : null;
    if (kt) {
      pressed.add(kt);
      codeToKey.set(e.code, kt);
    }
    if (!e.repeat) {
      pressSeq += 1;
      freshAt.set(e.code, pressSeq);
      if (kt) freshAt.set(kt, pressSeq);
    }
    // Dead keys may never send their release: let go after a while unless they keep repeating.
    if (e.key === "Dead") {
      clearTimeout(stuckTimers.get(e.code));
      stuckTimers.set(e.code, setTimeout(() => release(e.code), STUCK_MS));
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code) release(e.code);
  });
  window.addEventListener("blur", () => {
    pressed.clear();
    codeToKey.clear();
  });
}

/**
 * The letter a key types, without accents. On an AZERTY keyboard ` is a "dead key": the next key
 * then types an accented letter (E gives è) or two characters ("`q"). Both count as the plain key.
 */
function typedKey(key, afterDead) {
  if (!key || key === "Dead") return null;
  let k = key;
  if (afterDead && k.length === 2 && "`^¨´~".includes(k[0])) k = k.slice(1);
  if (k.length !== 1) return null;
  if (afterDead) k = k.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || k;
  return k.toLowerCase();
}

/** Keys the game sees as held right now (for the ?touches diagnostic panel). */
export function heldKeys() {
  return [...pressed].filter((k) => !k.startsWith("key:")).map(formatKeyLabel);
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
    BracketRight: "$",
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
    // data-also: a second action held by the same button (the Up arrow also jumps, like Z).
    const acts = [act, ...(el.dataset.also ? el.dataset.also.split(" ") : [])];
    if (HOTKEY_BUTTONS[act]) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("touch-hotkey", { detail: HOTKEY_BUTTONS[act] }));
      });
      return;
    }
    const down = (e) => {
      e.preventDefault();
      active.set(e.pointerId ?? "m", acts);
      acts.forEach((a) => set(a, true));
    };
    const up = (e) => {
      const held = active.get(e.pointerId ?? "m");
      active.delete(e.pointerId ?? "m");
      if (held) held.forEach((a) => set(a, false));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  });
}

export function consumeTouchEdges() {
  const out = { ...edges };
  edges.jump = edges.power = edges.transform = edges.super = edges.fly = edges.teleport = edges.pause = false;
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
      throwPressed: false, hasThrowKey: false, aura: false,
    };
  }

  just(codes, name) {
    const list = (codes || []).filter((code) => code !== "Space");
    if (this.playerIndex === 0 && (name === "teleport" || name === "spaceJump")) list.push("Space");
    const held = list.some((code) => pressed.has(code));
    // A fresh press since this player's last look counts, even if the key is already up again.
    const fresh = list.some((code) => (freshAt.get(code) || 0) > this.seenSeq);
    const down = held || fresh;
    const isPressed = (down && !this.prevDown[name]) || fresh;
    this.prevDown[name] = held;
    return { down, pressed: isPressed };
  }

  poll(character) {
    const k = this.keys;
    if (this.seenSeq === undefined) this.seenSeq = pressSeq;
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
    const throwKey = this.just(k.throw, "throw");
    const auraKey = this.just(k.aura, "aura");
    const gp = readGamepad(this.playerIndex);
    const useTouch = this.playerIndex === 0;
    const touchEdge = useTouch ? consumeTouchEdges() : { jump: false, power: false, transform: false, super: false, fly: false, teleport: false, pause: false };
    const direction = {
      left: left.down || gp.left || (useTouch && touchState.left),
      right: right.down || gp.right || (useTouch && touchState.right),
      up: up.down || gp.up || (useTouch && touchState.up),
      down: down.down || gp.down || (useTouch && touchState.down),
    };
    const superHeld = superKey.down || gp.super || (useTouch && touchState.super);
    // Space still acts as a teleport modifier. It only adds a jump outside a direction or Super combo.
    const space = character === "sonic" && useTouch ? this.just([], "spaceJump") : null;
    const spaceCanJump = space && !Object.values(direction).some(Boolean) && !superHeld;
    this.snap = {
      ...direction,
      jump: jump.down || gp.jump || (useTouch && touchState.jump) || !!(spaceCanJump && space.down),
      power: power.down || gp.power || (useTouch && touchState.power),
      transform: transform.down || gp.transform || (useTouch && touchState.transform),
      super: superHeld,
      fly: fly.down || gp.fly || (useTouch && touchState.fly),
      teleport: teleport.down || gp.teleport || (useTouch && touchState.teleport),
      pause: pause.down || gp.pause || (useTouch && touchState.pause),
      jumpPressed: jump.pressed || gp.jumpPressed || touchEdge.jump || !!(spaceCanJump && space.pressed),
      powerPressed: power.pressed || gp.powerPressed || touchEdge.power,
      transformPressed: transform.pressed || gp.transformPressed || touchEdge.transform,
      superPressed: superKey.pressed || gp.superPressed || touchEdge.super,
      flyPressed: fly.pressed || gp.flyPressed || touchEdge.fly,
      teleportPressed: teleport.pressed || gp.teleportPressed || touchEdge.teleport,
      pausePressed: pause.pressed || gp.pausePressed || touchEdge.pause,
      // Tails throws the friends he carries ($ for J2). A player with no throw key uses the jump key in flight.
      throwPressed: throwKey.pressed,
      hasThrowKey: (k.throw || []).length > 0,
      // Sonic: aura key held (T for J1).
      aura: auraKey.down || !!gp.aura,
    };
    this.seenSeq = pressSeq;
    return this.snap;
  }
}

const gpPrevMap = [{}, {}];

export function readGamepad(index = 0) {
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
  const map = { jump: 0, power: 1, super: 2, transform: 3, fly: 4, teleport: 5, aura: 6, pause: 9 };
  for (const name of Object.keys(map)) {
    const isPressed = !!pad.buttons[map[name]]?.pressed;
    out[name] = isPressed;
    out[name + "Pressed"] = isPressed && !gpPrev[name];
    gpPrev[name] = isPressed;
  }
  return out;
}
