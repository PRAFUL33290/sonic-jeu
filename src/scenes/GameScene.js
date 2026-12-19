import { ACHIEVEMENTS, ACT_AGGRO, ACT_ORDER, DIFFICULTY, SCORE, SECRETS, SUPER, TIME_MAX, VIEW_EXTRA, VIEW_H, VIEW_W, WORLD_COUNT_FOR_CLEAR, ZONES, statsFor, timeBonus } from "../gameConfig.js";
import { KnucklesController } from "../characters/KnucklesController.js";
import { SonicController } from "../characters/SonicController.js";
import { TailsController } from "../characters/TailsController.js";
import { createBody } from "../physics/PhysicsEngine.js";
import { getAudio } from "../managers/AudioManager.js";
import { BossManager } from "../managers/BossManager.js";
import { CameraManager } from "../managers/CameraManager.js";
import { EnemyManager } from "../managers/EnemyManager.js";
import { InputManager } from "../managers/InputManager.js";
import { hideControlsOverlay, setControlsOverlayVisible, showControlsOverlay } from "../ui/ControlsOverlay.js";
import { LevelManager } from "../managers/LevelManager.js";
import { PowerUpManager } from "../managers/PowerUpManager.js";
import { RingManager } from "../managers/RingManager.js";
import { SaveManager } from "../managers/SaveManager.js";
import { ScoreManager } from "../managers/ScoreManager.js";

const LEVEL_FILES = { "ghz-1": "ghz1", "ghz-2": "ghz2", "ghz-3": "ghz3", "ghz-4": "ghz4", "ghz-5": "ghz5", "ghz-6": "ghz6", special: "special" };

/** Light, continuous tremor while a character transforms (0..1 on the earthquake scale). */
const TRANSFORM_TREMOR = 0.12;

export class GameScene extends Phaser.Scene {
  constructor() {
    super("game");
  }

  init(data) {
    this.levelId = data.levelId || "ghz-1";
    this.run = data.run;
    this.save = data.save || this.registry.get("save") || new SaveManager();
    this.spawnAt = data.at || null;
  }

  create() {
    const manifest = this.registry.get("manifest");
    this.level = this.registry.get(`level:${this.levelId}`);
    this.diff = DIFFICULTY[this.run.difficulty] || DIFFICULTY.normal;
    this.audio = getAudio(this.save.data.settings.volume);
    this.audio.setMusicEnabled(this.save.data.settings.music !== false);
    this.audio.startMusic(this.musicForLevel());
    this.scores = new ScoreManager(this.run);
    this.mode = "play";
    this.deathT = 0;
    this.clearT = 0;
    this.tally = null;
    this.specialGrace = this.spawnAt ? 1.2 : 0;
    this.specialRings = 0;
    this.isSpecial = !!this.level.timeLimit;
    this.bossLocked = false;
    this.notice = "";
    this.noticeT = 0;
    this.particles = [];
    this.waves = [];
    this.punchBolts = [];
    this.kameShots = [];
    this.kameShotSerial = 0;
    // Ultimate attack (Sonic, G + E): dark screen, fire trails, thrown fireballs.
    this.ultShade = null;
    this.ultShadeTarget = 0;
    this.ultTrails = [];
    this.ultBalls = [];
    this.fxGfx = this.add.graphics().setDepth(11);

    this.cameras.main.setBackgroundColor("#69c8ff");
    this.buildBackdrop(manifest);
    this.levelMgr = new LevelManager(this, this.level, manifest, this.diff.id);
    const got = this.run.got;
    this.rings = new RingManager(this, (this.level.rings || []).filter((r) => !got.rings[r.id]));
    this.powerups = new PowerUpManager(this, (this.level.monitors || []).filter((m) => !got.monitors[m.id]));
    const enemies = (this.level.enemies || []).filter((e) => this.diff.id !== "easy" || e.tier !== "hard");
    // Progressive difficulty scaling: Act 1 is gentle, each act after it makes the robots a bit faster.
    const actAggro = ACT_AGGRO[this.levelId] || 1.15;
    this.enemies = new EnemyManager(this, enemies, this.diff.aggro * actAggro);
    this.boss = this.level.boss ? new BossManager(this, this.level.boss, this.diff.bossHp) : null;

    const start = this.spawnAt || this.run.checkpoint || this.level.spawn;
    const numPlayers = this.run.players === 1 ? 1 : this.run.players === 3 ? 3 : 2;
    this.players = [];
    this.inputs = [];
    const p1 = this.createPlayer(this.run.character, Math.max(64, start.x), start.y, 0, numPlayers > 1);
    this.players.push(p1);
    this.inputs.push(new InputManager(this, this.save.data.settings.keys, 0));
    if (numPlayers >= 2) {
      const char2 = this.run.character2 || (this.run.character === "tails" ? "sonic" : "tails");
      const p2 = this.createPlayer(char2, Math.max(38, start.x - 26), start.y, 1, true);
      this.players.push(p2);
      this.inputs.push(new InputManager(this, this.save.data.settings.keysP2, 1));
    }
    if (numPlayers >= 3) {
      const char3 = this.run.character3 || "knuckles";
      const p3 = this.createPlayer(char3, Math.max(18, start.x - 52), start.y, 2, true);
      this.players.push(p3);
      this.inputs.push(new InputManager(this, this.save.data.settings.keysP3, 2));
    }
    this.player = this.players[0];
    // Two seconds of grace at every (re)spawn, so a robot passing by cannot kill the team on arrival.
    for (const pl of this.players) pl.iframe = 2;

    this.cam = new CameraManager(this.cameras.main, this.level);
    this.cam.snap(this.players.map((p) => p.body));
    this.godMode = !!this.save.data.settings.invincible;
    this.onHotkey = (e) => {
      if (e.repeat || this.mode === "pause") return;
      if (e.code === "KeyV") this.toggleGodMode();
      else if (e.code === "KeyH") this.toggleControlsPanel();
    };
    window.addEventListener("keydown", this.onHotkey);
    this.events.once("shutdown", () => window.removeEventListener("keydown", this.onHotkey));
    // Touch buttons ? (help) and ♥ (invincible) send the same codes as H and V.
    this.onTouchHotkey = (e) => this.onHotkey({ code: e.detail, repeat: false });
    window.addEventListener("touch-hotkey", this.onTouchHotkey);
    this.events.once("shutdown", () => window.removeEventListener("touch-hotkey", this.onTouchHotkey));
    this.hud = new Hud(this);
    this.touchToggle();
    this.refreshControlsOverlay();
    this.events.once("shutdown", () => {
      hideControlsOverlay();
      if (this.touchControls) {
        this.touchControls.hidden = true;
        this.touchControls.removeAttribute("data-paused");
      }
    });
    this.events.once("shutdown", () => this.audio.stopAllLoops());
    this.physicsReady = true;
  }

  musicForLevel() {
    if (this.level.timeLimit) return "special";
    return { "ghz-1": "act1", "ghz-2": "act2", "ghz-3": "act3", "ghz-4": "act1", "ghz-5": "act2", "ghz-6": "act3" }[this.levelId] || "act1";
  }

  refreshControlsOverlay() {
    const set = this.save.data.settings;
    const keySets = [set.keys, set.keysP2, set.keysP3];
    showControlsOverlay(
      this.players.map((p, i) => ({ char: p.kind, keys: keySets[i] })),
      { godMode: this.godMode },
    );
    setControlsOverlayVisible(set.showControls !== false);
  }

  /** Key V (or Options): invincible mode on/off. */
  toggleGodMode() {
    if (this.mode !== "play" && this.mode !== "pause") return;
    this.godMode = !this.godMode;
    this.save.data.settings.invincible = this.godMode;
    this.save.save();
    this.toast(this.godMode ? "INVINCIBLE  ON" : "INVINCIBLE  OFF");
    this.audio.click();
    this.refreshControlsOverlay();
  }

  /** Key H: controls panel on/off. */
  toggleControlsPanel() {
    const set = this.save.data.settings;
    set.showControls = set.showControls === false;
    this.save.save();
    setControlsOverlayVisible(set.showControls);
  }

  updateHotkeys() {
    for (const pl of this.players) pl.god = this.godMode;
    // A run played in invincible mode does not count as "no damage".
    if (this.godMode) this.run.noDamage = false;
  }

  createPlayer(charId, x, y, index, showTag) {
    const stats = statsFor(charId);
    const body = createBody(stats, x, y);
    const sprite = this.add.sprite(x, y, charId, "0").setDepth(8 + index * 0.1);
    sprite.play(`${charId}:idle`);
    const Ctor = charId === "tails" ? TailsController : charId === "knuckles" ? KnucklesController : SonicController;
    const ctrl = new Ctor(body, sprite);
    ctrl.playerIndex = index;
    ctrl.respawnT = 0;
    ctrl.auraColor = { knuckles: 0xff6aa0, tails: 0xc338ff, sonic: 0xffe14a }[charId];
    // Height of the aura's centre above the feet. Super Sonic's sits higher, around his head and quills.
    ctrl.auraLift = charId === "sonic" ? 24 : 16;
    ctrl.aura = this.add.sprite(x, y, "aura", "0").setDepth(7).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    if (this.anims.exists("aura:loop")) ctrl.aura.play("aura:loop");
    // Super Saiyan aura: grows from the ground while F is held (Sonic only).
    if (charId === "sonic" && this.textures.exists("auraSS")) {
      ctrl.ssAura = this.add.sprite(x, y, "auraSS", "0").setOrigin(0.5, 1).setDepth(7.5)
        .setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
      ctrl.ssAura.on("animationcomplete", (anim) => {
        const [name, phase] = anim.key.split(":");
        if (phase === "rise") ctrl.ssAura.play(`${name}:max`);
        else if (phase === "fall") ctrl.ssAura.setVisible(false);
      });
    }
    if (showTag) {
      const colors = ["#ffe14a", "#66f0ff", "#ff7766"];
      ctrl.tag = this.add.text(x, y - 38, `J${index + 1}`, {
        fontFamily: "monospace",
        fontSize: "8px",
        color: colors[index] || "#ffffff",
        stroke: "#041018",
        strokeThickness: 2,
      }).setOrigin(0.5, 1).setDepth(12);
    }
    return ctrl;
  }

