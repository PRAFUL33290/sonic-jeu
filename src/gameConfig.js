/** Gameplay numbers. Change these to retune the game without hunting through systems. */

/** Size the menus and HUD were laid out for (16:9). */
export const BASE_VIEW_W = 480;
export const BASE_VIEW_H = 270;
/**
 * The visible area follows the shape of the screen, so it is filled edge to edge without black
 * bands and without stretching the picture: the game simply shows a little more of the level.
 * - Taller screen (4:3 iPad): 480 wide, 270 up to 360 high.
 * - Wider screen (phone held sideways, about 19.5:9): 270 high, 480 up to 640 wide.
 * The shape is read once when the page opens. On a phone or tablet it is the whole screen held
 * sideways (that is how the game is played, in full screen), whichever way it is held then.
 */
const VIEW = screenView();
export const VIEW_W = VIEW.w;
export const VIEW_H = VIEW.h;
/** Extra height compared with the 16:9 layout (0 on a wide screen). */
export const VIEW_EXTRA = VIEW_H - BASE_VIEW_H;
/** Extra width compared with the 16:9 layout (0 on a 16:9 or taller screen). */
export const VIEW_EXTRA_W = VIEW_W - BASE_VIEW_W;

/** Width / height of the screen the game will be played on (always the landscape shape). */
function screenRatio() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h) return 16 / 9;
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  const sw = window.screen?.width;
  const sh = window.screen?.height;
  // Touch screen: the whole screen turned sideways (the browser bars go away in full screen).
  if (touch && sw && sh) return Math.max(sw, sh) / Math.min(sw, sh);
  return w / h;
}

export function viewForRatio(ratio) {
  const even = (v) => Math.round(v / 2) * 2;
  if (ratio >= BASE_VIEW_W / BASE_VIEW_H) {
    return { w: Math.min(640, even(BASE_VIEW_H * ratio)), h: BASE_VIEW_H };
  }
  return { w: BASE_VIEW_W, h: Math.min(360, even(BASE_VIEW_W / ratio)) };
}

function screenView() {
  if (typeof window === "undefined") return { w: BASE_VIEW_W, h: BASE_VIEW_H };
  return viewForRatio(screenRatio());
}

export const SCORE = {
  enemy: 100,
  strong: 200,
  special: 500,
  secret: 1000,
  emerald: 5000,
  boss: 10000,
  ringEnd: 100,
  noDamage: 10000,
};

export const TIME_MAX = 600;

/** Tuned on a bot that only holds Right: Sonic clears an act in about 15 s, Knuckles in about 20 s. */
export function timeBonus(seconds) {
  if (seconds < 20) return 50000;
  if (seconds < 30) return 10000;
  if (seconds < 45) return 5000;
  if (seconds < 60) return 4000;
  if (seconds < 90) return 3000;
  if (seconds < 120) return 2000;
  if (seconds < 180) return 1000;
  if (seconds < TIME_MAX) return 500;
  return 0;
}

export const DIFFICULTY = {
  easy: { id: "easy", name: "Facile", lives: 6, iframe: 3.0, bossHp: 0.65, aggro: 0.7 },
  normal: { id: "normal", name: "Normal", lives: 5, iframe: 2.4, bossHp: 1, aggro: 0.9 },
  hard: { id: "hard", name: "Difficile", lives: 3, iframe: 1.4, bossHp: 1.35, aggro: 1.2 },
};

/** Ratings are the design sheet. Physics values are the real tuning. */
export const CHARACTERS = {
  sonic: {
    id: "sonic", name: "Sonic", sheet: "sonic",
    blurb: "Vitesse, Spin Dash, attaque autoguidée.",
    ratings: { speed: 10, accel: 9, jump: 8, power: 5, air: 6 },
    max: 330, accel: 820, air: 580, friction: 1200, brake: 2200,
    jumpV: 548, rollFriction: 240,
  },
  tails: {
    id: "tails", name: "Tails", sheet: "tails",
    blurb: "Vol, nage, porte ses alliés en l'air.",
    ratings: { speed: 7, accel: 7, jump: 7, power: 4, air: 10 },
    max: 265, accel: 680, air: 520, friction: 1100, brake: 1900,
    jumpV: 512, rollFriction: 260,
    flyTime: 8, flyLift: 165, flyDrop: 65,
  },
  knuckles: {
    id: "knuckles", name: "Knuckles", sheet: "knuckles",
    blurb: "Plané, escalade, coups et murs brisés.",
    ratings: { speed: 7, accel: 6, jump: 6, power: 10, air: 8 },
    max: 255, accel: 620, air: 480, friction: 1100, brake: 1850,
    jumpV: 480, rollFriction: 260,
    glide: 195, glideDrop: 46, climb: 88,
  },
};

