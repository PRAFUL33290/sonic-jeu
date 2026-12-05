import { ACHIEVEMENTS, CHARACTERS, DEFAULT_KEYS, DEFAULT_KEYS_P2, DEFAULT_KEYS_P3, DIFFICULTY, LEVEL_CHOICES, VIEW_EXTRA, VIEW_H, ZONES, newRun } from "../gameConfig.js";

/**
 * Menus are laid out on 480 x 270 (16:9). On a taller screen (iPad) they stay centred and the
 * picture behind them is stretched over the whole screen, dimmed, so there are no black bands.
 */
function centreLayout(scene, imageKey) {
  scene.cameras.main.setScroll(0, -VIEW_EXTRA / 2);
  if (!VIEW_EXTRA || !imageKey || !scene.textures.exists(imageKey)) return null;
  const k = VIEW_H / 270;
  return scene.add.image(240, 135, imageKey, "__BASE").setDisplaySize(480 * k, 270 * k).setTint(0x8090a8);
}
import { getAudio } from "../managers/AudioManager.js";
import { formatKeyLabel, hookKeyboard } from "../managers/InputManager.js";
import { SaveManager } from "../managers/SaveManager.js";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("menu");
  }

  create(data) {
    this.save = data.save || new SaveManager();
    this.registry.set("save", this.save);
    this.audio = getAudio(this.save.data.settings.volume);
    this.audio.setMusicEnabled(this.save.data.settings.music !== false);
    this.audio.startMusic("title");

    this.page = "main";
    this.rebind = null;
    this.rebindPlayer = 1;
    this.nodes = [];
    this.titleBack = centreLayout(this, "title");
    if (this.textures.exists("title")) {
      this.titleImg = this.add.image(240, 135, "title", "__BASE").setDisplaySize(480, 270);
    }
    this.subBg = this.add.graphics().setVisible(false);
    this.drawSubmenuBg();
    this.root = this.add.container(0, 0);
    this.draw();
    hookKeyboard();
    this.onWindowKey = (ev) => this.onKey(ev);
    window.addEventListener("keydown", this.onWindowKey);
    this.events.once("shutdown", () => window.removeEventListener("keydown", this.onWindowKey));
  }

  drawSubmenuBg() {
    const g = this.subBg;
    g.clear();
    // Retro Sonic sky gradient
    const top = -VIEW_EXTRA / 2;
    const bottom = 270 + VIEW_EXTRA / 2;
    g.fillGradientStyle(0x071b48, 0x071b48, 0x12479c, 0x12479c, 1);
    g.fillRect(0, top, 480, bottom - top);
    // Subtle retro pixel stars / rings in upper sky
    g.fillStyle(0x88ccff, 0.45);
    for (let i = 0; i < 28; i++) {
      const sx = (i * 73 + 19) % 468 + 6;
      const sy = (i * 37 + 11) % 160 + 6;
      g.fillRect(sx, sy, 2, 2);
    }
    // Checkered Green Hill border strip along the bottom
    const groundY = 236;
    g.fillStyle(0x28b832, 1);
    g.fillRect(0, groundY, 480, 5);
    g.fillStyle(0x52e048, 1);
    g.fillRect(0, groundY, 480, 2);
    for (let y = groundY + 5; y < bottom; y += 8) {
      for (let x = 0; x < 480; x += 8) {
        const light = (((x / 8) | 0) + (((y - groundY - 5) / 8) | 0)) % 2 === 0;
        g.fillStyle(light ? 0xc46b20 : 0x7c370e, 1);
        g.fillRect(x, y, 8, 8);
      }
    }
    // Clean dark-navy framed panel for submenu content
    g.fillStyle(0x06162e, 0.88);
    g.fillRoundedRect(24, 12, 432, 246, 10);
    g.lineStyle(2, 0xffe14a, 0.95);
    g.strokeRoundedRect(24, 12, 432, 246, 10);
    g.lineStyle(1, 0x3b8ef0, 0.7);
    g.strokeRoundedRect(28, 16, 424, 238, 8);
  }

  clear() {
    this.root.removeAll(true);
  }

  button(x, y, label, fn) {
    const t = this.add.text(x, y, label, {
      fontFamily: "monospace", fontSize: "13px", color: "#fff4b0", backgroundColor: "#16324a",
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    t.on("pointerdown", () => fn());
    this.root.add(t);
    return t;
  }

  label(x, y, text, size = 13, color = "#ffffff") {
    const t = this.add.text(x, y, text, { fontFamily: "monospace", fontSize: `${size}px`, color, align: "center" }).setOrigin(0.5);
    this.root.add(t);
    return t;
  }

  homeButton(y, label, fn, primary = false) {
    const x = 240;
    const w = 206;
    const h = primary ? 30 : 26;
    const bevel = 9;
    const vertices = [
      { x: x - w / 2 + bevel, y: y - h / 2 },
      { x: x + w / 2, y: y - h / 2 },
      { x: x + w / 2 - bevel, y: y + h / 2 },
      { x: x - w / 2, y: y + h / 2 },
    ];
    const frame = this.add.graphics();
    this.root.add(frame);
    const paint = (active) => {
      frame.clear();
      frame.fillStyle(0x020d23, 0.9).fillPoints(vertices.map((p) => ({ x: p.x, y: p.y + 3 })), true);
      frame.fillStyle(primary ? (active ? 0xffec94 : 0xffcb43) : (active ? 0x254e87 : 0x0c244e));
      frame.fillPoints(vertices, true);
      frame.lineStyle(1, active || primary ? 0xfff0a3 : 0x84b9ee).strokePoints(vertices, true);
    };
    paint(false);
    this.root.add(this.add.text(x, y, label, {
      fontFamily: "Arial, sans-serif",
      fontStyle: "bold",
      fontSize: primary ? "16px" : "13px",
      color: primary ? "#081731" : "#f2f7ff",
    }).setOrigin(0.5));
    const hit = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
    hit.on("pointerover", () => paint(true));
    hit.on("pointerout", () => paint(false));
    hit.on("pointerdown", () => {
      this.audio.click();
      fn();
    });
    this.root.add(hit);
  }

  draw() {
    this.clear();
    const s = this.save.data;
    const isMain = this.page === "main";
    if (this.subBg) this.subBg.setVisible(!isMain);
    if (this.titleImg) this.titleImg.setVisible(isMain);
    if (this.titleBack) this.titleBack.setVisible(isMain);

    if (isMain) {
      const shade = this.add.graphics();
      shade.fillGradientStyle(0x050e2b, 0x050e2b, 0x081b41, 0x081b41, 0.68, 0.68, 0.12, 0.12);
      shade.fillRect(0, 0, 480, 270);
      this.root.add(shade);
      const cast = [
        { x: 90, y: 205, key: "sonic", frame: "17", scale: 2.4 },
        { x: 391, y: 119, key: "tails", frame: "30", scale: 1.8, flip: true },
        { x: 398, y: 210, key: "knuckles", frame: "1", scale: 1.9, flip: true },
      ];
      for (const { x, y, key, frame, scale, flip } of cast) {
        this.root.add(this.add.image(x, y, key, frame).setScale(scale).setFlipX(!!flip));
      }
      this.root.add(this.add.text(240, 56, "SONIC", {
        fontFamily: "Arial Black, Arial, sans-serif",
        fontStyle: "bold italic",
        fontSize: "59px",
        color: "#ffda65",
        stroke: "#081a42",
        strokeThickness: 6,
        shadow: { offsetX: 2, offsetY: 4, color: "#0c2351", fill: true },
      }).setOrigin(0.5));
      this.root.add(this.add.text(240, 99, "RETRO ADVENTURE", {
        fontFamily: "monospace", fontStyle: "bold", fontSize: "14px", color: "#ffffff",
        stroke: "#081a42", strokeThickness: 4, letterSpacing: 4,
      }).setOrigin(0.5));

      this.homeButton(151, "JOUER", () => this.goto("stage"), true);
      this.homeButton(186, "Options · Choix des joueurs", () => this.goto("options"));
      this.homeButton(219, "Crédits", () => this.goto("credits"));
    } else if (this.page === "credits") {
      this.label(240, 36, "CRÉDITS", 16, "#ffe14a");
      this.label(240, 83, "Sonic Retro Adventure", 14);
      this.label(240, 108, "Projet de fans · PRAFUL33290", 11, "#d0e4ff");
      this.label(240, 134, "Univers Sonic the Hedgehog · SEGA", 11, "#d0e4ff");
      this.label(240, 160, "Moteur du jeu · Phaser 3", 11, "#d0e4ff");
      this.button(240, 238, "RETOUR", () => this.goto("main"));
    } else if (this.page === "options") {
      const nPlayers = s.settings.players || 2;
      this.label(240, 28, "OPTIONS", 16, "#ffe14a");
      this.label(240, 52, "NOMBRE DE JOUEURS", 10, "#9ee6ff");
      this.button(125, 74, nPlayers === 1 ? "★ 1 JOUEUR" : "1 JOUEUR", () => {
        this.audio.click();
        s.settings.players = 1;
        this.save.save();
        this.draw();
      });
      this.button(240, 74, nPlayers === 2 ? "★ 2 JOUEURS" : "2 JOUEURS", () => {
        this.audio.click();
        s.settings.players = 2;
        this.save.save();
        this.draw();
      });
      this.button(355, 74, nPlayers === 3 ? "★ 3 JOUEURS" : "3 JOUEURS", () => {
        this.audio.click();
        s.settings.players = 3;
        this.save.save();
        this.draw();
      });
      this.button(240, 110, "PERSONNAGES (J1 / J2 / J3)", () => this.goto("character"));
      this.button(240, 140, "COMMANDES & POUVOIRS", () => this.goto("keys"));
      this.button(155, 172, "DIFFICULTÉ", () => this.goto("difficulty"));
      this.button(325, 172, s.settings.music !== false ? "MUSIQUE : OUI" : "MUSIQUE : NON", () => {
        s.settings.music = !(s.settings.music !== false);
        this.audio.setMusicEnabled(s.settings.music);
        if (s.settings.music) this.audio.startMusic("title");
        this.save.save();
        this.draw();
      });
      this.button(240, 204, s.settings.invincible ? "INVINCIBLE : OUI" : "INVINCIBLE : NON", () => {
        this.audio.click();
        s.settings.invincible = !s.settings.invincible;
        this.save.save();
        this.draw();
      });
      this.button(240, 238, "RETOUR", () => this.goto("main"));
    } else if (this.page === "character") {
      this.label(240, 26, "PERSONNAGES  (J1 · J2 · J3)", 14, "#ffe14a");
      let x = 96;
      for (const c of Object.values(CHARACTERS)) {
        const p1 = s.settings.character === c.id;
        const p2 = s.settings.character2 === c.id;
        const p3 = s.settings.character3 === c.id;
        this.label(x, 48, c.name, 13, p1 ? "#ffe14a" : p2 ? "#66f0ff" : p3 ? "#ff7766" : "#ffffff");
        if (this.textures.exists("hud")) {
          const frame = c.id === "sonic" ? "3" : c.id === "tails" ? "4" : "5";
          const img = this.add.image(x, 82, "hud", frame).setScale(0.75);
          this.root.add(img);
        }
        this.label(x, 118, c.blurb, 8, "#d0e4ff");
        this.button(x, 146, p1 ? "★ J1" : "J1", () => {
          s.settings.character = c.id;
          this.save.save();
          this.draw();
        });
        this.button(x, 174, p2 ? "★ J2" : "J2", () => {
          s.settings.character2 = c.id;
          this.save.save();
          this.draw();
        });
        this.button(x, 202, p3 ? "★ J3" : "J3", () => {
          s.settings.character3 = c.id;
          this.save.save();
          this.draw();
        });
        x += 144;
      }
      this.button(240, 238, "RETOUR", () => this.goto("options"));
    } else if (this.page === "difficulty") {
      this.label(240, 36, "DIFFICULTÉ", 16, "#ffe14a");
      let y = 90;
      for (const d of Object.values(DIFFICULTY)) {
        const on = s.settings.difficulty === d.id;
        this.button(240, y, `${on ? "► " : ""}${d.name}  ·  ${d.lives} vies`, () => {
          s.settings.difficulty = d.id;
          this.save.save();
          this.draw();
        });
        y += 40;
      }
      this.label(240, 206, "La physique reste la même.", 10, "#d0e4ff");
      this.button(240, 238, "RETOUR", () => this.goto("options"));
    } else if (this.page === "stage") {
      this.label(240, 32, "CHOISIR UN NIVEAU", 16, "#ffe14a");
      LEVEL_CHOICES.forEach(({ id, title, detail }, index) => {
        this.button(240, 78 + index * 44, `${title} · ${detail}`, () => {
          this.audio.click();
          this.startLevel(id, false);
        });
      });
      this.button(240, 238, "RETOUR", () => this.goto("main"));
    } else if (this.page === "time") {
      this.label(240, 28, "CONTRE-LA-MONTRE", 16, "#ffe14a");
      let y = 70;
      for (const zone of ZONES) {
        for (const act of zone.acts) {
          const id = `${zone.id}-${act}`;
          if (!zone.playable) continue;
          const open = this.save.isUnlocked(id) && s.cleared[id];
          const key = `${s.settings.character}|${id}|${s.settings.difficulty}`;
          const best = s.timeAttack[key];
          const extra = best != null ? `  ${formatTime(best)}` : "";
          const tag = act === 1 ? "Facile" : act === 2 ? "Moyen" : "Boss Dr. Eggman";
          const title = `${zone.name}  Niv.${act} (${tag})${extra}`;
          if (open) this.button(240, y, title, () => this.startLevel(id, true));
          else this.label(240, y, `${title}  (fermé)`, 11, "#8aa4bc");
          y += 32;
        }
      }
      this.label(240, 196, "Pas encore jouables : Chemical Plant, Marble,\nCasino Night, Ice Cap, Death Egg.", 9, "#9bb0c4");
      this.button(240, 238, "RETOUR", () => this.goto("options"));
    } else if (this.page === "achieve") {
      this.label(240, 20, "SUCCÈS", 16, "#ffe14a");
      ACHIEVEMENTS.forEach((a, i) => {
        const on = !!s.achievements[a.id];
        this.label(240, 46 + i * 16, `${on ? "★" : "·"} ${a.name}`, 10, on ? "#ffe14a" : "#9bb0c4");
      });
      this.button(240, 252, "RETOUR", () => this.goto("main"));
    } else if (this.page === "keys") {
      this.label(240, 26, "COMMANDES & POUVOIRS", 14, "#ffe14a");
      this.label(240, 44, this.rebind ? `Choisis une touche pour J${this.rebindPlayer} · Espace est réservé à la téléportation J1` : "Sonic : Pouvoir=Attaque · Vitesse=Turbo · Super=Sonic jaune · Tails=Vol · Knuckles=Coup/Plané", 8, "#d0e4ff");
      this.label(96, 62, "J1 SONIC (QZSD)", 9, "#ffe14a");
      this.label(240, 62, "J2 TAILS (←↑↓→)", 9, "#66f0ff");
      this.label(384, 62, "J3 KNUCKLES (IJKL)", 9, "#ff7766");
      const rows = [["left", "G"], ["right", "D"], ["up", "Saut"], ["down", "Accroupi"], ["power", "Pouvoir"], ["transform", "Vitesse"], ["super", "Super"], ["fly", "Vol"], ["teleport", "Téléport"], ["throw", "Lancer"]];
      rows.forEach((row, i) => {
        const y = 76 + i * 16;
        const keys = s.settings.keys[row[0]] || DEFAULT_KEYS[row[0]];
        // No throw key: Tails throws with the jump key while flying.
        const label = (list) => (row[0] === "throw" && !list.length ? "Saut" : formatKeyLabel(list[0]));
        const c1 = row[0] === "teleport" ? keys.map(formatKeyLabel).join("/") : label(keys);
        this.button(96, y, `${row[1]}:${c1}`, () => {
          this.rebind = row[0];
          this.rebindPlayer = 1;
          this.draw();
        });
        const c2 = label(s.settings.keysP2[row[0]] || DEFAULT_KEYS_P2[row[0]]);
        this.button(240, y, `${row[1]}:${c2}`, () => {
          this.rebind = row[0];
          this.rebindPlayer = 2;
          this.draw();
        });
        const c3 = label(s.settings.keysP3[row[0]] || DEFAULT_KEYS_P3[row[0]]);
        this.button(384, y, `${row[1]}:${c3}`, () => {
          this.rebind = row[0];
          this.rebindPlayer = 3;
          this.draw();
        });
      });
      this.button(125, 238, "DÉFAUT", () => {
        s.settings.keys = { ...DEFAULT_KEYS };
        s.settings.keysP2 = { ...DEFAULT_KEYS_P2 };
        s.settings.keysP3 = { ...DEFAULT_KEYS_P3 };
        this.save.save();
        this.draw();
      });
      this.button(355, 238, "RETOUR", () => this.goto("options"));
    }
  }

  goto(page) {
    this.page = page;
    this.draw();
  }

  startLevel(levelId, timeAttack) {
    const s = this.save.data.settings;
    const run = newRun(s.character, s.difficulty, {
      players: s.players,
      character2: s.character2,
      character3: s.character3,
    });
    run.timeAttack = timeAttack;
    this.registry.remove("resume");
    this.scene.start("game", { levelId, run, save: this.save });
  }

  onKey(ev) {
    if (this.rebind) {
      const token = ev.key && ev.key.length === 1 && /^[a-z0-9]$/i.test(ev.key)
        ? `key:${ev.key.toLowerCase()}`
        : ev.code;
      const target = this.rebindPlayer === 3
        ? this.save.data.settings.keysP3
        : this.rebindPlayer === 2
          ? this.save.data.settings.keysP2
          : this.save.data.settings.keys;
      const p1Teleport = this.rebindPlayer === 1 && this.rebind === "teleport";
      if (token === "Space" && !p1Teleport) return;
      if (token !== "Space") target[this.rebind] = p1Teleport ? [token, "Space"] : [token];
      if (this.rebind === "up") {
        // Up is the jump key: keep the optional extra jump keys, swap the main one.
        const defaults = this.rebindPlayer === 3 ? DEFAULT_KEYS_P3 : this.rebindPlayer === 2 ? DEFAULT_KEYS_P2 : DEFAULT_KEYS;
        const extras = defaults.jump.filter((code) => code !== defaults.up[0] && code !== token);
        target.jump = [token, ...extras];
      }
      this.save.save();
      this.rebind = null;
      this.draw();
      return;
    }
    if (ev.code === "Escape" && this.page !== "main") this.goto("main");
  }
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super("gameover");
  }

  create(data) {
    centreLayout(this, "gameover");
    this.add.image(240, 135, "gameover").setDisplaySize(480, 270);
    const again = this.add.text(150, 230, "RECOMMENCER", {
      fontFamily: "monospace", fontSize: "12px", color: "#ffe14a", backgroundColor: "#102033", padding: { x: 6, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const menu = this.add.text(330, 230, "MENU", {
      fontFamily: "monospace", fontSize: "12px", color: "#ffffff", backgroundColor: "#102033", padding: { x: 6, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    again.on("pointerdown", () => {
      const run = newRun(data.run.character, data.run.difficulty, {
        players: data.run.players,
        character2: data.run.character2,
        character3: data.run.character3,
      });
      run.timeAttack = data.run.timeAttack;
      this.scene.start("game", { levelId: data.levelId, run, save: data.save });
    });
    menu.on("pointerdown", () => this.scene.start("menu", { save: data.save }));
  }
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