  ensureSeamlessBgBands(manifest) {
    const bands = manifest.sheets.bg.frames;
    const srcImg = this.textures.get("bg").getSourceImage();
    for (let i = 0; i < Math.min(4, bands.length); i++) {
      const key = `bg-band-${i}`;
      if (this.textures.exists(key)) continue;
      const f = bands[i];
      const probe = document.createElement("canvas");
      probe.width = f.w;
      probe.height = f.h;
      const pctx = probe.getContext("2d");
      pctx.drawImage(srcImg, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      const data = pctx.getImageData(0, 0, f.w, f.h).data;
      let minX = f.w;
      let maxX = 0;
      for (let y = 0; y < f.h; y++) {
        for (let x = 0; x < f.w; x++) {
          if (data[(y * f.w + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      if (maxX <= minX) {
        minX = 0;
        maxX = f.w - 1;
      }
      // Trim 1 extra px on each side to remove any semi-transparent edge fringe.
      const sx = Math.min(f.w - 2, minX + 1);
      const sw = Math.max(8, (maxX - minX) - 1);
      const out = this.textures.createCanvas(key, sw, f.h);
      const octx = out.getContext();
      octx.drawImage(probe, sx, 0, sw, f.h, 0, 0, sw, f.h);
      // Strip baked flat-blue sky from cloud band (0) and mountain band (2) so layers blend seamlessly!
      if (i === 0 || i === 2) {
        const imgData = octx.getImageData(0, 0, sw, f.h);
        const px = imgData.data;
        const isSky = (idx) => {
          const r = px[idx], g = px[idx + 1], b = px[idx + 2], a = px[idx + 3];
          return a > 0 && b > 140 && r < 70 && (b - g) > 35;
        };
        // Flood-fill sky blue from top rows so waterfalls & details below stay intact.
        const visited = new Uint8Array(sw * f.h);
        const stack = [];
        for (let x = 0; x < sw; x++) {
          if (isSky(x * 4)) {
            visited[x] = 1;
            stack.push(x);
          }
        }
        while (stack.length) {
          const p = stack.pop();
          const x = p % sw;
          const y = (p / sw) | 0;
          px[p * 4 + 3] = 0;
          if (x > 0 && !visited[p - 1] && isSky((p - 1) * 4)) { visited[p - 1] = 1; stack.push(p - 1); }
          if (x + 1 < sw && !visited[p + 1] && isSky((p + 1) * 4)) { visited[p + 1] = 1; stack.push(p + 1); }
          if (y > 0 && !visited[p - sw] && isSky((p - sw) * 4)) { visited[p - sw] = 1; stack.push(p - sw); }
          if (y + 1 < f.h && !visited[p + sw] && isSky((p + sw) * 4)) { visited[p + sw] = 1; stack.push(p + sw); }
        }
        if (i === 0) {
          // Clear 2px top/bottom frame border pixels on the cloud band.
          for (let x = 0; x < sw; x++) {
            for (const row of [0, 1, f.h - 2, f.h - 1]) {
              px[(row * sw + x) * 4 + 3] = 0;
            }
          }
        }
        octx.putImageData(imgData, 0, 0);
      }
      out.refresh();
    }
  }

  buildBackdrop(manifest) {
    this.ensureSeamlessBgBands(manifest);
    const bands = manifest.sheets.bg.frames;
    // Smooth full-height sky gradient + shimmering Green Hill sea at the bottom.
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-2);
    sky.fillGradientStyle(0x1668df, 0x1668df, 0x76ccff, 0x76ccff, 1);
    // A taller screen (iPad) gets more sky on top: everything else keeps its place from the bottom.
    const E = VIEW_EXTRA;
    sky.fillRect(0, 0, 480, 212 + E);
    sky.fillGradientStyle(0x1866d6, 0x1866d6, 0x0d3f9c, 0x0d3f9c, 1);
    sky.fillRect(0, 212 + E, 480, 58);
    sky.fillStyle(0x5cc4ff, 0.35);
    for (let y = 222 + E; y < 268 + E; y += 10) {
      sky.fillRect(0, y, 480, 2);
    }

    // Clouds high in the open sky; green hills, rocky mountains & waterfalls lowered down to the horizon!
    const layout = [
      { i: 0, y: 10 + E * 0.5, factor: 0.04, depth: 0.0 },
      { i: 1, y: 154 + E, factor: 0.10, depth: 0.1 },
      { i: 2, y: 146 + E, factor: 0.18, depth: 0.2 },
      { i: 3, y: 188 + E, factor: 0.28, depth: 0.3 },
    ];
    this.bgs = layout.map((layer) => {
      const f = bands[layer.i];
      const key = `bg-band-${layer.i}`;
      const s = this.add.tileSprite(0, layer.y, 480, f.h, key).setOrigin(0, 0).setScrollFactor(0).setDepth(layer.depth);
      s.parallax = layer.factor;
      return s;
    });
  }

  touchToggle() {
    const el = document.getElementById("touch");
    this.touchControls = el;
    if (!el) return;
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const noHover = window.matchMedia && window.matchMedia("(hover: none)").matches;
    el.hidden = !(this.save.data.settings.touch || (coarse && noHover));
  }

  ctx(pl = this.player, kameDt) {
    return {
      kameDt,
      world: this.levelMgr.world,
      loops: this.levelMgr.loops,
      run: this.run,
      audio: this.audio,
      iframe: this.diff.iframe,
      flyCeiling: this.flyCeiling(),
      nearestEnemy: (x, y, r) => this.nearestTarget(x, y, r),
      hitEnemy: (e, attacker) => {
        if (e.isBoss) this.hitBoss(attacker || pl);
        else this.defeatEnemy(e, true, attacker || pl);
      },
      punch: (body) => {
        const hits = this.levelMgr.breakAt(body);
        if (hits.length) {
          this.audio.breakBlock();
          this.cameras.main.shake(90, 0.008);
          this.spawnFx("spark", body.x + body.facing * 20, body.y - 16, 10, 0xffaa44);
        }
      },
      fx: (kind, x, y, count, color) => this.spawnFx(kind, x, y, count, color),
      toast: (text) => this.toast(text),
      shockwave: (who, radius) => this.shockwave(who, radius),
      magnet: (who, radius, dt) => this.magnetRings(who, radius, dt),
      whirl: (who, radius) => this.shockwave(who, radius, {
        color: who.superOn ? who.auraColor : 0x9ff4ff, sound: false, shake: 0, sparks: 3,
      }),
      darkTailsFx: (who, action) => this.darkTailsFx(who, action),
      quake: (who, radius, impact) => this.quake(who, radius, impact),
      knucklesFx: (who, action) => this.knucklesFx(who, action),
      teleportFx: (who, origin, destination) => this.teleportFx(who, origin, destination),
      targetsNear: (x, y, r) => this.targetsNear(x, y, r),
      stormStrike: (who, origin, destination) => this.stormStrike(who, origin, destination),
      stormFx: (who, phase) => this.stormFx(who, phase),
      ultimateFx: (who, phase, data) => this.ultimateFx(who, phase, data),
      screenCenter: () => ({
        x: this.cameras.main.scrollX + VIEW_W / 2,
        y: this.cameras.main.scrollY + VIEW_H / 2,
      }),
      lightningPunch: (who) => this.lightningPunch(who),
      kameStart: (who) => this.kameStart(who),
      kameFire: (who, charge) => this.kameFire(who, charge),
      kameCancel: (who) => this.kameStop(who),
      bounds: {
        minX: this.bossLocked && this.level.cameraLock ? this.level.cameraLock.x + 28 : 16,
        maxX: this.bossLocked && this.level.cameraLock
          ? this.level.cameraLock.x + this.level.cameraLock.w - 40 : this.level.width - 16,
        h: this.level.height,
      },
      tryCarry: (tails, justStarted) => this.tryCarry(tails, justStarted),
      tryPairFly: (rider) => this.tryPairFly(rider),
      teamBoost: (sonic) => this.teamBoost(sonic),
      teamLaunch: (knuckles) => this.teamLaunch(knuckles),
      tailsThrow: (tails, input) => this.tailsThrow(tails, input),
      riderInput: (tails) => {
        const idx = this.players.findIndex((p) => p.carriedBy === tails);
        return idx >= 0 ? this.lastInputs?.[idx] : null;
      },
      scatterRings: (x, y, n) => this.rings.scatter(x, y, n, Math.min(this.level.height - 24, y + 8)),
      onDeath: () => {
        if (this.mode !== "play") return;
        this.audio.hurt();
        const othersAlive = this.players.some((p) => p !== pl && !p.dead);
        if (othersAlive) {
          pl.respawnT = 1.2;
        } else {
          this.mode = "dead";
          this.deathT = 0;
        }
      },
      onSuper: (who) => {
        who.transformFx = this.playEffectSprite(
          { x: who.body.x, y: who.body.y - 18 }, "superLightning:transform", 0.5,
        );
        if (who.redOn) who.transformFx?.setTint(0xff4030);
        who.nextTransformArc = 0;
        who.transformT = 0;
        if (this.save.achieve("super")) this.toast("SUCCÈS  SUPER");
      },
      emeraldCount: () => this.save.emeralds,
    };
  }

  flyCeiling() {
    if (this.bossLocked && this.level.boss) return this.level.boss.floor - 150;
    return 36;
  }

  spawnFx(kind, x, y, count = 6, color = null) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = kind === "dust" ? 25 + Math.random() * 45 : 55 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: kind === "dust" ? -15 - Math.random() * 35 : Math.sin(a) * sp - 25,
        r: kind === "dust" ? 2.5 : 2,
        col: color || (kind === "ring" ? 0xffe14a : kind === "boom" ? 0xffbb44 : 0xffffff),
        life: 0,
        max: kind === "dust" ? 0.28 : 0.36,
      });
    }
  }

  /** Sonic's E on the ground (and Tails' tornado): blasts every robot within `radius`. */
  shockwave(who, radius, { color = 0x66e8ff, sound = true, shake = 0.006, sparks = 12, cy: centerY = null } = {}) {
    const b = who.body;
    const cx = b.x;
    const cy = centerY ?? b.y - 14;
    this.waves.push({ x: cx, y: cy, r: 6, max: radius, life: 0, color });
    if (sound) this.audio.shock();
    if (shake) this.cameras.main.shake(80, shake);
    this.spawnFx("spark", cx, cy, sparks, color);
    for (const e of this.enemies.enemies) {
      if (e.alive && Math.hypot(e.x - cx, e.y - 12 - cy) < radius) this.defeatEnemy(e, false, who);
    }
    if (this.bossInPlay() && this.boss.distTo(cx, cy) < radius + 24) this.hitBoss(who);
  }

  /** The boss can be hit once its arena is locked (and until it explodes). */
  bossInPlay() {
    return !!(this.boss && !this.boss.dead && this.bossLocked && this.mode === "play");
  }

  /** Homing attack target: the nearest robot, or Dr. Eggman's cabin if it is closer. */
  nearestTarget(x, y, radius) {
    const robot = this.enemies.nearest(x, y, radius);
    if (!this.bossInPlay()) return robot;
    const t = this.boss.target;
    const d = Math.hypot(t.x - x, t.y - 12 - y);
    if (d >= radius) return robot;
    if (robot && Math.hypot(robot.x - x, robot.y - 12 - y) < d) return robot;
    return t;
  }

  /** Every live robot within `radius`, plus Dr. Eggman when he is in play (Super Sonic attack). */
  targetsNear(x, y, radius) {
    const list = this.enemies.enemies.filter((e) => e.alive && Math.hypot(e.x - x, e.y - 12 - y) < radius);
    if (this.bossInPlay()) {
      const t = this.boss.target;
      if (Math.hypot(t.x - x, t.y - 12 - y) < radius + 40) list.push(t);
    }
    return list;
  }

  /** Super Sonic attack: each warp destroys every robot close to its path. (Eggman: see teleportFx.) */
  stormStrike(who, origin, destination) {
    const ax = origin.x;
    const ay = origin.y - 14;
    const vx = destination.x - ax;
    const vy = destination.y - 14 - ay;
    const len2 = vx * vx + vy * vy || 1;
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const ex = e.x;
      const ey = e.y - 12;
      const t = Math.max(0, Math.min(1, ((ex - ax) * vx + (ey - ay) * vy) / len2));
      if (Math.hypot(ax + vx * t - ex, ay + vy * t - ey) < 28) {
        this.defeatEnemy(e, false, who);
        this.spawnFx("spark", ex, ey, 10, 0xfff27a);
      }
    }
  }

  /** Super Sonic attack: a golden flash and a thunder clap when it starts, one more when it ends. */
  stormFx(who, phase) {
    const b = who.body;
    // Gold for Super Sonic, blue for plain Sonic.
    const gold = !!who.superOn;
    const [r, g, bl] = gold ? [255, 240, 150] : [150, 220, 255];
    if (phase === "start") {
      this.cameras.main.flash(180, r, g, bl);
      this.audio.shock();
      this.spawnFx("spark", b.x, b.y - 16, 24, gold ? 0xfff27a : 0x66e8ff);
      who.stormBoltT = 0;
      who.stormThunderT = 0.4;
    } else {
      this.cameras.main.flash(120, r, g, bl);
      this.audio.shock();
      this.spawnFx("spark", b.x, b.y - 16, 18, 0xffffff);
    }
  }

  /**
   * Every frame: the ground shakes (camera, dust, rumble) as much as the strongest source asks.
   * - Sonic holding F long after a full aura: quakeLevel 0 -> 1, gentle at first, then harder.
   * - The Super Sonic attack: a light shake, and lightning flashing all over the screen.
   */
  updateQuakeFx(dt) {
    let level = 0;
    // While a character transforms (its transformation pose, or Sonic holding F for the aura),
    // the screen trembles without a break, lightly.
    const transforming = this.players.some((pl) => !pl.dead && (pl.state === "transform" || pl.auraPowering));
    if (transforming) level = TRANSFORM_TREMOR;
    // Held long enough, the earthquake comes on top, in waves, again and again while F stays held:
    // each wave swells, peaks with a thump and a burst of dust, then eases off (never down to calm).
    let quake = 0;
    for (const pl of this.players) {
      if (!pl.dead && pl.quakeLevel > 0) quake = Math.max(quake, pl.quakeLevel);
    }
    if (quake > 0) {
      const period = 1.5 - 0.5 * quake;
      const before = this.quakePhase || 0;
      this.quakePhase = before + dt / period;
      const wave = 0.5 - 0.5 * Math.cos(this.quakePhase * Math.PI * 2);
      if (quake > 0.3 && Math.floor(this.quakePhase - 0.5) > Math.floor(before - 0.5)) this.quakeThump(quake);
      level = Math.max(level, (TRANSFORM_TREMOR + (1 - TRANSFORM_TREMOR) * quake) * (0.7 + 0.3 * wave));
    } else {
      this.quakePhase = 0;
    }
    for (const pl of this.players) {
      if (pl.dead) continue;
      // A big Kamehameha being charged makes the screen tremble a little.
      if (pl.kame && pl.kame.charge > 0.4) level = Math.max(level, (pl.kame.charge - 0.4) * 0.35);
      // Ultimate attack: the ground trembles more and more while the fireball grows.
      if (pl.ultimate) {
        const u = pl.ultimate;
        level = Math.max(level, u.phase === "ball" ? 0.25 + 0.6 * u.ball : u.phase === "after" ? 0.2 : 0.3);
      }
      if (pl.storm) {
        level = Math.max(level, 0.22);
        this.stormBolts(pl, dt);
      }
    }
    if (level <= 0) {
      this.rumbleT = 0;
      return;
    }
    const cam = this.cameras.main;
    // Continuous: about 3 px while transforming (clearly visible, not too strong),
    // growing with how long F is held, up to about 9 px at the strongest earthquake.
    cam.shake(120, (2.5 + 6.5 * level ** 1.2) / VIEW_W, true);
    // Dust jumps off the ground across the screen; more and more of it as the quake grows.
    if (Math.random() < dt * (3 + 40 * level)) {
      const x = cam.scrollX + Math.random() * VIEW_W;
      const ground = this.levelMgr.world.ground(x, cam.scrollY + VIEW_H * 0.3, VIEW_H, 0);
      if (ground) this.spawnFx("dust", x, ground.y, 1 + Math.round(3 * level));
    }
    // Low rumble, more often and louder as it grows (the transformation has its own aura sound).
    this.rumbleT = (this.rumbleT || 0) - dt;
    if (this.rumbleT <= 0 && level > TRANSFORM_TREMOR) {
      this.audio.rumble?.(level);
      this.rumbleT = 0.42 - 0.24 * level;
    }
  }

  /** Top of each earthquake wave: a deep thump, and dust jumping off the ground all across the screen. */
  quakeThump(quake) {
    const cam = this.cameras.main;
    this.audio.quake();
    const n = 3 + Math.round(6 * quake);
    for (let i = 0; i < n; i++) {
      const x = cam.scrollX + Math.random() * VIEW_W;
      const ground = this.levelMgr.world.ground(x, cam.scrollY + VIEW_H * 0.3, VIEW_H, 0);
      if (ground) this.spawnFx("dust", x, ground.y, 3 + Math.round(3 * quake));
    }
  }