export const WORLD = {
  gravity: 1550,
  slope: 1000,
  maxFall: 680,
  airDrag: 90,
  jumpCutRatio: 0.5,
  oxygen: 28,
  oxygenWarn: 12,
};

export const SUPER = {
  minRings: 50,
  drainPerSecond: 1,
  maxMul: 1.32,
  accelMul: 1.28,
  jumpMul: 1.12,
  /** Extra boost on top of Super while the Super Saiyan aura is fully charged (F held). */
  auraMaxMul: 1.3,
  auraAccelMul: 1.4,
  /** Red Sonic (second press on F): extra boost on top of Super. */
  redMaxMul: 1.15,
  redAccelMul: 1.2,
  /** Red Sonic's Kamehameha: charges this many times faster, and blows a crater this many times wider. */
  redKameSpeed: 3,
  redCraterMul: 2.2,
  /** Flight (fly key held): top speed in px/s, multiplied by auraMaxMul when the aura is charged. */
  flySpeed: 480,
  flyAccel: 2400,
};

export const POWERUP = {
  invincible: 20,
  speed: 15,
  speedMul: 1.45,
};

export const ZONES = [
  { id: "ghz", name: "Green Hill", acts: [1, 2, 3, 4, 5, 6], playable: true },
  { id: "cpz", name: "Chemical Plant", acts: [1, 2], playable: false },
  { id: "mz", name: "Marble", acts: [1, 2], playable: false },
  { id: "cnz", name: "Casino Night", acts: [1, 2], playable: false },
  { id: "icz", name: "Ice Cap", acts: [1, 2], playable: false },
  { id: "dez", name: "Death Egg", acts: [1, 2], playable: false },
];

/** Label of each act, from the easiest (1) to the hardest (6). Acts 3 and 6 end with Dr. Eggman. */
export const ACT_DETAILS = ["Facile", "Moyen", "Boss Dr. Eggman", "Difficile", "Très difficile", "Extrême + Eggman"];

export const LEVEL_CHOICES = ZONES.filter((zone) => zone.playable).flatMap((zone) =>
  zone.acts.map((act) => ({
    id: `${zone.id}-${act}`,
    title: `${zone.name} · Acte ${act}`,
    detail: ACT_DETAILS[act - 1],
  })),
);

/** Act order of a run: finishing one starts the next. */
export const ACT_ORDER = LEVEL_CHOICES.map(({ id }) => id);

/** Robots move and shoot faster act after act (multiplies the difficulty's own aggro). */
export const ACT_AGGRO = { "ghz-1": 0.65, "ghz-2": 0.92, "ghz-3": 1.15, "ghz-4": 1.2, "ghz-5": 1.32, "ghz-6": 1.45 };

/** Story achievement "all worlds" stays locked until six zones exist. */
export const WORLD_COUNT_FOR_CLEAR = 6;

export const SECRETS = ["ghz1-loop", "ghz1-sky", "ghz1-cave"];

export const ACHIEVEMENTS = [
  { id: "act1", name: "Premier niveau terminé" },
  { id: "rings100", name: "100 anneaux collectés" },
  { id: "rings1000", name: "1 000 anneaux collectés" },
  { id: "boss1", name: "Premier boss vaincu" },
  { id: "emeralds", name: "Toutes les émeraudes" },
  { id: "super", name: "Transformation Super Sonic" },
  { id: "noDamage", name: "Niveau terminé sans dégât" },
  { id: "asSonic", name: "Niveau terminé avec Sonic" },
  { id: "asTails", name: "Niveau terminé avec Tails" },
  { id: "asKnuckles", name: "Niveau terminé avec Knuckles" },
  { id: "allWorlds", name: "Tous les mondes terminés" },
  { id: "secrets", name: "Tous les passages secrets découverts" },
];

