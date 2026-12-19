import { BACKTICK_KEYS, DEFAULT_KEYS, DOLLAR_KEYS, U_GRAVE_KEYS, DEFAULT_KEYS_P2, DEFAULT_KEYS_P3, KEYS_VERSION } from "../gameConfig.js";

const KEY = "sonic-retro-adventure-v1";

function blank() {
  return {
    unlocked: { "ghz-1": true },
    cleared: {},
    bestScore: {},
    bestTime: {},
    timeAttack: {},
    emeralds: [false, false, false, false, false, false, false],
    achievements: {},
    stats: { sonic: { rings: 0, clears: 0 }, tails: { rings: 0, clears: 0 }, knuckles: { rings: 0, clears: 0 } },
    secrets: {},
    settings: {
      difficulty: "normal",
      character: "sonic",
      character2: "tails",
      character3: "knuckles",
      players: 2,
      volume: 0.5,
      music: true,
      touch: false,
      keys: { ...DEFAULT_KEYS },
      keysP2: { ...DEFAULT_KEYS_P2 },
      keysP3: { ...DEFAULT_KEYS_P3 },
      keysVersion: KEYS_VERSION,
    },
    freshRingsLifetime: 0,
  };
}

export class SaveManager {
  constructor() {
    this.data = blank();
    let savedKeysVersion = KEYS_VERSION;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        savedKeysVersion = parsed.settings?.keysVersion || 1;
        this.data = {
          ...blank(),
          ...parsed,
          settings: { ...blank().settings, ...(parsed.settings || {}) },
        };
      }
    } catch {
      this.data = blank();
    }
    const k1 = this.data.settings.keys;
    if (!k1 || (k1.left && k1.left.includes("ArrowLeft"))) {
      this.data.settings.keys = { ...DEFAULT_KEYS };
    }
    if (!this.data.settings.keysP2) {
      this.data.settings.keysP2 = { ...DEFAULT_KEYS_P2 };
    }
    if (!this.data.settings.keysP3) {
      this.data.settings.keysP3 = { ...DEFAULT_KEYS_P3 };
    }
    if (savedKeysVersion < 5) this.migrateKeys();
    // v9: Super Sonic flight key.
    for (const [name, defaults] of [["keys", DEFAULT_KEYS], ["keysP2", DEFAULT_KEYS_P2], ["keysP3", DEFAULT_KEYS_P3]]) {
      const k = this.data.settings[name];
      if (k && (!k.fly || !k.fly.length)) k.fly = [...defaults.fly];
      // Aura key (T for J1): saves made before it existed get the default.
      if (k && !Array.isArray(k.aura)) k.aura = [...defaults.aura];
    }
    if (savedKeysVersion < 10) this.addBacktickSuper();
    if (savedKeysVersion < 11) this.addPlayer2Key("transform", U_GRAVE_KEYS);
    if (savedKeysVersion < 12) this.addPlayer2Key("throw", DOLLAR_KEYS);
    if (savedKeysVersion < KEYS_VERSION) {
      this.reserveSpaceForTeleport();
      this.data.settings.keysVersion = KEYS_VERSION;
    }
    if (![1, 2, 3].includes(this.data.settings.players)) {
      this.data.settings.players = 2;
    }
    if (!this.data.settings.character2) this.data.settings.character2 = "tails";
    if (!this.data.settings.character3) this.data.settings.character3 = "knuckles";
    if (typeof this.data.settings.music !== "boolean") this.data.settings.music = true;
  }

  /** Up is also a jump key: make sure each player's Up key is in its jump list. */
  migrateKeys() {
    const sets = [
      ["keys", DEFAULT_KEYS],
      ["keysP2", DEFAULT_KEYS_P2],
      ["keysP3", DEFAULT_KEYS_P3],
    ];
    for (const [name, defaults] of sets) {
      const k = this.data.settings[name] || (this.data.settings[name] = { ...defaults });
      const upKey = (k.up && k.up[0]) || defaults.up[0];
      k.jump = [upKey, ...(k.jump || []).filter((code) => code !== upKey)];
      // v4: dedicated Super Sonic key.
      if (!k.super || !k.super.length) k.super = [...defaults.super];
      // v5: Sonic's teleport key.
      if (!k.teleport || !k.teleport.length) k.teleport = name === "keys" ? ["key:g"] : [...defaults.teleport];
    }
    // Numpad0 was both J2 jump and J3 power.
    const p3 = this.data.settings.keysP3;
    if (p3.power && p3.power.length > 1) p3.power = p3.power.filter((code) => code !== "Numpad0");
  }

  /** Gives player 2's `action` the `codes` first (shown in the help), and takes them off every other action. */
  addPlayer2Key(action, codes) {
    const { keys, keysP2, keysP3 } = this.data.settings;
    for (const bindings of [keys, keysP2, keysP3]) {
      for (const [name, list] of Object.entries(bindings || {})) {
        if (Array.isArray(list)) bindings[name] = list.filter((code) => !codes.includes(code));
      }
    }
    keysP2[action] = [...codes, ...(keysP2[action] || [])];
  }

  /** v10: the ` key becomes player 2's transformation key (no numeric keypad on an iPad keyboard). */
  addBacktickSuper() {
    const { keys, keysP2, keysP3 } = this.data.settings;
    for (const bindings of [keys, keysP2, keysP3]) {
      for (const [action, codes] of Object.entries(bindings || {})) {
        if (bindings === keysP2 && action === "super") continue;
        if (Array.isArray(codes)) bindings[action] = codes.filter((code) => !BACKTICK_KEYS.includes(code));
      }
    }
    const current = (keysP2.super || []).filter((code) => !BACKTICK_KEYS.includes(code));
    keysP2.super = [...BACKTICK_KEYS, ...current];
  }

  reserveSpaceForTeleport() {
    const { keys, keysP2, keysP3 } = this.data.settings;
    for (const [bindings, defaults] of [[keys, DEFAULT_KEYS], [keysP2, DEFAULT_KEYS_P2], [keysP3, DEFAULT_KEYS_P3]]) {
      for (const [action, codes] of Object.entries(bindings)) {
        if (!codes?.includes("Space") || (bindings === keys && action === "teleport")) continue;
        const remaining = codes.filter((code) => code !== "Space");
        bindings[action] = remaining.length ? remaining : [...(defaults[action] || [])];
      }
      const up = bindings.up?.[0] || defaults.up[0];
      if (!bindings.jump?.includes(up)) bindings.jump = [up, ...(bindings.jump || [])];
    }
    const alternate = (keys.teleport || []).filter((code) => code !== "Space");
    const gRebound = Object.entries(keys).some(([action, codes]) => action !== "teleport" && codes?.includes("key:g"));
    if (!alternate.length && !gRebound) alternate.push("key:g");
    keys.teleport = [...alternate, "Space"];
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
  }

  get emeralds() {
    return this.data.emeralds.filter(Boolean).length;
  }

  unlock(levelId) {
    this.data.unlocked[levelId] = true;
    this.save();
  }

  isUnlocked(levelId) {
    return !!this.data.unlocked[levelId];
  }

  recordClear({ levelId, character, score, time, noDamage, timeAttack }) {
    this.data.cleared[levelId] = true;
    // Finishing an act opens the next one (ghz-1 -> ghz-2 ... ghz-5 -> ghz-6).
    const act = /^ghz-(\d)$/.exec(levelId);
    if (act && Number(act[1]) < 6) this.data.unlocked[`ghz-${Number(act[1]) + 1}`] = true;
    const key = `${character}|${levelId}|${this.data.settings.difficulty}`;
    if (!timeAttack) {
      const prev = this.data.bestScore[key];
      if (!prev || score > prev.score) this.data.bestScore[key] = { score, time, noDamage };
      const prevT = this.data.bestTime[key];
      if (!prevT || time < prevT) this.data.bestTime[key] = time;
      this.data.stats[character].clears += 1;
    } else {
      const prev = this.data.timeAttack[key];
      if (!prev || time < prev) this.data.timeAttack[key] = time;
    }
    this.save();
  }

  addFreshRings(character, n) {
    this.data.freshRingsLifetime += n;
    this.data.stats[character].rings += n;
    this.save();
  }

  grantEmerald() {
    const i = this.data.emeralds.findIndex((v) => !v);
    if (i < 0) return -1;
    this.data.emeralds[i] = true;
    this.save();
    return i;
  }

  foundSecret(id) {
    if (this.data.secrets[id]) return false;
    this.data.secrets[id] = true;
    this.save();
    return true;
  }

  achieve(id) {
    if (this.data.achievements[id]) return false;
    this.data.achievements[id] = true;
    this.save();
    return true;
  }
}