  /**
   * Lightning everywhere on screen during the Super Sonic attack, thickest in the middle.
   * Super Sonic: gold arcs and long bolts (a few blue). Plain Sonic: blue bolts only.
   */
  stormBolts(pl, dt) {
    const cam = this.cameras.main;
    const gold = !!pl.superOn;
    pl.stormBoltT = (pl.stormBoltT || 0) - dt;
    while (pl.stormBoltT <= 0) {
      pl.stormBoltT += 0.035 + Math.random() * 0.05;
      // Half the bolts land near the middle of the screen, the others anywhere on it.
      const middle = Math.random() < 0.5;
      const spot = middle
        ? { x: cam.scrollX + VIEW_W / 2 + (Math.random() - 0.5) * 160, y: cam.scrollY + VIEW_H / 2 + (Math.random() - 0.5) * 100 }
        : { x: cam.scrollX + Math.random() * VIEW_W, y: cam.scrollY + 10 + Math.random() * (VIEW_H - 20) };
      const blue = !gold || Math.random() < 0.25;
      if (Math.random() < 0.6 || !gold) {
        const kind = blue ? (Math.random() < 0.7 ? "tpLightning:trail" : "tpLightning:departure") : "superLightning:trail";
        this.playEffectSprite(spot, kind, 0.5)
          ?.setRotation(Math.random() * Math.PI * 2).setScale(1.2 + Math.random() * 2.2, 1)
          .setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD);
      } else {
        this.playEffectSprite(spot, "superLightning:arc", 0.5)
          ?.setRotation(Math.random() * Math.PI * 2).setScale(0.6 + Math.random() * 0.7)
          .setFlipX(Math.random() < 0.5).setBlendMode(Phaser.BlendModes.ADD);
      }
    }
    pl.stormThunderT = (pl.stormThunderT || 0) - dt;
    if (pl.stormThunderT <= 0) {
      pl.stormThunderT = 0.55 + Math.random() * 0.4;
      this.audio.thunder?.();
      if (gold) cam.flash(60, 255, 245, 190);
      else cam.flash(60, 170, 225, 255);
    }
  }

  /** E: a lightning bolt leaves Sonic's fist (blue, gold in Super Sonic) and flies straight ahead. */
  lightningPunch(who) {
    const b = who.body;
    const dir = b.facing || 1;
    const gold = !!who.superOn;
    const x = b.x + dir * 14;
    const y = b.y - 17 + (who.punchSide ? -3 : 3);
    this.punchBolts.push({
      x, y, startX: x, dir, gold, who, travelled: 0,
      speed: 560 + Math.abs(b.vx) * 0.6,
      max: gold ? 300 : 230,
      gfx: this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD),
    });
    this.spawnFx("spark", x, y, 5, gold ? 0xfff27a : 0x66e8ff);
    this.audio.zap?.();
  }

  // ---------------------------------------------------------------- Kamehameha (Sonic, E held)

  kameId(pl) { return `kame-${this.players.indexOf(pl)}`; }

  /** Radius shared by the charge animation and the released projectile. */
  kameRadius(charge) {
    // Cubic ease-out gives the charge its fastest growth right after it appears.
    const growth = 0.88 * (1 - (1 - charge) ** 3) + 0.12 * charge;
    return 5 + 67 * growth;
  }

  kameHands(pl, radius = 5) {
    const b = pl.body;
    // Let the aura overlap the hand as the core grows, keeping its centre on the hand axis.
    return {
      x: b.x + (b.facing || 1) * (16 + radius * 0.44),
      y: b.y - 16,
    };
  }

  kameColors(gold, red = false) {
    // Blue Sonic: blue ball and blue lightning. Super Sonic: gold. Red Sonic: red.
    if (red) return { glow: 0xc80c0c, mid: 0xff2a1a, core: 0xff9a80 };
    return gold
      ? { glow: 0xffb32a, mid: 0xffe46a, core: 0xfff8d0 }
      : { glow: 0x2f9dff, mid: 0x7fdcff, core: 0xe0f8ff };
  }

  kameStart(pl) {
    this.audio.kameCharge?.(this.kameId(pl));
    const { x, y } = this.kameHands(pl);
    this.spawnFx("spark", x, y, 6, pl.redOn ? 0xff5a40 : pl.superOn ? 0xfff27a : 0x66e8ff);
  }

  /** Charging stopped without firing (hit, death, Super Sonic attack). */
  kameStop(pl) {
    if (pl.kameGfx) {
      pl.kameGfx.destroy();
      pl.kameGfx = null;
    }
    this.audio.kameChargeStop?.(this.kameId(pl));
  }

  /** The ball being charged: grows with the charge, lightning of its own colour crackles around it. */
  updateKameCharge() {
    for (const pl of this.players) {
      if (!pl.kame || pl.dead) {
        if (pl.kameGfx) this.kameStop(pl);
        continue;
      }
      this.audio.kameHold?.(this.kameId(pl));
      if (!pl.kameGfx) pl.kameGfx = this.add.graphics().setDepth(7.8).setBlendMode(Phaser.BlendModes.ADD);
      const c = pl.kame.charge;
      const r = this.kameRadius(c);
      const { x, y } = this.kameHands(pl, r);
      const g = pl.kameGfx;
      g.clear();
      // Red Sonic: same ball, twice the lightning, plus long bolts lashing out around it.
      const red = !!pl.redOn;
      this.drawKameBall(g, x, y, r, !!pl.superOn, (2 + Math.round(7 * c)) * (red ? 2 : 1), 8 + r * 1.6, red);
      if (red) {
        const col = this.kameColors(true, true);
        for (let i = 0; i < 3 + Math.round(4 * c); i++) {
          this.drawArc(g, x, y, r * 0.9, Math.random() * Math.PI * 2, 24 + r * 2.4 * Math.random(), col);
        }
      }
      if (c === 1) g.lineStyle(2, this.kameColors(pl.superOn, pl.redOn).core, 0.85).strokeCircle(x, y, r);
      // Sparks drawn into the ball.
      if (Math.random() < (0.25 + 0.5 * c) * (pl.redOn ? 2 : 1)) {
        const a = Math.random() * Math.PI * 2;
        const d = r * 2 + 10 + Math.random() * 20;
        this.spawnFx("spark", x + Math.cos(a) * d, y + Math.sin(a) * d, 1, pl.redOn ? 0xff6a4a : pl.superOn ? 0xfff27a : 0x9ff4ff);
      }
    }
  }

  hitWithKameCharge() {
    for (const pl of this.players) {
      if (!pl.kame || pl.dead) continue;
      const radius = this.kameRadius(pl.kame.charge);
      const { x, y } = this.kameHands(pl, radius);
      for (const enemy of this.enemies.enemies) {
        if (!enemy.alive) continue;
        const halfWidth = enemy.kind.w / 2;
        const dx = Math.max(0, Math.abs(x - enemy.x) - halfWidth);
        const dy = Math.max(0, enemy.y - enemy.kind.h - y, y - enemy.y);
        if (dx * dx + dy * dy <= radius * radius) this.defeatEnemy(enemy, false, pl);
      }
    }
  }

  drawKameBall(g, x, y, r, gold, arcs, arcLen, red = false) {
    const col = this.kameColors(gold, red);
    const flick = 0.85 + Math.random() * 0.3;
    g.fillStyle(col.glow, 0.22).fillCircle(x, y, r * 1.9 * flick);
    g.fillStyle(col.glow, 0.5).fillCircle(x, y, r * 1.35);
    g.fillStyle(col.mid, 0.9).fillCircle(x, y, r);
    g.fillStyle(col.core, 1).fillCircle(x, y, r * 0.55);
    for (let i = 0; i < arcs; i++) {
      this.drawArc(g, x, y, r * 0.7, Math.random() * Math.PI * 2, arcLen * (0.5 + Math.random() * 0.5), col);
    }
  }

  /** A jagged lightning arc leaving a point in a direction (same colours as the ball). */
  drawArc(g, x, y, start, angle, len, col) {
    const pts = [];
    const n = 5;
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    for (let i = 0; i <= n; i++) {
      const d = start + (len * i) / n;
      const j = i === 0 ? 0 : (Math.random() - 0.5) * len * 0.35;
      pts.push({ x: x + cx * d - cy * j, y: y + cy * d + cx * j });
    }
    g.lineStyle(3, col.glow, 0.55).strokePoints(pts);
    g.lineStyle(1, col.core, 1).strokePoints(pts);
  }

  /** E let go: the ball flies forward with its beam behind it. Bigger charge = bigger, faster, further, harder. */
  kameFire(pl, charge) {
    if (pl.kameGfx) {
      pl.kameGfx.destroy();
      pl.kameGfx = null;
    }
    this.audio.kameChargeStop(this.kameId(pl));
    const id = `kame-shot-${++this.kameShotSerial}`;
    const r = this.kameRadius(charge);
    const { x, y } = this.kameHands(pl, r);
    const dir = pl.body.facing || 1;
    const gold = !!pl.superOn;
    const red = !!pl.redOn;
    this.kameShots.push({
      x, y, startX: x, dir, gold, red, charge, who: pl, id,
      r,
      // The visible sphere can overlap the launch floor. Collide with rising terrain above it.
      collisionBottom: pl.body.y - 3,
      speed: 340 + 160 * charge,
      max: 320 + 320 * charge,
      travelled: 0,
      hit: new Set(),
      boom: 0,
      gfx: this.add.graphics().setDepth(9).setBlendMode(Phaser.BlendModes.ADD),
    });
    this.audio.kameFire?.(id, charge);
    this.spawnFx("spark", x, y, 10 + Math.round(14 * charge), red ? 0xff5a40 : gold ? 0xfff27a : 0x66e8ff);
    this.cameras.main.shake(160, 0.004 + 0.008 * charge);
    if (!pl.body.grounded) pl.body.vx -= dir * 80 * charge;
  }

  updateKameShots(dt) {
    const world = this.levelMgr.world;
    this.kameShots = this.kameShots.filter((shot) => {
      const g = shot.gfx;
      const col = this.kameColors(shot.gold, shot.red);
      if (shot.boom > 0) {
        shot.boom -= dt;
        if (shot.boom <= 0) {
          g.destroy();
          return false;
        }
        const k = 1 - shot.boom / shot.blastDuration;
        const R = shot.r * (1.2 + 2.8 * k);
        g.clear();
        g.fillStyle(col.glow, 0.45 * (1 - k)).fillCircle(shot.x, shot.y, R * 1.3);
        g.fillStyle(col.mid, 0.7 * (1 - k)).fillCircle(shot.x, shot.y, R);
        g.fillStyle(col.core, 1 - k).fillCircle(shot.x, shot.y, R * 0.5);
        if (shot.floorImpact) {
          const { x, y } = shot.floorImpact;
          for (const delay of [0, 0.17, 0.34]) {
            if (k <= delay) continue;
            const progress = (k - delay) / (1 - delay);
            const width = (30 + shot.r * 4) * Math.sqrt(progress);
            g.lineStyle(2, col.mid, (1 - progress) * 0.85)
              .strokeEllipse(x, y, width, width * 0.16, 24);
          }
        }
        for (let i = 0; i < (3 + Math.round(4 * shot.charge)) * (shot.red ? 2 : 1); i++) {
          this.drawArc(g, shot.x, shot.y, R * 0.6, Math.random() * Math.PI * 2, R * (0.8 + Math.random()), col);
        }
        return true;
      }
      const step = shot.speed * dt;
      shot.x += shot.dir * step;
      shot.travelled += step;
      let done = shot.travelled >= shot.max;
      // Every robot touched by the ball is destroyed; the ball keeps going.
      for (const e of this.enemies.enemies) {
        if (e.alive && !shot.hit.has(e) && Math.abs(e.x - shot.x) < shot.r + 14 && Math.abs(e.y - 12 - shot.y) < shot.r + 16) {
          shot.hit.add(e);
          this.defeatEnemy(e, false, shot.who);
          this.spawnFx("spark", e.x, e.y - 12, 14, shot.red ? 0xff6a4a : shot.gold ? 0xfff27a : 0x9ff4ff);
        }
      }
      // Dr. Eggman takes very heavy damage (up to 3 lives at full charge) and the ball blows up on him.
      if (!done && this.bossInPlay() && Math.hypot(this.boss.x - shot.x, this.boss.y - shot.y) < shot.r + 30) {
        this.kameBossHit(shot);
        done = true;
      }
      const nose = shot.x + shot.dir * shot.r;
      const lowerX = shot.x + shot.dir * shot.r * 0.6;
      const terrainContact = !done && [
        { x: nose, y: shot.y },
        { x: lowerX, y: Math.min(shot.collisionBottom, shot.y + shot.r * 0.8) },
        { x: shot.x, y: Math.min(shot.collisionBottom, shot.y + shot.r) },
      ].find(({ x, y }) => this.solidAt(world, x, y));
      if (done || terrainContact) {
        this.kameExplode(shot, terrainContact);
        return true;
      }
      // Beam from where it was fired to the ball, then the ball and its lightning.
      g.clear();
      const x0 = Math.min(shot.startX, shot.x);
      const w = Math.abs(shot.x - shot.startX);
      const h = shot.r * 1.2;
      g.fillStyle(col.glow, 0.35).fillRect(x0, shot.y - h, w, h * 2);
      g.fillStyle(col.mid, 0.6).fillRect(x0, shot.y - h * 0.6, w, h * 1.2);
      g.fillStyle(col.core, 0.9).fillRect(x0, shot.y - h * 0.25, w, h * 0.5);
      for (let i = 0; i < (2 + Math.round(3 * shot.charge)) * (shot.red ? 2 : 1); i++) {
        const bx = shot.startX + (shot.x - shot.startX) * Math.random();
        this.drawArc(g, bx, shot.y, h * 0.5, Math.random() * Math.PI * 2, h * 1.5 + 6, col);
      }
      this.drawKameBall(g, shot.x, shot.y, shot.r, shot.gold, (4 + Math.round(6 * shot.charge)) * (shot.red ? 2 : 1), 10 + shot.r * 1.4, shot.red);
      return true;
    });
  }

  /** Several hits at once on Dr. Eggman: 1 for a small ball, 2 half charged, 3 fully charged. */
  kameBossHit(shot) {
    const boss = this.boss;
    const hits = 1 + Math.round(2 * shot.charge);
    let landed = 0;
    for (let i = 0; i < hits && !boss.dead; i++) {
      boss.hitT = 0;
      if (boss.damage()) landed++;
    }
    if (landed) this.onBossHit(shot.who, { bounce: false });
  }

  kameExplode(shot, terrainContact) {
    shot.blastDuration = 0.55 + 0.65 * shot.charge;
    shot.boom = shot.blastDuration;
    const world = this.levelMgr.world;
    const reachFloor = shot.r + 26;
    if (terrainContact) shot.floorImpact = terrainContact;
    else {
      for (const x of [shot.x, shot.x + shot.dir * shot.r * 0.6, shot.x + shot.dir * shot.r]) {
        const floor = world.ground(x, shot.y, reachFloor, 3);
        if (!floor) continue;
        shot.floorImpact = { x, y: floor.y };
        break;
      }
    }
    // Every blast that reaches the ground breaks it and leaves a hole, whatever the charge
    // (at least 16 px wide). Red Sonic's blast digs a much wider crater.
    const craterR = Math.max(16, shot.r) * (shot.red ? SUPER.redCraterMul : 1);
    let broken = [];
    if (shot.floorImpact) {
      const { x, y } = shot.floorImpact;
      broken = this.levelMgr.craterAt(x, y, craterR);
    }
    if (!broken.length && (shot.charge === 1 || shot.red)) {
      const { x, y } = shot.floorImpact || shot;
      const ground = this.levelMgr.terrainBelow(x, y, shot.r * 2);
      if (ground) {
        shot.floorImpact = ground;
        broken = this.levelMgr.craterAt(ground.x, ground.y, craterR);
      }
    }
    // Breakable rocks caught in the blast shatter too.
    const rocks = this.levelMgr.breakNear?.(shot.x, shot.y, craterR + 20) || [];
    if (broken.length || rocks.length) this.audio.breakBlock?.();
    if (shot.floorImpact) {
      const { x, y } = shot.floorImpact;
      if (broken.length) {
        // Keep the burst bounded even when the blast hits several layers of earth.
        for (const tile of broken.slice(0, shot.red ? 12 : 6)) {
          this.spawnFx("boom", tile.x, tile.y, 3, 0xb67c48);
          this.spawnFx("dust", tile.x, tile.y, 3, 0xe9bd88);
        }
      } else {
        for (let i = -2; i <= 2; i++) {
          const px = x + (12 + shot.r * 1.5) * i / 2;
          const ground = world.ground(px, y, 22, 22);
          if (ground) this.spawnFx("dust", px, ground.y - 2, 2 + Math.round(2 * shot.charge), 0xe9bd88);
        }
      }
    }
    this.audio.kameBlast?.(shot.id, shot.charge);
    this.cameras.main.shake(260 + 200 * shot.charge, 0.006 + 0.012 * shot.charge);
    this.spawnFx("boom", shot.x, shot.y, 12 + Math.round(18 * shot.charge), shot.red ? 0xff4a30 : shot.gold ? 0xffd24a : 0x66c8ff);
    // The blast also destroys the robots around it.
    const reach = shot.r * 3 + 20;
    for (const e of this.enemies.enemies) {
      if (e.alive && Math.hypot(e.x - shot.x, e.y - 12 - shot.y) < reach) this.defeatEnemy(e, false, shot.who);
    }
  }

  // ---------------------------------------------------------------- Ultimate attack (Sonic, G + E)

  /** Fire colours of the ultimate fireball (deeper red for Red Sonic). */
  ultColors(red) {
    return red
      ? { glow: 0xb00808, mid: 0xff3a10, core: 0xffd890 }
      : { glow: 0xff4a00, mid: 0xff9a1a, core: 0xfff2b0 };
  }

  /** Radius of the fireball above Sonic's head: grows from 6 to 46 px (64 px for Red Sonic). */
  ultBallRadius(pl, k) {
    return 6 + (pl.redOn ? 58 : 40) * (1 - (1 - k) ** 2);
  }

  /** Events sent by SonicController during the ultimate attack. */
  ultimateFx(who, phase, data) {
    const b = who.body;
    const cam = this.cameras.main;
    const red = !!who.redOn;
    const col = this.ultColors(red);
    if (phase === "start") {
      // The screen goes dark around Sonic (the HUD stays on top) and flames burst out of him.
      if (!this.ultShade) {
        this.ultShade = this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x10000a, 1)
          .setOrigin(0, 0).setScrollFactor(0).setDepth(7.4).setAlpha(0);
      }
      this.ultShadeTarget = 0.6;
      cam.flash(220, 255, 150, 60);
      cam.shake(250, 0.01);
      this.audio.shock();
      this.audio.thunder?.();
      this.spawnFx("boom", b.x, b.y - 16, 26, col.mid);
      this.spawnFx("spark", b.x, b.y - 16, 18, col.core);
      this.waves.push({ x: b.x, y: b.y - 14, r: 6, max: 90, life: 0, color: col.mid });
    } else if (phase === "trail") {
      // A streak of fire along each warp.
      const { origin, spot } = data;
      const trail = this.add.graphics().setDepth(7.6).setBlendMode(Phaser.BlendModes.ADD);
      this.ultTrails = this.ultTrails || [];
      this.ultTrails.push({ gfx: trail, ax: origin.x, ay: origin.y - 14, bx: spot.x, by: spot.y - 14, life: 0.35, max: 0.35, col });
      const n = 6;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        this.spawnFx("spark", origin.x + (spot.x - origin.x) * k, origin.y - 14 + (spot.y - origin.y) * k, 2, i % 2 ? col.mid : col.core);
      }
      cam.shake(70, 0.006);
    } else if (phase === "ball") {
      this.audio.kameCharge?.(this.ultId(who));
      this.spawnFx("boom", b.x, b.y - 40, 16, col.mid);
    } else if (phase === "throw") {
      this.ultThrow(who);
    } else if (phase === "end") {
      this.ultShadeTarget = 0;
      if (who.ultGfx) {
        who.ultGfx.destroy();
        who.ultGfx = null;
      }
      this.audio.kameChargeStop?.(this.ultId(who));
    }
  }

  ultId(pl) { return `ult-${this.players.indexOf(pl)}`; }

  /** Where the fireball is held: above Sonic's head. */
  ultHands(pl, r) {
    const b = pl.body;
    return { x: b.x, y: b.y - 34 - r };
  }

  /** Throws the fireball down onto the ground, towards a robot on screen if there is one, else ahead of Sonic. */
  ultThrow(pl) {
    if (pl.ultGfx) {
      pl.ultGfx.destroy();
      pl.ultGfx = null;
    }
    this.audio.kameChargeStop?.(this.ultId(pl));
    const r = this.ultBallRadius(pl, 1);
    const from = this.ultHands(pl, r);
    const cam = this.cameras.main;
    const targets = this.targetsNear(pl.body.x, pl.body.y + 60, 240);
    let tx = targets.length ? targets[Math.floor(Math.random() * targets.length)].x : pl.body.x + (pl.body.facing || 1) * 90;
    tx = Math.max(cam.scrollX + 40, Math.min(cam.scrollX + VIEW_W - 40, tx));
    const ground = this.levelMgr.world.ground(tx, from.y, VIEW_H + 80, 0);
    const ty = ground ? ground.y : cam.scrollY + VIEW_H - 20;
    const d = Math.hypot(tx - from.x, ty - from.y) || 1;
    const speed = 430;
    const id = `${this.ultId(pl)}-shot-${++this.kameShotSerial}`;
    this.ultBalls = this.ultBalls || [];
    this.ultBalls.push({
      x: from.x, y: from.y, vx: (tx - from.x) / d * speed, vy: (ty - from.y) / d * speed,
      r, red: !!pl.redOn, who: pl, id, boom: 0, hit: new Set(),
      gfx: this.add.graphics().setDepth(9).setBlendMode(Phaser.BlendModes.ADD),
    });
    this.audio.kameFire?.(id, 1);
    this.cameras.main.shake(200, 0.012);
    this.spawnFx("spark", from.x, from.y, 20, this.ultColors(!!pl.redOn).core);
  }

  /** Draws a flaming ball: glow, body, hot core and flames licking out of it. */
  drawFireball(g, x, y, r, col) {
    const flick = 0.88 + Math.random() * 0.24;
    g.fillStyle(col.glow, 0.25).fillCircle(x, y, r * 1.9 * flick);
    g.fillStyle(col.glow, 0.55).fillCircle(x, y, r * 1.35);
    g.fillStyle(col.mid, 0.95).fillCircle(x, y, r);
    g.fillStyle(col.core, 1).fillCircle(x, y, r * 0.55);
    const flames = 8 + Math.round(r / 4);
    for (let i = 0; i < flames; i++) {
      const a = Math.random() * Math.PI * 2;
      const fx = x + Math.cos(a) * r * (0.8 + Math.random() * 0.5);
      const fy = y + Math.sin(a) * r * (0.8 + Math.random() * 0.5) - Math.random() * r * 0.3;
      g.fillStyle(i % 2 ? col.mid : col.glow, 0.7).fillCircle(fx, fy, r * (0.15 + Math.random() * 0.2));
    }
  }

  /** Every frame: the dark screen, the fire trails, the ball being made and the ball thrown. */
  updateUltimate(dt) {
    if (this.ultShade) {
      const target = this.ultShadeTarget || 0;
      const a = this.ultShade.alpha;
      this.ultShade.setAlpha(a + Math.sign(target - a) * Math.min(Math.abs(target - a), dt * 2.5));
      this.ultShade.setVisible(this.ultShade.alpha > 0.01);
    }
    if (this.ultTrails) {
      this.ultTrails = this.ultTrails.filter((t) => {
        t.life -= dt;
        if (t.life <= 0) {
          t.gfx.destroy();
          return false;
        }
        const k = t.life / t.max;
        t.gfx.clear();
        t.gfx.lineStyle(14 * k + 2, t.col.glow, 0.5 * k).lineBetween(t.ax, t.ay, t.bx, t.by);
        t.gfx.lineStyle(6 * k + 1, t.col.mid, 0.9 * k).lineBetween(t.ax, t.ay, t.bx, t.by);
        t.gfx.lineStyle(2, t.col.core, k).lineBetween(t.ax, t.ay, t.bx, t.by);
        return true;
      });
    }
    for (const pl of this.players) {
      const u = pl.ultimate;
      if (!u || pl.dead) continue;
      const b = pl.body;
      const col = this.ultColors(!!pl.redOn);
      if (u.phase === "charge") {
        // Flames rise all around him while he powers up.
        for (let i = 0; i < 3; i++) this.spawnFx("spark", b.x + (Math.random() - 0.5) * 30, b.y - 4 - Math.random() * 30, 1, i ? col.mid : col.core);
      }
      if (u.phase !== "ball") continue;
      this.audio.kameHold?.(this.ultId(pl));
      if (!pl.ultGfx) pl.ultGfx = this.add.graphics().setDepth(7.8).setBlendMode(Phaser.BlendModes.ADD);
      const r = this.ultBallRadius(pl, u.ball);
      const { x, y } = this.ultHands(pl, r);
      pl.ultGfx.clear();
      this.drawFireball(pl.ultGfx, x, y, r, col);
      // Fire drawn into the ball from all around.
      if (Math.random() < 0.8) {
        const a = Math.random() * Math.PI * 2;
        const d = r * 2 + 16 + Math.random() * 30;
        this.spawnFx("spark", x + Math.cos(a) * d, y + Math.sin(a) * d, 1, col.mid);
      }
    }
    if (!this.ultBalls) return;
    const world = this.levelMgr.world;
    this.ultBalls = this.ultBalls.filter((ball) => {
      const g = ball.gfx;
      const col = this.ultColors(ball.red);
      if (ball.boom > 0) {
        ball.boom -= dt;
        if (ball.boom <= 0) {
          g.destroy();
          return false;
        }
        const k = 1 - ball.boom / ball.boomMax;
        const R = ball.r * (1.3 + 3.2 * Math.sqrt(k));
        g.clear();
        g.fillStyle(col.glow, 0.5 * (1 - k)).fillCircle(ball.x, ball.y, R * 1.35);
        g.fillStyle(col.mid, 0.75 * (1 - k)).fillCircle(ball.x, ball.y, R);
        g.fillStyle(col.core, 1 - k).fillCircle(ball.x, ball.y, R * 0.5);
        for (const delay of [0, 0.15, 0.3]) {
          if (k <= delay) continue;
          const p = (k - delay) / (1 - delay);
          const w = (60 + ball.r * 6) * Math.sqrt(p);
          g.lineStyle(3, col.mid, (1 - p) * 0.9).strokeEllipse(ball.x, ball.y, w, w * 0.2, 28);
        }
        return true;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      for (const e of this.enemies.enemies) {
        if (e.alive && !ball.hit.has(e) && Math.hypot(e.x - ball.x, e.y - 12 - ball.y) < ball.r + 16) {
          ball.hit.add(e);
          this.defeatEnemy(e, false, ball.who);
        }
      }
      const below = ball.y + ball.r * 0.6;
      const cam = this.cameras.main;
      const hitBoss = this.bossInPlay() && Math.hypot(this.boss.x - ball.x, this.boss.y - ball.y) < ball.r + 30;
      if (hitBoss || this.solidAt(world, ball.x, below) || ball.y > cam.scrollY + VIEW_H + 40) {
        this.ultimateBoom(ball);
        return true;
      }
      g.clear();
      // Fiery tail behind the ball.
      for (let i = 1; i <= 5; i++) {
        const tx = ball.x - ball.vx * 0.022 * i;
        const ty = ball.y - ball.vy * 0.022 * i;
        g.fillStyle(i % 2 ? col.mid : col.glow, 0.5 - i * 0.08).fillCircle(tx, ty, ball.r * (1 - i * 0.13));
      }
      this.drawFireball(g, ball.x, ball.y, ball.r, col);
      return true;
    });
  }

  /**
   * The fireball lands: a white flash, a huge blast, a deep crater, every robot on screen destroyed,
   * and heavy damage on Dr. Eggman (3 hits, 4 for Red Sonic).
   */
  ultimateBoom(ball) {
    const cam = this.cameras.main;
    const col = this.ultColors(ball.red);
    ball.boomMax = 1.4;
    ball.boom = ball.boomMax;
    cam.flash(300, 255, 255, 235);
    cam.shake(700, 0.03);
    this.audio.kameBlast?.(ball.id, 1);
    this.audio.thunder?.();
    this.spawnFx("boom", ball.x, ball.y, 40, col.mid);
    this.spawnFx("boom", ball.x, ball.y, 20, col.core);
    this.waves.push({ x: ball.x, y: ball.y, r: 10, max: 220, life: 0, color: col.mid });
    // Crater where it lands (Red Sonic digs much wider).
    const floor = this.levelMgr.terrainBelow(ball.x, ball.y - ball.r, ball.r * 2.5);
    if (floor) {
      const craterR = 34 * (ball.red ? SUPER.redCraterMul : 1);
      const broken = this.levelMgr.craterAt(floor.x, floor.y, craterR);
      for (const tile of broken.slice(0, ball.red ? 14 : 8)) {
        this.spawnFx("boom", tile.x, tile.y, 3, 0xb67c48);
        this.spawnFx("dust", tile.x, tile.y, 3, 0xe9bd88);
      }
      const rocks = this.levelMgr.breakNear?.(floor.x, floor.y, craterR + 30) || [];
      if (broken.length || rocks.length) this.audio.breakBlock?.();
    }
    // Every robot on screen is destroyed.
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      if (e.x > cam.scrollX - 20 && e.x < cam.scrollX + VIEW_W + 20 && e.y > cam.scrollY - 20 && e.y < cam.scrollY + VIEW_H + 40) {
        this.defeatEnemy(e, false, ball.who);
        this.spawnFx("spark", e.x, e.y - 12, 10, col.core);
      }
    }
    if (this.bossInPlay()) {
      const boss = this.boss;
      let landed = 0;
      for (let i = 0; i < (ball.red ? 4 : 3) && !boss.dead; i++) {
        boss.hitT = 0;
        if (boss.damage()) landed++;
      }
      if (landed) this.onBossHit(ball.who, { bounce: false });
    }
  }

  updatePunchBolts(dt) {
    const world = this.levelMgr.world;
    this.punchBolts = this.punchBolts.filter((bolt) => {
      const step = bolt.speed * dt;
      bolt.x += bolt.dir * step;
      bolt.travelled += step;
      let done = bolt.travelled >= bolt.max;
      // Robots touched by the bolt are destroyed; it goes on through them.
      for (const e of this.enemies.enemies) {
        if (e.alive && Math.abs(e.x - bolt.x) < 18 && Math.abs(e.y - 12 - bolt.y) < 20) {
          this.defeatEnemy(e, false, bolt.who);
          this.spawnFx("spark", e.x, e.y - 12, 10, bolt.gold ? 0xfff27a : 0x9ff4ff);
        }
      }
      // Dr. Eggman: one hit, and the bolt stops on him.
      if (!done && this.bossInPlay() && Math.hypot(this.boss.x - bolt.x, this.boss.y - bolt.y) < 34) {
        this.hitBoss(bolt.who, { bounce: false });
        done = true;
      }
      // Stops on walls and the ground.
      if (!done && this.solidAt(world, bolt.x, bolt.y)) done = true;
      if (done) {
        this.spawnFx("spark", bolt.x, bolt.y, 8, bolt.gold ? 0xfff27a : 0x66e8ff);
        bolt.gfx.destroy();
        return false;
      }
      this.drawBolt(bolt);
      return true;
    });
  }

  /** True if the point is inside solid ground or a wall (platforms you can jump through do not count). */
  solidAt(world, x, y) {
    for (const c of world.items) {
      if (!c.alive || c.kind === "decor" || c.kind === "oneway" || c.kind === "platform") continue;
      if (x < c.x || x >= c.x + c.w || y < c.y || y > c.y + c.h) continue;
      const col = Math.floor(x - c.x);
      if (c.top[col] < 0) continue;
      if (y >= c.y + c.top[col] && y <= c.y + c.bot[col] + 1) return true;
    }
    return false;
  }

  /** A jagged bolt, about 50 px long behind its head, redrawn every frame so it crackles. */
  drawBolt(bolt) {
    const g = bolt.gfx;
    const tail = bolt.dir > 0 ? Math.max(bolt.startX, bolt.x - 50) : Math.min(bolt.startX, bolt.x + 50);
    const points = [];
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const px = tail + (bolt.x - tail) * (i / n);
      const jitter = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 9;
      points.push({ x: px, y: bolt.y + jitter });
    }
    const glow = bolt.gold ? 0xffc93a : 0x3fb6ff;
    g.clear();
    g.lineStyle(5, glow, 0.45).strokePoints(points);
    g.lineStyle(2, bolt.gold ? 0xfff6c0 : 0xd8f6ff, 1).strokePoints(points);
    g.fillStyle(0xffffff, 1).fillCircle(bolt.x, bolt.y, 2.5);
    g.fillStyle(glow, 0.5).fillCircle(bolt.x, bolt.y, 5);
  }

  /** One hit on Dr. Eggman, whatever the attack. Returns true if it counted. */
  hitBoss(pl, { bounce = true } = {}) {
    if (!this.bossInPlay() || !this.boss.damage()) return false;
    this.onBossHit(pl, { bounce });
    return true;
  }

  onBossHit(pl, { bounce = true } = {}) {
    const boss = this.boss;
    this.audio.boss();
    this.cameras.main.shake(120, 0.01);
    this.spawnFx("boom", boss.x, boss.y, 14, 0xffbb44);
    this.spawnFx("spark", boss.x, boss.y - 6, 8, 0xffffff);
    if (bounce && pl && !pl.body.grounded) {
      pl.body.vy = -300;
      pl.body.vx = Math.sign(pl.body.x - boss.x || 1) * 140;
      pl.body.gsp = pl.body.vx;
    }
    if (boss.dead) {
      this.scores.add(SCORE.boss);
      if (this.save.achieve("boss1")) this.toast("SUCCÈS  BOSS");
      else this.toast("DR. EGGMAN VAINCU !");
      this.cameras.main.shake(400, 0.018);
      this.levelMgr.bossDead = true;
      this.bossLocked = false;
      this.cam.lock = null;
    } else this.toast(`DR. EGGMAN  ${boss.hp}/${boss.max}`);
  }

  updateFx(dt) {
    if (!this.fxGfx) return;
    this.fxGfx.clear();
    for (const w of this.waves) {
      w.life += dt;
      w.r = Math.min(w.max, w.r + dt * w.max * 5);
      const a = Math.max(0, 1 - w.life / 0.3);
      this.fxGfx.lineStyle(3, w.color || 0x66e8ff, a);
      this.fxGfx.strokeCircle(w.x, w.y, w.r);
      this.fxGfx.lineStyle(1, 0xffffff, a);
      this.fxGfx.strokeCircle(w.x, w.y, w.r * 0.7);
    }
    this.waves = this.waves.filter((w) => w.life < 0.3);
    for (const pl of this.players || []) {
      if (pl.tornado && !pl.superOn && !pl.dead) {
        // Tails' tornado: spinning arcs around him.
        const t = this.time.now / 60;
        const cx = pl.body.x;
        const cy = pl.body.y - 14;
        const r = 24;
        for (let i = 0; i < 3; i++) {
          const a0 = t + (i * Math.PI * 2) / 3;
          this.fxGfx.lineStyle(2, 0x9ff4ff, 0.75);
          this.fxGfx.beginPath();
          this.fxGfx.arc(cx, cy, r - i * 4, a0, a0 + 1.6);
          this.fxGfx.strokePath();
        }
      }
      if (!pl.superOn || pl.dead || pl.formLabel) continue;
      const col = pl.redOn ? 0xff3b30 : pl.auraColor || 0xffe14a;
      const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 110);
      const cx = pl.body.x;
      const cy = pl.body.y - (pl.auraLift || 16) + 1;
      this.fxGfx.fillStyle(col, 0.10 + pulse * 0.06);
      this.fxGfx.fillCircle(cx, cy, 24 + pulse * 3);
      this.fxGfx.fillStyle(pl.redOn ? 0xffb0a0 : 0xfff7b0, 0.12 + pulse * 0.08);
      this.fxGfx.fillCircle(cx, cy, 16 + pulse * 2);
      this.fxGfx.lineStyle(1, col, 0.5 + pulse * 0.3);
      this.fxGfx.strokeCircle(cx, cy, 25 + pulse * 3);
    }
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      const a = Math.max(0, 1 - p.life / p.max);
      this.fxGfx.fillStyle(p.col, a);
      this.fxGfx.fillRect(Math.round(p.x - p.r), Math.round(p.y - p.r), Math.round(p.r * 2), Math.round(p.r * 2));
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
  }

  /** Tails' tornado: rings within `radius` fly towards him (picked up by the normal ring check). */
  magnetRings(who, radius, dt) {
    const px = who.body.x;
    const py = who.body.y - 16;
    for (const ring of [...this.rings.rings, ...this.rings.loose]) {
      if (!ring.sprite.active) continue;
      const dx = px - ring.x;
      const dy = py - ring.y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1) continue;
      const step = Math.min(d, 320 * dt);
      ring.x += (dx / d) * step;
      ring.y += (dy / d) * step;
      if (ring.loose) {
        ring.vx = 0;
        ring.vy = 0;
        ring.age = Math.max(ring.age, 0.36);
      }
      ring.sprite.x = ring.x;
      ring.sprite.y = ring.y;
    }
  }

  teleportFx(who, origin, destination) {
    // Warping straight through Dr. Eggman's cabin counts as a hit.
    if (this.bossInPlay()) {
      const bx = this.boss.x;
      const by = this.boss.y;
      const ax = origin.x;
      const ay = origin.y - 14;
      const vx = destination.x - ax;
      const vy = destination.y - 14 - ay;
      const len2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((bx - ax) * vx + (by - ay) * vy) / len2));
      if (Math.hypot(ax + vx * t - bx, ay + vy * t - by) < 34) {
        this.hitBoss(who, { bounce: false });
        this.spawnFx("spark", bx, by, 12, 0x66e8ff);
      }
    }
    if (who.kind === "tails") {
      // Drop co-op passengers at departure before following Tails' new position.
      for (const pl of this.players) {
        if (pl.carriedBy !== who) continue;
        const b = pl.body;
        const floor = this.levelMgr.world.ground(b.x, origin.y, Math.max(0, b.y - origin.y), 0);
        if (floor) b.y = floor.y;
        pl.carriedBy = null;
        pl.carryCooldown = 0.6;
        pl.dropSafeT = 1.5;
        b.gravityScale = 1;
      }
      const out = who.evolved ? "evolvedWarpOut" : "warpOut";
      this.playEffectSprite(origin, `darkTails:${out}`)?.setFlipX(who.body.facing < 0);
      this.playEffectSprite(destination, "darkTails:auraRing");
      this.playEffectSprite(destination, "darkTails:auraSpark");
      return;
    }
    const dx = destination.x - origin.x;
    const dy = destination.y - origin.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    if (who.superOn) {
      this.superTeleportStreaks(origin, angle);
    } else {
      this.playEffectSprite(origin, "sonic:tpOut", 1, 2)?.setFlipX(who.body.facing < 0);
    }
    this.playEffectSprite(destination, `tpFx:ring${who.superOn ? "G" : "B"}`, 0.75)
      ?.setBlendMode(Phaser.BlendModes.ADD);

    const lightning = who.superOn ? "superLightning" : "tpLightning";
    this.playEffectSprite({ x: origin.x, y: origin.y - 15 }, `${lightning}:departure`, 0.5)
      ?.setFlipX(dx < 0);
    if (distance >= 28) {
      const middle = { x: origin.x + dx / 2, y: origin.y + dy / 2 - 15 };
      this.playEffectSprite(middle, `${lightning}:trail`, 0.5)
        ?.setRotation(angle).setScale(distance / 64, 1).setAlpha(0.85);
    }
    this.playEffectSprite({ x: destination.x, y: destination.y - 15 }, `${lightning}:arrival`, 0.5);
  }

  superTeleportStreaks(origin, angle) {
    const streaks = this.add.graphics({ x: Math.round(origin.x), y: Math.round(origin.y - 15) })
      .setDepth(9).setRotation(angle);
    // Each streak tapers opposite the direction of travel.
    const lines = [
      [-17, 9, -15], [-30, 18, -10], [-23, 31, -5], [-39, 35, 0],
      [-28, 25, 5], [-35, 12, 10], [-18, 15, 15],
    ];
    for (const [start, end, y] of lines) {
      streaks.fillStyle(0xffb52e, 0.72).fillTriangle(start, y, end, y - 2, end, y + 2);
      streaks.fillStyle(0xfff4ad, 1).fillTriangle(start + 9, y, end - 2, y - 1, end - 2, y + 1);
    }
    this.tweens.add({
      targets: streaks,
      alpha: 0,
      scaleY: 0.56,
      delay: 65,
      duration: 275,
      onComplete: () => streaks.destroy(),
    });
  }

  /**
   * F held as Super Sonic: the Super Saiyan aura rises (frames 1-9), stays at full power (9-12)
   * and grows, sparks and lightning with the charge; letting go plays its fade (13-16).
   */
  updateSuperAura(pl, dt) {
    const a = pl.ssAura;
    const key = a.anims.currentAnim?.key || "";
    const id = this.players.indexOf(pl);
    // Gold while F charges Super Sonic's aura; blue flames while plain Sonic flies (R).
    const blueFly = !!pl.flying && !pl.superOn && !pl.dead;
    const want = pl.auraPowering ? "auraSS" : blueFly ? "auraSSb" : null;
    // Blue flames grow taller the faster he flies (0.45 hovering -> 1 at full flight speed).
    const flySpeed = Math.hypot(pl.body.vx, pl.body.vy) / 408;
    const charge = want === "auraSSb" ? 0.45 + 0.55 * Math.min(1, flySpeed) : pl.auraCharge || 0;
    const falling = key.endsWith(":fall");
    if (want) {
      if (!a.visible || falling || !key.startsWith(`${want}:`)) {
        a.setVisible(true).play(`${want}:rise`);
        this.audio.auraStart?.(`ss-${id}`);
        if (want === "auraSS") this.audio.screamStart?.(`scream-${id}`);
        pl.ssShook = false;
      }
    } else if (a.visible && !falling) {
      a.play(`${key.split(":")[0] || "auraSS"}:fall`);
      this.audio.auraStop?.(`ss-${id}`);
      this.audio.screamStop?.(`scream-${id}`);
    }
    const blue = (a.anims.currentAnim?.key || "").startsWith("auraSSb");
    // Red Sonic charges a red Super Saiyan aura (the gold one, tinted).
    const red = !!pl.redOn && !blue;
    if (red) a.setTint(0xff3020);
    else if (a.isTinted) a.clearTint();
    if (pl.dead) { a.setVisible(false); return; }
    if (!a.visible) return;
    a.setPosition(Math.round(pl.body.x), Math.round(pl.body.y + 2));
    const pulse = 1 + 0.06 * Math.sin(this.time.now / 60) * charge;
    // Grows upward, not outward: height doubles with the charge while the width barely moves.
    a.setScale((0.42 + 0.08 * charge) * pulse, (0.55 + 0.55 * charge) * pulse).setAlpha(0.75 + 0.25 * charge);
    // The plain aura fades out behind the bigger one.
    if (pl.aura?.visible) pl.aura.setAlpha(0.85 * (1 - charge * 0.8));
    if (Math.random() < dt * (6 + 30 * charge)) {
      this.spawnFx("spark", pl.body.x + (Math.random() - 0.5) * (20 + 30 * charge),
        pl.body.y - Math.random() * (24 + 80 * charge), 1, Math.random() < 0.3 ? 0xffffff : blue ? 0x5fc8ff : red ? 0xff4a30 : 0xffe14a);
    }
    if (charge >= 1 && !blue) {
      if (!pl.ssShook) {
        pl.ssShook = true;
        this.cameras.main.shake(180, 0.006);
        this.spawnFx("spark", pl.body.x, pl.body.y - 20, 16, red ? 0xff5a40 : 0xfff27a);
      }
      pl.ssArcT = (pl.ssArcT || 0) - dt;
      if (pl.ssArcT <= 0) {
        this.superTransformArcs(pl);
        pl.ssArcT = 0.18 + Math.random() * 0.15;
      }
    }
  }

  superTransformArcs({ body, redOn }) {
    const side = Math.random() < 0.5 ? -1 : 1;
    for (const [direction, minDistance, spread, opacity] of [
      [side, 24, 17, 0.92],
      [-side, 54, 37, 0.67],
    ]) {
      const angle = -1.25 + Math.random() * 1.55;
      const distance = minDistance + Math.random() * spread;
      const spot = {
        x: body.x + direction * distance * Math.cos(angle),
        y: body.y - 18 + distance * Math.sin(angle) * 0.7,
      };
      this.playEffectSprite(spot, "superLightning:arc", 0.5)
        ?.setFlipX(direction < 0).setRotation((Math.random() - 0.5) * 1.1)
        .setScale(0.48 + Math.random() * 0.24).setAlpha(opacity)
        .setTint(redOn ? 0xff4030 : 0xffffff);
    }
  }

  darkTailsFx(who, action) {
    const { x, y, facing } = who.body;
    if (action === "attack") {
      this.playEffectSprite({ x: x + facing * 27, y: y - 5 }, "darkTails:orb");
    } else {
      this.playEffectSprite({ x, y }, "darkTails:auraPillar");
      this.playEffectSprite({ x, y: y - 8 }, "darkTails:auraSpark");
      if (who.evolved) this.playEffectSprite({ x, y: y - 26 }, "darkTails:auraEmblem");
    }
  }

  knucklesFx(who, action) {
    const { x, y, facing } = who.body;
    const prefix = who.animPrefix;
    if (action === "transform") {
      this.playEffectSprite({ x, y }, `${prefix}:auraRing`);
      this.playEffectSprite({ x, y: y - 18 }, `${prefix}:auraSpark`);
      if (prefix !== "superKnuckles") this.playEffectSprite({ x, y: y - 26 }, `${prefix}:auraEmblem`);
    } else {
      const offset = action === "punch" ? 22 : -15;
      this.playEffectSprite({ x: x + facing * offset, y: y - 4 }, `${prefix}:auraTrail`)
        ?.setFlipX(facing < 0);
    }
  }

  playEffectSprite({ x, y }, key, originY = 1, startFrame = 0) {
    const frame = this.anims.get(key)?.frames[startFrame];
    if (!frame) return null;
    const sprite = this.add.sprite(Math.round(x), Math.round(y), frame.textureKey, frame.textureFrame)
      .setOrigin(0.5, originY).setDepth(7);
    sprite.once("animationcomplete", () => sprite.destroy());
    return sprite.play({ key, startFrame });
  }

  /** Knuckles' C: the ground shakes, robots around are destroyed and nearby rocks break. */
  quake(who, radius, impact) {
    const b = who.body;
    const color = who.superOn ? who.auraColor : 0xff8844;
    this.shockwave(who, radius, { color, sound: false, shake: 0, sparks: 0, cy: b.y - 4 });
    if (who.superOn) {
      this.playEffectSprite(b, `${who.animPrefix}:shockwave`);
      if (impact) this.playEffectSprite(b, `${who.animPrefix}:impact`);
    }
    this.audio.quake();
    this.cameras.main.shake(220, 0.016);
    this.spawnFx("dust", b.x - 14, b.y, 8);
    this.spawnFx("dust", b.x + 14, b.y, 8);
    this.spawnFx("spark", b.x, b.y - 6, 10, 0xff8844);
    const broken = this.levelMgr.breakNear(b.x, b.y - 16, radius * 0.6);
    if (broken.length) this.audio.breakBlock();
    // Teammates standing close are bounced up a little.
    for (const p of this.players) {
      if (p === who || p.dead || p.carriedBy || !p.body.grounded) continue;
      if (Math.abs(p.body.x - b.x) < radius && Math.abs(p.body.y - b.y) < 40) {
        p.body.grounded = false;
        p.body.mode = "air";
        p.body.vy = -260;
      }
    }
  }

  tryCarry(tails, justStarted) {
    if (!tails || tails.dead) return false;
    const carried = this.players.filter((p) => p.carriedBy === tails);
    if (carried.length >= 2) return false;
    let grabbed = 0;
    for (const p of this.players) {
      if (p === tails || p.dead || p.carriedBy || p.carryCooldown > 0) continue;
      const slot = carried.length + grabbed;
      if (slot >= 2) break;
      const dx = Math.abs(p.body.x - tails.body.x);
      const dy = Math.abs(p.body.y - tails.body.y);
      const chainY = tails.body.y + 24 + slot * 22;
      const canGrab = justStarted
        ? (dx < 68 && dy < 58)
        : (dx < 32 && Math.abs(p.body.y - chainY) < 32 && !p.body.grounded);
      if (canGrab) {
        p.carriedBy = tails;
        p.carrySlot = slot;
        p.body.grounded = false;
        p.body.rolling = false;
        grabbed += 1;
        this.spawnFx("ring", p.body.x, p.body.y - 14, 8, 0xffe14a);
      }
    }
    if (grabbed > 0) {
      const total = carried.length + grabbed;
      this.toast(total >= 2 ? "VOL ÉQUIPE !" : "VOL DUO !");
      return true;
    }
    return false;
  }

  tryPairFly(rider) {
    if (!rider || rider.dead || rider.carriedBy || rider.carryCooldown > 0) return false;
    const tails = this.players.find((p) => p !== rider && !p.dead && p.kind === "tails");
    if (!tails || tails.tired || tails.flyEnergy <= 0.1) return false;
    const carried = this.players.filter((p) => p.carriedBy === tails);
    if (carried.length >= 2) return false;
    const d = Math.hypot(rider.body.x - tails.body.x, rider.body.y - tails.body.y);
    // A rider in the air (Sonic jumping beside Tails) is already a jump height away.
    if (d > (rider.body.grounded ? 72 : 110)) return false;
    // Knuckles latches onto Tails if Tails is already flying; Sonic can also launch Tails from ground!
    if (rider.kind !== "sonic" && tails.body.mode !== "fly") return false;
    if (tails.body.mode !== "fly") {
      tails.body.mode = "fly";
      tails.body.grounded = false;
      tails.body.rolling = false;
      tails.body.y -= 6;
      tails.body.vy = -tails.body.flyLift * 1.2;
      this.audio.tailsFly();
    }
    rider.carriedBy = tails;
    rider.carrySlot = carried.length;
    rider.body.grounded = false;
    rider.body.rolling = false;
    this.spawnFx("ring", rider.body.x, rider.body.y - 14, 10, 0xffe14a);
    // Also pick up the 3rd friend if standing right there!
    this.tryCarry(tails, true);
    const total = this.players.filter((p) => p.carriedBy === tails).length;
    this.toast(total >= 2 ? "VOL ÉQUIPE !" : "VOL DUO !");
    return true;
  }

  /**
   * Aura sound for a yellow Sonic: "aura release" when he turns yellow, then "aura fluxing" looping
   * until he turns back. A short grace time keeps a one-frame flicker from restarting it.
   */
  updateAuraSound(pl, on, dt) {
    const id = `aura-${this.players.indexOf(pl)}`;
    if (on) {
      pl.auraOffT = 0;
      if (!pl.auraSound) {
        pl.auraSound = true;
        this.audio.auraStart(id);
      } else this.audio.auraHold(id);
      return;
    }
    if (!pl.auraSound) return;
    pl.auraOffT = (pl.auraOffT || 0) + dt;
    if (pl.auraOffT > 0.12) {
      pl.auraSound = false;
      this.audio.auraStop(id);
    }
  }

  teamBoost(sonic) {
    if (!sonic || sonic.dead) return;
    let helped = 0;
    const dir = Math.sign(sonic.body.gsp) || sonic.body.facing || 1;
    for (const p of this.players) {
      if (p === sonic || p.dead || p.carriedBy) continue;
      const d = Math.hypot(p.body.x - sonic.body.x, p.body.y - sonic.body.y);
      if (d > 80) continue;
      p.speedT = Math.max(p.speedT || 0, 5);
      p.body.speedMul = 1.4;
      p.iframe = Math.max(p.iframe || 0, 1.5);
      if (p.body.grounded) {
        p.body.gsp = dir * Math.max(Math.abs(p.body.gsp), 290);
        p.body.vx = p.body.gsp;
        p.body.rolling = true;
      } else {
        p.body.vx = dir * Math.max(Math.abs(p.body.vx), 260);
      }
      this.spawnFx("spark", p.body.x, p.body.y - 12, 8, 0x66e8ff);
      helped += 1;
    }
    if (helped > 0) this.toast("TURBO ÉQUIPE !");
  }

  teamLaunch(knuckles) {
    if (!knuckles || knuckles.dead) return;
    let launched = 0;
    const dir = knuckles.body.facing || 1;
    for (const p of this.players) {
      if (p === knuckles || p.dead || p.carriedBy) continue;
      const d = Math.hypot(p.body.x - knuckles.body.x, p.body.y - knuckles.body.y);
      if (d > 80) continue;
      p.body.grounded = false;
      p.body.mode = "air";
      p.body.rolling = true;
      p.body.vx = dir * 230;
      p.body.vy = -560;
      p.body.gsp = p.body.vx;
      p.invuln = Math.max(p.invuln || 0, 2.5);
      this.spawnFx("spark", p.body.x, p.body.y - 12, 10, 0xff6644);
      launched += 1;
    }
    if (launched > 0) {
      this.audio.spring();
      this.cameras.main.shake(90, 0.007);
      this.toast("SUPER LANCER !");
    }
  }

  /**
   * Tails flying with friends hanging below: the jump key throws them all, curled in a ball,
   * forward (or the way left / right is held), or straight down with Down held.
   * Thrown friends smash robots in their way and cannot be hurt for a moment.
   */
  tailsThrow(tails, input) {
    const carried = this.players.filter((p) => p.carriedBy === tails && !p.dead);
    if (!carried.length) return false;
    const dir = input.right && !input.left ? 1 : input.left && !input.right ? -1 : tails.body.facing || 1;
    const down = !!input.down;
    for (const p of carried) {
      const b = p.body;
      p.carriedBy = null;
      p.carryCooldown = 0.9;
      p.dropSafeT = 1.5;
      b.gravityScale = 1;
      b.grounded = false;
      b.mode = "air";
      b.rolling = true;
      b.facing = dir;
      b.vx = down ? tails.body.vx * 0.5 : dir * 520 + tails.body.vx * 0.5;
      b.vy = down ? 520 : -300;
      b.gsp = b.vx;
      p.invuln = Math.max(p.invuln || 0, 1.5);
      p.iframe = Math.max(p.iframe || 0, 0.8);
      this.spawnFx("spark", b.x, b.y - 12, 10, 0xffe14a);
    }
    // Throwing pushes Tails back a little.
    if (!down) tails.body.vx -= dir * 60;
    this.audio.tailsThrow?.();
    this.cameras.main.shake(90, 0.005);
    this.toast(carried.length > 1 ? "LANCER D'ÉQUIPE !" : "LANCER !");
    return true;
  }

  respawnPartner(pl, anchor) {
    pl.dead = false;
    pl.respawnT = 0;
    pl.iframe = 2.0;
    pl.hurtLock = 0;
    pl.body.mode = "air";
    pl.body.control = true;
    pl.body.grounded = false;
    pl.body.rolling = false;
    pl.body.x = Math.max(24, anchor.body.x - anchor.body.facing * 24);
    pl.body.y = Math.max(40, anchor.body.y - 42);
    pl.body.vx = 0;
    pl.body.vy = 0;
    pl.body.gsp = 0;
    pl.setState("idle");
  }

  update(_t, delta) {
    const dt = Math.min(0.033, delta / 1000);
    // Keep hold timing independent of the physics clamp on slow frames.
    const kameDt = Math.min(0.25, (this.game.loop.rawDelta ?? delta) / 1000);
    const inputs = this.inputs.map((im, index) => im.poll(this.players[index].kind));
    this.lastInputs = inputs;
    this.updateHotkeys();
    if (inputs.some((inp) => inp.pausePressed) && this.mode === "play") {
      this.mode = "pause";
      this.audio.stopAllLoops();
      this.audio.click();
      hideControlsOverlay();
      if (this.touchControls) this.touchControls.hidden = true;
      this.scene.launch("menu", { save: this.save, session: this });
      this.scene.bringToTop("menu");
      this.scene.pause();
      return;
    }
    if (this.mode === "leaving" || this.mode === "pause") return;
    if (this.mode === "clear") {
      this.clearT += dt;
      this.hud.draw(this);
      return;
    }
    if (this.specialGrace > 0) this.specialGrace -= dt;

    if (this.mode === "play") {
      this.run.time += dt;
      if (this.isSpecial && this.run.time >= this.level.timeLimit) {
        this.mode = "leaving";
        this.endSpecial(false);
        return;
      }
      if (!this.isSpecial && !this.godMode && this.run.time >= TIME_MAX) {
        for (const pl of this.players) pl.damage("pit", this.ctx(pl));
      }
      for (let i = 0; i < this.players.length; i++) {
        const pl = this.players[i];
        const inp = inputs[i];
        pl.body.inWater = this.levelMgr.inWater(pl.body);
        const wasWater = pl.wasWater;
        pl.wasWater = pl.body.inWater;
        pl.update(dt, inp, this.ctx(pl, kameDt));
        if (wasWater !== pl.body.inWater && pl.body.inWater) {
          this.audio.tone({ freq: 300, dur: 0.08, type: "sine", gain: 0.08 });
        }
        if (pl.dead && pl.respawnT > 0) {
          pl.respawnT -= dt;
          const anchor = this.players.find((other) => other !== pl && !other.dead);
          if (pl.respawnT <= 0 && anchor) this.respawnPartner(pl, anchor);
        }
      }
      // Co-op tether: if P2/P3 falls far behind off-screen, bring them back near P1.
      if (this.players.length > 1) {
        const p1 = this.players[0];
        if (!p1.dead) {
          for (let i = 1; i < this.players.length; i++) {
            const partner = this.players[i];
            if (!partner.dead && Math.abs(partner.body.x - p1.body.x) > 420) {
              this.respawnPartner(partner, p1);
            }
          }
        }
      }
    } else if (this.mode === "dead") {
      for (let i = 0; i < this.players.length; i++) {
        const pl = this.players[i];
        pl.body.mode = "dead";
        pl.update(dt, inputs[i], this.ctx(pl));
      }
      this.deathT += dt;
      if (this.deathT > 1.25) {
        this.mode = "leaving";
        this.afterDeath();
        return;
      }
    }

    for (const pl of this.players) {
      if (pl.transformFx) {
        // Lightning burst when turning Super: follows him for ~0.5 s, even though there is no pose.
        pl.transformT = (pl.transformT || 0) + dt;
        if (!pl.transformFx.active || pl.transformT > 0.6 || !pl.superOn || pl.dead) {
          if (pl.transformFx.active) pl.transformFx.destroy();
          pl.transformFx = null;
        } else {
          pl.transformFx.setPosition(Math.round(pl.body.x), Math.round(pl.body.y - 18));
          if (pl.transformT >= pl.nextTransformArc && pl.transformT < 0.46) {
            this.superTransformArcs(pl);
            pl.nextTransformArc = pl.transformT + 0.15 + Math.random() * 0.05;
          }
        }
      }
      if (pl.aura) {
        const on = (pl.isYellow() || !!pl.superOn) && !pl.dead;
        pl.aura.setVisible(on);
        this.updateAuraSound(pl, on, dt);
        pl.aura.x = pl.body.x;
        if (on) {
          const prefix = pl.kind === "tails" ? "darkTails" : pl.animPrefix;
          const custom = pl.formLabel && this.anims.exists(`${prefix}:aura`);
          const auraKey = custom ? `${prefix}:${pl.auraSurging ? "auraSurge" : "aura"}` : "aura:loop";
          if (this.anims.exists(auraKey)) pl.aura.play(auraKey, true);
          pl.aura.y = custom ? pl.body.y : pl.body.y - pl.auraLift;
          pl.aura.setOrigin(0.5, custom ? 1 : 0.5);
          pl.aura.setBlendMode(custom ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD);
          const pulse = 1 + 0.12 * Math.sin(this.time.now / 90);
          pl.aura.setScale((custom ? 1 : 1.25) * pulse).setAlpha(custom ? 0.68 : 0.85);
          // Red Sonic: the same aura, tinted red.
          if (pl.redOn) pl.aura.setTint(0xff3a2a);
          else if (pl.aura.isTinted) pl.aura.clearTint();
          if (Math.random() < dt * 14) {
            this.spawnFx("spark", pl.body.x + (Math.random() - 0.5) * 26,
              pl.body.y - pl.auraLift + 10 - Math.random() * 30, 1, custom ? pl.auraColor : pl.redOn ? 0xff5a40 : 0xfff27a);
          }
        }
      }
      if (pl.ssAura) this.updateSuperAura(pl, dt);
      if (pl.tag) {
        pl.tag.setVisible(!pl.dead);
        pl.tag.x = Math.round(pl.body.x);
        pl.tag.y = Math.round(pl.body.y - 34);
      }
    }

    for (const ring of this.rings.update(dt, this.players)) {
      this.takeRing(ring);
    }
    this.powerups.update(dt);
    const broken = this.powerups.tryBreak(this.players);
    if (broken && !this.run.got.monitors[broken.item.id]) {
      this.run.got.monitors[broken.item.id] = true;
      const label = this.powerups.apply(broken.item, broken.player, { run: this.run, audio: this.audio, save: this.save });
      this.toast(label);
      this.audio.spring();
      this.checkRings();
    }

    if (this.mode === "play") {
      const enemyHits = this.enemies.update(dt, this.players);
      this.hitWithKameCharge();
      for (const hit of enemyHits) {
        if (hit.enemy && !hit.enemy.alive) continue;
        const pl = hit.player || this.player;
        if (hit.projectile) pl.damage(hit.projectile.damage || "normal", this.ctx(pl));
        else if (pl.attacking) this.defeatEnemy(hit.enemy, !pl.body.grounded, pl);
        else pl.damage("normal", this.ctx(pl));
      }
      if (this.boss && !this.boss.dead) {
        const ev = this.boss.update(dt, this.players);
        for (const h of ev.hurtPlayers) h.player.damage(h.kind, this.ctx(h.player));
        if (ev.hit) this.onBossHit(ev.hitPlayer || this.player);
      } else if (this.boss?.dead) this.boss.update(dt, this.players);
      this.handleLevelEvents(this.levelMgr.update(dt, this.players));
      this.trapPlayer();
    }

    const aliveBodies = this.players.filter((p) => !p.dead).map((p) => p.body);
    const leadBody = aliveBodies[0] || this.player.body;
    if (this.level.cameraLock && !this.boss?.dead && !this.bossLocked && this.players.some((p) => !p.dead && p.body.x > this.level.cameraLock.trigger)) {
      this.bossLocked = true;
      this.cam.lock = this.level.cameraLock;
      this.toast("DR. EGGMAN !");
      this.audio.startMusic("boss");
    }
    // The camera holds still during the Super Sonic attack, so it stays centred on the screen.
    if (!this.players.some((p) => p.storm || p.ultimate)) {
      this.cam.update(dt, aliveBodies.length ? aliveBodies : [leadBody], inputs[0]);
    }
    this.bgs.forEach((s) => {
      s.tilePositionX = this.cameras.main.scrollX * (s.parallax || 0.1);
    });
    this.updateQuakeFx(dt);
    this.updatePunchBolts(dt);
    this.updateKameCharge();
    this.updateKameShots(dt);
    this.updateUltimate(dt);
    this.updateFx(dt);
    if (this.noticeT > 0) this.noticeT -= dt;
    this.hud.draw(this);
  }

  handleLevelEvents(events) {
    for (const ev of events) {
      const pl = ev.player || this.player;
      if (ev.type === "spring" || ev.type === "bumper" || ev.type === "boost") this.audio.spring();
      else if (ev.type === "hurt") pl.damage(ev.kind || "spike", this.ctx(pl));
      else if (ev.type === "bubble") pl.refillAir();
      else if (ev.type === "checkpoint") {
        this.run.checkpoint = { x: ev.x, y: ev.y, id: ev.id };
        this.audio.checkpoint();
        this.toast("POINT DE CONTRÔLE");
      } else if (ev.type === "secret") {
        if (this.save.foundSecret(ev.id)) {
          this.scores.add(SCORE.secret);
          this.toast("PASSAGE SECRET");
          this.checkSecrets();
        }
      } else if (ev.type === "giant" && this.specialGrace <= 0 && this.mode === "play") {
        this.mode = "leaving";
        this.enterSpecial();
      } else if (ev.type === "goal" && this.mode === "play") {
        this.beginClear();
      }
    }
  }

  trapPlayer() {
    for (const pl of this.players) {
      const b = pl.body;
      if (b.x < 16) b.x = 16;
      if (this.bossLocked && this.level.cameraLock && !pl.dead) {
        const minX = this.level.cameraLock.x + 28;
        const maxX = this.level.cameraLock.x + this.level.cameraLock.w - 40;
        if (b.x < minX) { b.x = minX; b.vx = Math.max(0, b.vx); b.gsp = Math.max(0, b.gsp); }
        if (b.x > maxX) { b.x = maxX; b.vx = Math.min(0, b.vx); b.gsp = Math.min(0, b.gsp); }
      }
      if (b.y > this.level.height - 6 && this.mode === "play" && !pl.dead) {
        if (this.isSpecial) this.endSpecial(false);
        else pl.damage("pit", this.ctx(pl));
      }
    }
  }

  takeRing(ring) {
    const loose = ring.loose;
    this.spawnFx("ring", ring.x, ring.y, 5, 0xffe14a);
    this.rings.take(ring);
    this.audio.ring();
    if (loose) {
      this.run.rings += 1;
      return;
    }
    if (this.isSpecial) {
      this.specialRings += 1;
      this.run.rings += 1;
      return;
    }
    if (ring.id) this.run.got.rings[ring.id] = true;
    const life = this.scores.collectFresh();
    this.save.addFreshRings(this.run.character, 1);
    this.checkRings();
    if (life) {
      this.audio.life();
      this.toast("VIE");
    }
  }

  defeatEnemy(e, bounce, pl = this.player) {
    if (!e?.alive) return;
    const first = !this.run.got.enemies[e.id];
    this.spawnFx("boom", e.x, e.y - 12, 10, 0xffaa33);
    this.enemies.defeat(e, e.baseY || e.y);
    this.audio.destroy();
    if (first && e.id) {
      this.run.got.enemies[e.id] = true;
      this.scores.add(e.kind?.points || SCORE.enemy);
    }
    if (bounce && pl && !pl.body.grounded) {
      pl.body.vy = -280;
      pl.body.mode = "air";
    }
  }

  checkRings() {
    const n = this.save.data.freshRingsLifetime;
    if (n >= 100 && this.save.achieve("rings100")) this.toast("SUCCÈS  100 ANNEAUX");
    if (n >= 1000 && this.save.achieve("rings1000")) this.toast("SUCCÈS  1000 ANNEAUX");
  }

  checkSecrets() {
    const all = SECRETS.every((id) => this.save.data.secrets[id]);
    if (all && this.save.achieve("secrets")) this.toast("SUCCÈS  SECRETS");
  }

  enterSpecial() {
    if (this.isSpecial) return;
    this.registry.set("resume", {
      run: this.run,
      levelId: this.levelId,
      at: { x: this.player.body.x, y: this.player.body.y },
      save: this.save,
    });
    const run = {
      ...this.run,
      rings: 0,
      time: 0,
      got: { rings: {}, monitors: {}, enemies: {}, secrets: {} },
      checkpoint: null,
    };
    this.scene.start("game", { levelId: "special", run, save: this.save });
  }

  endSpecial(ok) {
    const resume = this.registry.get("resume");
    if (!resume) {
      this.scene.start("menu", { save: this.save });
      return;
    }
    if (ok && this.specialRings >= (this.level.ringsNeeded || 1)) {
      const idx = this.save.grantEmerald();
      if (idx >= 0) {
        resume.run.score += SCORE.emerald;
        this.audio.goal();
      }
      if (this.save.emeralds >= 7) this.save.achieve("emeralds");
    }
    this.registry.remove("resume");
    this.scene.start("game", { levelId: resume.levelId, run: resume.run, save: this.save, at: resume.at });
  }

  beginClear() {
    if (this.isSpecial) {
      if (this.specialRings >= (this.level.ringsNeeded || 1)) this.endSpecial(true);
      else this.toast(`${this.level.ringsNeeded} ANNEAUX`);
      return;
    }
    this.mode = "clear";
    this.clearT = 0;
    this.audio.playJingle("clear");
    for (const pl of this.players) {
      pl.body.control = false;
      pl.body.gsp = 0;
      pl.body.vx = 0;
      pl.setState("victory");
    }
    const secrets = (this.level.secrets || []).filter((s) => this.save.data.secrets[s.id]).length;
    this.tally = this.scores.tally({
      time: this.run.time,
      secrets,
      noDamage: this.run.noDamage,
      timeBonus,
      secretBonus: 500,
      noDamageBonus: SCORE.noDamage,
      ringValue: SCORE.ringEnd,
    });
    this.audio.goal();
    this.save.recordClear({
      levelId: this.levelId,
      character: this.run.character,
      score: this.run.score,
      time: this.run.time,
      noDamage: this.run.noDamage,
      timeAttack: this.run.timeAttack,
    });
    if (!this.run.timeAttack) {
      if (this.levelId === "ghz-1" && this.save.achieve("act1")) this.toast("SUCCÈS");
      const map = { sonic: "asSonic", tails: "asTails", knuckles: "asKnuckles" };
      this.save.achieve(map[this.run.character]);
      if (this.run.noDamage) this.save.achieve("noDamage");
      const playable = ZONES.filter((z) => z.playable);
      const zonesReady = playable.length >= WORLD_COUNT_FOR_CLEAR && playable.every((z) => z.acts.every((a) => this.save.data.cleared[`${z.id}-${a}`]));
      if (zonesReady) this.save.achieve("allWorlds");
    }
  }

  afterDeath() {
    if (this.isSpecial) {
      this.endSpecial(false);
      return;
    }
    this.run.lives -= 1;
    this.run.rings = 0;
    if (this.run.lives <= 0) {
      this.scene.start("gameover", { run: this.run, levelId: this.levelId, save: this.save });
      return;
    }
    this.scene.restart({ levelId: this.levelId, run: this.run, save: this.save });
  }

  resumeWithCharacters() {
    const keys = ["character", "character2", "character3"];
    this.players.forEach((previous, index) => {
      const field = keys[index];
      const id = this.save.data.settings[field];
      if (previous.kind === id) return;
      const next = this.createPlayer(id, previous.body.x, previous.body.y, index, this.players.length > 1);
      next.body.facing = previous.body.facing;
      for (const key of ["iframe", "shield", "invuln", "safe", "speedT", "oxygen", "dead", "respawnT"]) {
        next[key] = previous[key];
      }
      for (const player of this.players) {
        if (player.carriedBy === previous) player.carriedBy = null;
      }
      for (const effect of [...this.kameShots, ...this.punchBolts]) {
        if (effect.who === previous) effect.who = next;
      }
      for (const node of [previous.sprite, previous.tag, previous.aura, previous.ssAura, previous.transformFx, previous.kameGfx]) {
        if (node?.active) node.destroy();
      }
      this.players[index] = next;
      this.run[field] = id;
      const specialReturn = this.registry.get("resume");
      if (this.isSpecial && specialReturn) specialReturn.run[field] = id;
    });
    this.player = this.players[0];
    this.hud.updatePortrait(this);
    this.inputs.forEach((input, index) => input.poll(this.players[index].kind));
    this.mode = "play";
    this.touchToggle();
    this.refreshControlsOverlay();
  }

  nextAct() {
    const order = ACT_ORDER;
    const idx = order.indexOf(this.levelId);
    if (idx >= 0 && idx < order.length - 1 && !this.run.timeAttack) {
      const nextId = order[idx + 1];
      const run = {
        ...this.run,
        rings: 0,
        time: 0,
        freshRings: 0,
        noDamage: true,
        checkpoint: null,
        got: { rings: {}, monitors: {}, enemies: {}, secrets: {} },
      };
      this.scene.start("game", { levelId: nextId, run, save: this.save });
      return;
    }
    this.scene.start("menu", { save: this.save });
  }

  toast(text) {
    this.notice = text;
    this.noticeT = 1.6;
  }
}