/** Up also jumps (Z, Up arrow, I) and Down crouches (S, Down arrow, K). The extra jump keys are optional. */
/** v10: the ` key (above right Shift on an iPad AZERTY keyboard) transforms player 2 (Tails by default). */
/** v11: the ù key (next to `) is player 2's speed key (Tails' tornado). */
/** v12: the $ key (right of ^ on an AZERTY keyboard) is player 2's throw key (Tails throws what he carries). */
export const KEYS_VERSION = 12;

/** The ` key: event.code is Backslash on an AZERTY keyboard (dead key), key:` on layouts where it types directly. */
export const BACKTICK_KEYS = ["Backslash", "key:`"];

/** The ù key, just left of ` on an AZERTY keyboard (event.code Quote). */
export const U_GRAVE_KEYS = ["Quote", "key:ù"];

/** The $ key, right of ^ on an AZERTY keyboard (event.code BracketRight). */
export const DOLLAR_KEYS = ["BracketRight", "key:$"];

export const DEFAULT_KEYS = {
  left: ["key:q"],
  right: ["key:d"],
  up: ["key:z"],
  down: ["key:s"],
  jump: ["key:z"],
  power: ["key:e", "ShiftLeft", "KeyX"],
  transform: ["key:c"],
  super: ["key:f"],
  fly: ["key:r"],
  teleport: ["key:g", "Space"],
  /** Sonic: held, the Super Saiyan aura grows (turns him Super first if he is plain Sonic). */
  aura: ["key:t"],
  /** Tails: throw the friends he carries. No key by default for J1: the jump key does it while flying. */
  throw: [],
  pause: ["Escape"],
};

export const DEFAULT_KEYS_P2 = {
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  up: ["ArrowUp"],
  down: ["ArrowDown"],
  jump: ["ArrowUp", "ShiftRight", "Numpad0"],
  power: ["Enter", "NumpadEnter", "ControlRight"],
  transform: ["Quote", "key:ù", "Numpad1"],
  super: ["Backslash", "key:`", "Numpad2"],
  fly: ["NumpadDecimal"],
  teleport: ["Numpad3"],
  aura: ["NumpadAdd"],
  throw: ["BracketRight", "key:$"],
  pause: ["Escape"],
};

export const DEFAULT_KEYS_P3 = {
  left: ["key:j", "Numpad4"],
  right: ["key:l", "Numpad6"],
  up: ["key:i", "Numpad8"],
  down: ["key:k", "Numpad5"],
  jump: ["key:i", "key:u"],
  power: ["key:o", "Numpad7"],
  transform: ["key:p", "Numpad9"],
  super: ["key:m"],
  fly: ["key:y"],
  teleport: ["key:n"],
  aura: [],
  throw: [],
  pause: ["Escape"],
};

export function statsFor(id, { superOn = false, speedShoe = false } = {}) {
  const c = CHARACTERS[id];
  const maxMul = (superOn ? SUPER.maxMul : 1) * (speedShoe ? POWERUP.speedMul : 1);
  const accelMul = superOn ? SUPER.accelMul : 1;
  const jumpMul = superOn ? SUPER.jumpMul : 1;
  return {
    max: c.max * maxMul,
    accel: c.accel * accelMul,
    air: c.air,
    friction: c.friction,
    brake: c.brake,
    jumpV: c.jumpV * jumpMul,
    rollFriction: c.rollFriction,
    gravity: WORLD.gravity,
    slope: WORLD.slope,
    maxFall: WORLD.maxFall,
    airDrag: WORLD.airDrag,
    jumpCutRatio: WORLD.jumpCutRatio,
    flyTime: c.flyTime || 0,
    flyLift: c.flyLift || 0,
    flyDrop: c.flyDrop || 0,
    glide: c.glide || 0,
    glideDrop: c.glideDrop || 0,
    climb: c.climb || 0,
  };
}

export function newRun(character, difficultyId, { players = 2, character2 = "tails", character3 = "knuckles" } = {}) {
  const diff = DIFFICULTY[difficultyId] || DIFFICULTY.normal;
  return {
    character,
    character2,
    character3,
    players,
    difficulty: diff.id,
    score: 0,
    lives: diff.lives,
    rings: 0,
    freshRings: 0,
    time: 0,
    noDamage: true,
    checkpoint: null,
    got: { rings: {}, monitors: {}, enemies: {}, secrets: {} },
    timeAttack: false,
    returnedAt: null,
  };
}
