import { ACHIEVEMENTS, ACT_DETAILS, DEFAULT_KEYS, DEFAULT_KEYS_P2, DEFAULT_KEYS_P3, DIFFICULTY, LEVEL_CHOICES, VIEW_EXTRA, VIEW_EXTRA_W, VIEW_H, VIEW_W, ZONES, newRun } from "../gameConfig.js";

/**
 * Menus are laid out on 480 x 270 (16:9). On a taller (iPad) or wider (phone) screen they stay
 * centred and the picture behind them is enlarged over the whole screen, dimmed, so there are no
 * black bands. Enlarged the same way across and down, so it is never squashed.
 */
function centreLayout(scene, imageKey) {
  scene.cameras.main.setScroll(-VIEW_EXTRA_W / 2, -VIEW_EXTRA / 2);
  if ((!VIEW_EXTRA && !VIEW_EXTRA_W) || !imageKey || !scene.textures.exists(imageKey)) return null;
  const k = Math.max(VIEW_H / 270, VIEW_W / 480);
  return scene.add.image(240, 135, imageKey, "__BASE").setDisplaySize(480 * k, 270 * k).setTint(0x8090a8);
}
import { getAudio } from "../managers/AudioManager.js";
import { formatKeyLabel, hookKeyboard, readGamepad } from "../managers/InputManager.js";
import { SaveManager } from "../managers/SaveManager.js";
import { drawCharacterSelect, drawHome, handleTitleMenuKey, initCharacterFocus } from "../ui/TitleMenus.js";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("menu");
  }

  create(data) {
    this.save = data.save || new SaveManager();
    this.registry.set("save", this.save);
    this.audio = getAudio(this.save.data.settings.volume);
    this.audio.setMusicEnabled(this.save.data.settings.music !== false);
    this.session = data.session || null;
    if (!this.session) this.audio.startMusic("title");

    this.page = this.session ? "pause" : "main";
    this.rebind = null;
    this.rebindPlayer = 1;
    this.homeFocus = 0;
    this.stageBack = "main";
    initCharacterFocus(this);
    centreLayout(this);
    const cover = Math.max(VIEW_H / 270, VIEW_W / 480);
    this.titleImg = this.add.image(240, 135, "title").setDisplaySize(480 * cover, 270 * cover);
    this.subBg = this.add.graphics().setVisible(false);
    this.drawSubmenuBg();
    this.root = this.add.container(0, 0);
    this.draw();
    // Browsers only allow sound after a first touch or key press: say so on the title screen until it plays.
    this.soundHint = this.add.text(240, 262 + VIEW_EXTRA / 2, "♪ Touche l'écran ou une touche pour lancer la musique", {
      fontFamily: "Arial, sans-serif", fontStyle: "bold", fontSize: "10px", color: "#ffe14a",
      backgroundColor: "#05162dcc", padding: { x: 6, y: 2 },
    }).setOrigin(0.5, 1).setDepth(50).setVisible(false);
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
    const left = -VIEW_EXTRA_W / 2;
    g.fillRect(left, top, VIEW_W, bottom - top);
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
    g.fillRect(left, groundY, VIEW_W, 5);
    g.fillStyle(0x52e048, 1);
    g.fillRect(left, groundY, VIEW_W, 2);
    for (let y = groundY + 5; y < bottom; y += 8) {
      for (let x = left - (left % 8 + 8) % 8; x < left + VIEW_W; x += 8) {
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

  draw() {
    this.clear();
    const s = this.save.data;
    const scenic = this.page === "main" || this.page === "character";
    this.subBg.setVisible(!scenic);
    this.titleImg.setVisible(scenic);

    if (this.page === "pause") {
      this.label(240, 40, "PAUSE", 18, "#ffe14a");
      this.button(240, 85, "REPRENDRE", () => this.resumeGame());
      this.button(240, 125, "CHANGER DE PERSONNAGE", () => this.goto("character"));
      this.button(240, 165, "CHANGER DE NIVEAU", () => this.goto("stage"));
      this.button(240, 215, "QUITTER", () => {
        this.scene.stop("game");
        this.registry.remove("resume");
        this.session = null;
        this.audio.startMusic("title");
        this.goto("main");
      });
    } else if (this.page === "main") {
      drawHome(this);
    } else if (this.page === "character") {
      drawCharacterSelect(this);
    } else if (this.page === "credits") {
      this.label(240, 36, "CRÉDITS", 16, "#ffe14a");
      this.label(240, 83, "Sonic Retro Adventure", 14);
      this.label(240, 108, "Projet de fans · PRAFUL33290", 11, "#d0e4ff");
      this.label(240, 134, "Univers Sonic the Hedgehog · SEGA", 11, "#d0e4ff");
      this.label(240, 160, "Moteur du jeu · Phaser 3", 11, "#d0e4ff");
      this.button(240, 238, "RETOUR", () => this.goto("main"));
    } else if (this.page === "options") {
      this.label(240, 36, "PARAMÈTRES", 16, "#ffe14a");
      this.button(240, 82, "COMMANDES & POUVOIRS", () => this.goto("keys"));
      this.button(240, 120, "DIFFICULTÉ", () => this.goto("difficulty"));
      this.button(240, 158, s.settings.music !== false ? "MUSIQUE : OUI" : "MUSIQUE : NON", () => {
        s.settings.music = s.settings.music === false;
        this.audio.setMusicEnabled(s.settings.music);
        if (s.settings.music) this.audio.startMusic("title");
        this.save.save();
        this.draw();
      });
      this.button(240, 196, s.settings.invincible ? "INVINCIBLE : OUI" : "INVINCIBLE : NON", () => {
        this.audio.click();
        s.settings.invincible = !s.settings.invincible;
        this.save.save();
        this.draw();
      });
      this.button(240, 238, "RETOUR", () => this.goto("character"));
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
      this.label(240, 208, "Clique sur un acte ou appuie sur 1 à 6.", 10);
      if (this.session) {
        const current = LEVEL_CHOICES.find(({ id }) => id === this.session.levelId);
        this.label(240, 52, `En cours · ${current?.title || "Niveau spécial"}`, 10, "#9ee6ff");
        this.label(240, 220, "Le niveau choisi redémarre au début.", 10);
      }
      LEVEL_CHOICES.forEach(({ id, title, detail }, index) => {
        this.button(240, 70 + index * 24, `${title} · ${detail}`, () => {
          this.audio.click();
          this.startLevel(id, false);
        });
      });
      this.button(240, 238, "RETOUR", () => this.goto(this.stageBack));
    } else if (this.page === "time") {
      this.label(240, 28, "CONTRE-LA-MONTRE", 16, "#ffe14a");
      let y = 56;
      for (const zone of ZONES) {
        for (const act of zone.acts) {
          const id = `${zone.id}-${act}`;
          if (!zone.playable) continue;
          const open = this.save.isUnlocked(id) && s.cleared[id];
          const key = `${s.settings.character}|${id}|${s.settings.difficulty}`;
          const best = s.timeAttack[key];
          const extra = best != null ? `  ${formatTime(best)}` : "";
          const tag = ACT_DETAILS[act - 1];
          const title = `${zone.name}  Niv.${act} (${tag})${extra}`;
          if (open) this.button(240, y, title, () => this.startLevel(id, true));
          else this.label(240, y, `${title}  (fermé)`, 11, "#8aa4bc");
          y += 22;
        }
      }
      this.label(240, 200, "Pas encore jouables : Chemical Plant, Marble,\nCasino Night, Ice Cap, Death Egg.", 9, "#9bb0c4");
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
      this.label(240, 44, this.rebind ? `Choisis une touche pour J${this.rebindPlayer} · Espace sert au saut et à la téléportation de Sonic (J1)` : "Sonic : Pouvoir=Attaque · Vitesse=Turbo · Super=Sonic jaune · Tails=Vol · Knuckles=Coup/Plané", 8, "#d0e4ff");
      this.label(96, 62, "J1 SONIC (QZSD)", 9, "#ffe14a");
      this.label(240, 62, "J2 TAILS (←↑↓→)", 9, "#66f0ff");
      this.label(384, 62, "J3 KNUCKLES (IJKL)", 9, "#ff7766");
      const rows = [["left", "G"], ["right", "D"], ["up", "Saut"], ["down", "Accroupi"], ["power", "Pouvoir"], ["transform", "Vitesse"], ["super", "Super"], ["fly", "Vol"], ["teleport", "Téléport"], ["aura", "Aura"], ["throw", "Lancer"]];
      rows.forEach((row, i) => {
        const y = 76 + i * 14;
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

  update(time) {
    const waiting = this.page === "main" && !this.session && this.save.data.settings.music !== false && !this.audio.unlocked;
    this.soundHint.setVisible(waiting);
    if (waiting) this.soundHint.setAlpha(0.6 + 0.4 * Math.sin(time / 260));
    if (this.session && this.page === "pause" &&
        this.session.players.some((_, index) => readGamepad(index).pausePressed)) this.resumeGame();
  }

  resumeGame() {
    if (!this.session) return;
    this.session.resumeWithCharacters();
    this.scene.resume("game");
    this.scene.stop();
  }

  goto(page) {
    if (page === "stage") this.stageBack = this.page;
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
    if (ev.repeat) return;
    if (this.page === "stage" && /^(Digit|Numpad)[1-6]$/.test(ev.code)) {
      this.startLevel(LEVEL_CHOICES[Number(ev.code.slice(-1)) - 1].id, false);
      return;
    }
    if (ev.code === "Escape" && this.page === "pause") {
      this.resumeGame();
      return;
    }
    if (ev.code === "Escape" && this.page !== "main") {
      const parents = { character: this.session ? "pause" : "main", stage: this.stageBack, options: "character", keys: "options", difficulty: "options" };
      this.goto(parents[this.page] || "main");
      return;
    }
    handleTitleMenuKey(this, ev.code);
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