class Hud {
  constructor(scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(20);
    this.texts = scene.add.text(8, 4, "", {
      fontFamily: "monospace", fontSize: "10px", color: "#ffe14a", stroke: "#041018", strokeThickness: 2,
    }).setScrollFactor(0).setDepth(21);
    this.toastBanner = scene.add.text(240, 12, "", {
      fontFamily: "monospace", fontSize: "11px", color: "#ffe14a", backgroundColor: "#081c30",
      padding: { x: 6, y: 2 },
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(22).setVisible(false);
    this.center = scene.add.text(240, 120 + VIEW_EXTRA / 2, "", {
      fontFamily: "monospace", fontSize: "12px", color: "#ffffff", align: "center",
      stroke: "#041018", strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(22);
    this.digits = [];
    this.portrait = scene.add.image(10, 44, "hud", "3").setScrollFactor(0).setDepth(21);
    this.updatePortrait(scene);
    this.godBadge = scene.add.text(472, 6, "★ INVINCIBLE", {
      fontFamily: "monospace", fontSize: "10px", color: "#7dff8a", stroke: "#041018", strokeThickness: 2,
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(21).setVisible(false);
    this.lives = scene.add.text(36, 52, "", {
      fontFamily: "monospace", fontSize: "11px", color: "#ffffff", stroke: "#041018", strokeThickness: 2,
    }).setScrollFactor(0).setDepth(21);
    this.bossLabel = scene.add.text(240, 234 + VIEW_EXTRA, "", {
      fontFamily: "monospace", fontSize: "10px", color: "#ffe14a", stroke: "#041018", strokeThickness: 2,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(21).setVisible(false);
    this.makeButtons(scene);
  }

  updatePortrait(scene) {
    const face = { sonic: "3", tails: "4", knuckles: "5", super: "6" };
    this.portrait.setTexture("hud", face[scene.run.character] || "3").setPosition(10, 44).setScale(0.36).setOrigin(0, 0);
    const formSheet = { tails: "darkTails", knuckles: "superKnuckles" }[scene.player.kind];
    if (formSheet && scene.textures.exists(formSheet)) {
      this.portrait.setTexture(formSheet, scene.player.formPortrait)
        .setPosition(21, 64).setOrigin(0.5, 1).setScale(0.72);
    }
  }

  makeButtons(scene) {
    const add = (x, y, label, fn) => {
      const t = scene.add.text(x, y + VIEW_EXTRA / 2, label, {
        fontFamily: "monospace", fontSize: "12px", color: "#ffe14a", backgroundColor: "#10283c",
        padding: { x: 8, y: 4 },
      }).setOrigin(0.5).setScrollFactor(0).setDepth(24).setInteractive({ useHandCursor: true });
      t.on("pointerover", () => t.setBackgroundColor("#254e87"));
      t.on("pointerout", () => t.setBackgroundColor("#10283c"));
      t.on("pointerdown", () => {
        scene.audio.click();
        fn();
      });
      return t.setVisible(false);
    };
    const menu = () => {
      scene.mode = "leaving";
      scene.registry.remove("resume");
      scene.scene.start("menu", { save: scene.save });
    };
    this.clearButtons = [
      add(160, 200, "SUITE", () => scene.nextAct()),
      add(300, 200, "MENU", menu),
    ];
  }

  draw(scene) {
    const run = scene.run;
    const p = scene.player;
    const t = run.time;
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const timeLabel = scene.isSpecial
      ? `TIME  ${Math.max(0, Math.ceil(scene.level.timeLimit - t))}`
      : `TIME  ${m}:${String(s).padStart(2, "0")}`;
    const lines = [
      `SCORE ${String(run.score).padStart(6, "0")}`,
      timeLabel,
      `RINGS ${String(scene.isSpecial ? scene.specialRings : run.rings).padStart(3, "0")}`,
    ];
    if (scene.isSpecial) lines.push(`BUT ${scene.level.ringsNeeded}`);
    this.texts.setText(lines.join("\n"));
    this.godBadge.setVisible(!!scene.godMode);
    this.lives.setText(`x${run.lives}`);
    if (p?.kind === "sonic" && scene.textures.exists("hud")) this.portrait.setFrame(p.superOn ? "6" : "3");
    if (p?.formPortrait && this.portrait.texture.key !== "hud") this.portrait.setFrame(p.formPortrait);

    // Dedicated centered toast banner (never overlaps the lives portrait).
    const statusParts = [];
    if (scene.noticeT > 0 && scene.notice) statusParts.push(scene.notice);
    else if (p?.shield) statusParts.push(p.shield.toUpperCase());
    if (p?.invuln > 0) statusParts.push(`INV ${p.invuln.toFixed(0)}`);
    if (p?.speedT > 0) statusParts.push(`SPD ${p.speedT.toFixed(0)}`);
    if (p?.superOn) {
      const form = p.formLabel || (p.redOn ? "SONIC ROUGE" : `SUPER ${p.kind.toUpperCase()}`);
      if (!scene.noticeT || !scene.notice.startsWith(form)) statusParts.push(form);
    }
    if (statusParts.length) {
      // Below the controls panel when it is shown, at the top otherwise.
      const panel = document.getElementById("controls-bar");
      this.toastBanner.setY(panel && !panel.hidden ? 86 : 12);
      this.toastBanner.setText(statusParts.join(" · ")).setVisible(true);
    } else {
      this.toastBanner.setVisible(false);
    }
    if (this.controlsHint) {
      this.controlsHint.setAlpha(Math.max(0.68, 0.9 - Math.max(0, run.time - 6) * 0.1));
    }

    this.g.clear();
    if (run.character === "sonic" && p?.spinCharge > 0) {
      this.g.fillStyle(0x24143c, 0.8);
      this.g.fillRect(300, 8, 80, 8);
      this.g.fillStyle(0xc060ff, 1);
      this.g.fillRect(300, 8, 80 * p.spinCharge, 8);
    }
    if (run.character === "tails" && p) {
      const ratio = p.flyEnergy / (p.body.flyTime || 8);
      this.g.fillStyle(0x14301c, 0.8);
      this.g.fillRect(300, 20, 80, 8);
      this.g.fillStyle(ratio < 0.25 ? 0xff5555 : 0x55ee77, 1);
      this.g.fillRect(300, 20, 80 * Math.max(0, ratio), 8);
    }
    if (p?.body.inWater && p.oxygen < 20) {
      this.g.fillStyle(0x9ad7ff, 1);
      this.center.setText(`AIR ${Math.ceil(p.oxygen)}`);
    }
    const showBoss = !!(scene.boss && !scene.isSpecial && (scene.bossLocked || (scene.boss.dead && scene.boss.dying < 1.3)));
    this.bossLabel.setVisible(showBoss);
    if (showBoss) {
      // Dr. Eggman's lives: one red block per life left, grey once lost.
      const b = scene.boss;
      const n = b.max;
      const w = 14;
      const gap = 4;
      const total = n * w + (n - 1) * gap;
      const x0 = 240 - total / 2;
      const y = 248 + VIEW_EXTRA;
      this.bossLabel.setText(`DR. EGGMAN  ${Math.max(0, b.hp)}/${n}`);
      this.g.fillStyle(0x041018, 0.75);
      this.g.fillRect(x0 - 6, y - 16, total + 12, 30);
      for (let i = 0; i < n; i++) {
        const x = x0 + i * (w + gap);
        const alive = i < b.hp;
        const blink = alive && i === b.hp - 1 && b.hitT > 0 && Math.floor(b.hitT * 12) % 2;
        this.g.fillStyle(0x000000, 1);
        this.g.fillRect(x - 1, y - 1, w + 2, 10);
        this.g.fillStyle(alive && !blink ? 0xe23b3b : 0x4a4a4a, 1);
        this.g.fillRect(x, y, w, 8);
        if (alive && !blink) {
          this.g.fillStyle(0xff9a9a, 1);
          this.g.fillRect(x + 1, y + 1, w - 2, 2);
        }
      }
    }
    const showClear = scene.mode === "clear" && scene.clearT > 0.7 && scene.tally;
    for (const button of this.clearButtons) button.setVisible(!!showClear);
    if (showClear) {
      const rows = scene.tally.parts.map((part) => `${part.label}  ${part.value}`).join("\n");
      const title = scene.level.boss ? "VICTOIRE ! DR. EGGMAN VAINCU !" : `NIVEAU ${scene.level.act || 1} TERMINÉ !`;
      this.center.setText(`${title}\n${rows}\nTOTAL ${scene.tally.total}`);
    } else if (!(p?.body.inWater && p.oxygen < 20)) this.center.setText("");
  }
}

export { LEVEL_FILES };
