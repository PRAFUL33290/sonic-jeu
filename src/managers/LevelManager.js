import { CollisionManager } from "./CollisionManager.js";
import { carveCollider } from "../physics/crater.js";

const SPRING = { red: 780, yellow: 560, side: 460 };

export class LevelManager {
  static craterSerial = 0;
  constructor(scene, level, manifest, difficulty) {
    this.scene = scene;
    this.level = level;
    this.difficulty = difficulty;
    this.world = new CollisionManager();
    this.terrain = [];
    this.loops = level.loops || [];
    this.secretFired = new Set();
    this.cpFired = new Set();
    this.goalFired = false;
    this.sprites = [];
    this.ensureAnims();
    this.buildTiles(manifest);
    this.buildExtras();
    this.buildWater();
    this.world.addBox(-30, 0, 30, level.height, "metal");
    /** Canvas textures made for carved tiles: freed when the level closes. */
    this.craterTextures = [];
    scene.events?.once("shutdown", () => {
      for (const key of this.craterTextures) if (scene.textures.exists(key)) scene.textures.remove(key);
      this.craterTextures = [];
    });
  }

  ensureAnims() {
    const scene = this.scene;
    const make = (key, sheet, frames, fps) => {
      if (scene.anims.exists(key)) return;
      const ok = frames.filter((i) => scene.textures.get(sheet).has(String(i)));
      if (!ok.length) return;
      scene.anims.create({
        key,
        frames: ok.map((i) => ({ key: sheet, frame: String(i) })),
        frameRate: fps,
        repeat: -1,
      });
    };
    make("objects:giant", "objects", [10, 11, 12, 13], 10);
    make("objects:springR", "objects", [14, 15, 16], 16);
    make("objects:springY", "objects", [17, 18, 19], 14);
    make("objects:springS", "objects", [20, 21, 22], 14);
    make("objects:check", "objects", [26, 27, 28], 8);
    make("objects:boost", "objects", [57, 58, 59], 14);
    make("objects:bumper", "objects", [67, 68, 69, 70], 12);
  }

  ensureSoilTexture() {
    if (this.scene.textures.exists("ghz-soil")) return;
    const canvasTex = this.scene.textures.createCanvas("ghz-soil", 16, 16);
    const ctx = canvasTex.getContext();
    // Classic Green Hill checkered earth pattern (two 8x8 checks)
    const drawCell = (x, y, light) => {
      ctx.fillStyle = light ? "#c46b20" : "#7c370e";
      ctx.fillRect(x, y, 8, 8);
      ctx.fillStyle = light ? "#dc8634" : "#964615";
      ctx.fillRect(x, y, 8, 1);
      ctx.fillRect(x, y, 1, 8);
      ctx.fillStyle = light ? "#9e4f12" : "#5a2407";
      ctx.fillRect(x, y + 7, 8, 1);
      ctx.fillRect(x + 7, y, 1, 8);
    };
    drawCell(0, 0, true);
    drawCell(8, 0, false);
    drawCell(0, 8, false);
    drawCell(8, 8, true);
    canvasTex.refresh();
  }

  buildTiles(manifest) {
    this.ensureSoilTexture();
    const frames = manifest.sheets.ghz.frames;
    const cols = manifest.sheets.ghz.collision;
    for (const t of this.level.tiles) {
      const frame = frames[t.i];
      const col = cols[t.i];
      if (!frame || !col) continue;
      const img = this.scene.add.image(t.x, t.y, "ghz", String(t.i)).setOrigin(0, 0).setDepth(col.kind === "decor" ? 1 : 2);
      if (t.scale) img.setScale(t.scale);
      if (col.kind !== "decor") {
        const collider = this.world.addTile(col, frame, t.x, t.y);
        if (col.kind === "solid" && !t.scale) {
          this.terrain.push({ collider, image: img, soil: null });
        }
      }
    }
    // Fill checkered Green Hill earth under every bottom-most ground/slope tile down to the bottom of the screen.
    const bottomY = this.level.height + 160;
    for (const tile of this.terrain) {
      const s = tile.collider;
      const cx = s.x + s.w * 0.5;
      const hasLower = this.terrain.some(({ collider: o }) =>
        o !== s && cx >= o.x - 4 && cx <= o.x + o.w + 4 && o.y > s.y + 32);
      if (hasLower) continue;
      const fillTop = s.y + s.h - 4;
      const fillH = Math.max(0, bottomY - fillTop);
      if (fillH <= 0) continue;
      const fill = this.scene.add.tileSprite(s.x, fillTop, s.w + 2, fillH, "ghz-soil").setOrigin(0, 0).setDepth(1.5);
      fill.tilePositionX = s.x;
      fill.tilePositionY = fillTop;
      tile.soil = fill;
      // The painted soil counts as earth for craters: they keep a floor instead of a bottomless pit.
      tile.floorDepth = Math.round(fillTop + fillH - s.y) - 1;
    }
  }

  /** Find destructible ground below the blast, even if a platform masks it. */
  terrainBelow(x, y, reach) {
    let nearest = null;
    let distance = Infinity;
    for (const { collider } of this.terrain) {
      if (!collider.alive || collider.x > x + reach || collider.x + collider.w < x - reach ||
          collider.y + collider.h < y) continue;
      for (let col = 0; col < collider.w; col++) {
        const px = collider.x + col;
        const surface = collider.top[col];
        const py = collider.y + surface;
        if (surface < 0 || py < y || Math.abs(px - x) > reach) continue;
        const delta = (px - x) ** 2 + (py - y) ** 2;
        if (delta >= distance) continue;
        distance = delta;
        nearest = { x: px, y: py };
      }
    }
    return nearest;
  }

  /**
   * Dig a round crater: only the earth inside the blast circle goes away, both its collision
   * (column by column) and its pixels (erased from the tile and the soil under it).
   * Returns one point per tile that lost earth (for dust and debris).
   */
  craterAt(x, y, radius) {
    const broken = [];
    for (const tile of this.terrain) {
      const { collider } = tile;
      if (!collider.alive) continue;
      const carved = carveCollider(collider, x, y, radius, tile.floorDepth ?? null);
      if (!carved.length) continue;
      this.eraseCircle(tile, "image", x, y, radius);
      if (tile.soil) this.eraseCircle(tile, "soil", x, y, radius);
      broken.push(carved[carved.length >> 1]);
    }
    return broken;
  }

  /**
   * Erase a circle of pixels from a tile picture or its soil fill. The first time, the picture
   * gets its own canvas (the tile sheet is shared by every tile), then the circle is cut out
   * and a thin dark rim is painted along its edge.
   */
  eraseCircle(tile, part, x, y, radius) {
    const obj = tile[part];
    if (!obj) return;
    const key = `${part}Canvas`;
    if (!tile[key]) {
      const w = Math.max(1, Math.round(obj.width));
      const h = Math.max(1, Math.round(obj.height));
      const texKey = `crater-${part}-${++LevelManager.craterSerial}`;
      const tex = this.scene.textures.createCanvas(texKey, w, h);
      this.craterTextures.push(texKey);
      const ctx = tex.getContext();
      if (part === "image") {
        const f = obj.frame;
        ctx.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, w, h);
      } else {
        const soilSrc = this.scene.textures.get("ghz-soil").getSourceImage();
        const pattern = ctx.createPattern(soilSrc, "repeat");
        ctx.save();
        ctx.translate(-(obj.tilePositionX % 16), -(obj.tilePositionY % 16));
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w + 16, h + 16);
        ctx.restore();
      }
      const img = this.scene.add.image(obj.x, obj.y, texKey).setOrigin(0, 0).setDepth(obj.depth);
      obj.destroy();
      tile[part] = img;
      tile[key] = tex;
    }
    const tex = tile[key];
    const img = tile[part];
    const ctx = tex.getContext();
    const lx = x - img.x;
    const ly = y - img.y;
    ctx.save();
    // A dark rim just outside the hole, drawn only over existing earth.
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(60, 30, 12, 0.85)";
    ctx.beginPath();
    ctx.arc(lx, ly, radius + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(lx, ly, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    tex.refresh();
  }

  image(x, y, sheet, frame, originY = 1) {
    const s = this.scene.add.sprite(x, y, sheet, String(frame)).setOrigin(0.5, originY).setDepth(3);
    this.sprites.push(s);
    return s;
  }

  buildExtras() {
    const L = this.level;
    this.springs = (L.springs || []).map((s) => {
      const red = s.power === "red";
      const side = s.dir === "left" || s.dir === "right";
      const sp = this.image(s.x, s.y, "objects", side ? 20 : red ? 14 : 17);
      if (side) sp.setFlipX(s.dir === "left");
      return { ...s, sprite: sp };
    });
    this.spikes = (L.spikes || []).map((s) => ({
      ...s,
      sprite: this.image(s.x, s.y, "objects", 43),
    }));
    this.boosters = (L.boosters || []).map((s) => {
      const sp = this.image(s.x, s.y, "objects", 57);
      sp.play("objects:boost");
      sp.setFlipX(s.dir < 0);
      return { ...s, sprite: sp };
    });
    this.bumpers = (L.bumpers || []).map((s) => {
      const sp = this.image(s.x, s.y, "objects", 67, 0.5);
      sp.play("objects:bumper");
      return { ...s, sprite: sp };
    });
    this.checkpoints = (L.checkpoints || []).map((s) => {
      const sp = this.image(s.x, s.y, "objects", 26);
      return { ...s, sprite: sp, on: false };
    });
    this.giants = (L.giantRings || []).map((s) => {
      const sp = this.image(s.x, s.y, "objects", 10, 0.5);
      sp.play("objects:giant");
      sp.setScale(1.3);
      return { ...s, sprite: sp };
    });
    this.goal = null;
    if (L.goal) {
      const sp = this.image(L.goal.x, L.goal.y, "objects", 26);
      this.goal = { ...L.goal, sprite: sp };
    }
    this.bubbles = (L.bubbles || []).map((s) => ({
      ...s,
      sprite: this.scene.add.circle(s.x, s.y, 4, 0xd8f4ff, 0.85).setDepth(4),
      base: s.y,
      t: Math.random() * 3,
    }));
    this.breakables = (L.breakables || []).map((s) => {
      const box = this.world.addBox(s.x, s.y, s.w, s.h, "break");
      const sp = this.scene.add.sprite(s.x + s.w / 2, s.y + s.h, "objects", "63").setOrigin(0.5, 1).setDepth(3);
      return { ...s, box, sprite: sp };
    });
    this.platforms = (L.platforms || []).map((p) => {
      const box = this.world.addBox(p.x, p.y, p.w, p.h, "platform");
      box.baseX = p.x;
      box.baseY = p.y;
      box.t = 0;
      box.def = p;
      const sp = this.scene.add.tileSprite(p.x, p.y, p.w, p.h, "objects", "32").setOrigin(0, 0).setDepth(3);
      return { box, sprite: sp };
    });
  }

  buildWater() {
    this.waterGfx = this.scene.add.graphics().setDepth(7);
    this.waterGfx.fillStyle(0x1a6ed8, 0.38);
    for (const w of this.level.waters || []) {
      this.waterGfx.fillRect(w.x, w.y, w.w, w.h);
    }
  }

  inWater(body) {
    const x = body.x;
    const y = body.y - 8;
    return (this.level.waters || []).some((w) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h);
  }

  checkpointOk(cp) {
    if (this.difficulty === "hard" && cp.tier !== "all") return false;
    if (this.difficulty !== "easy" && cp.tier === "easy") return false;
    return true;
  }

  update(dt, players) {
    const list = Array.isArray(players) ? players : [players];
    const alivePlayers = list.filter((p) => p && !p.dead);
    const events = [];
    for (const p of this.platforms) {
      const box = p.box;
      const def = box.def;
      box.t += dt;
      let nx = box.baseX;
      let ny = box.baseY;
      if (!box.alive && def.kind === "fragile") {
        box.vy = (box.vy || 0) + 900 * dt;
        box.y += box.vy * dt;
        p.sprite.y = box.y;
        p.sprite.alpha = Math.max(0, 1 - (box.vy || 0) / 400);
        continue;
      }
      if (def.kind === "move") {
        const phase = Math.sin((box.t / (def.period || 3)) * Math.PI * 2) * (def.amp || 40);
        if (def.axis === "y") ny = box.baseY + phase;
        else nx = box.baseX + phase;
      }
      if (def.kind === "fragile" && alivePlayers.some((pl) => pl.body.rider === box)) {
        box.warn = (box.warn || 0) + dt;
        p.sprite.setTint(0xffaa66);
        if (box.warn > 0.5) box.alive = false;
      }
      box.dx = nx - box.x;
      box.dy = ny - box.y;
      box.x = nx;
      box.y = ny;
      p.sprite.x = nx;
      p.sprite.y = ny;
    }
    for (const bub of this.bubbles) {
      bub.t += dt;
      bub.sprite.y = bub.base - ((bub.t * 28) % 80);
      for (const pl of alivePlayers) {
        const b = pl.body;
        if (Math.hypot(bub.sprite.x - b.x, bub.sprite.y - (b.y - 10)) < 14) {
          events.push({ type: "bubble", player: pl });
          bub.t = 0;
          break;
        }
      }
    }
    for (const pl of alivePlayers) {
      const b = pl.body;
      const near = (x, y, rx, ry) => Math.abs(b.x - x) < rx && Math.abs(b.y - y) < ry;
      for (const s of this.springs) {
        if (near(s.x, s.y, 28, 24)) {
          if (s.dir === "up") {
            b.vy = -(s.power === "red" ? SPRING.red : SPRING.yellow);
            b.grounded = false;
            b.mode = "air";
            b.rolling = true;
            events.push({ type: "spring", player: pl });
          } else if (s.dir === "left" || s.dir === "right") {
            const dir = s.dir === "left" ? -1 : 1;
            b.gsp = dir * SPRING.side;
            b.vx = b.gsp;
            b.grounded = true;
            events.push({ type: "spring", player: pl });
          }
        }
      }
      for (const s of this.spikes) {
        if (near(s.x, s.y - 6, 12, 16)) events.push({ type: "hurt", kind: "spike", player: pl });
      }
      for (const s of this.boosters) {
        if (near(s.x, s.y, 18, 20)) {
          b.gsp = (s.dir || 1) * s.speed;
          b.vx = b.gsp;
          b.rolling = true;
          events.push({ type: "boost", player: pl });
        }
      }
      for (const s of this.bumpers) {
        const dx = b.x - s.x;
        const dy = (b.y - 14) - s.y;
        if (Math.hypot(dx, dy) < 22) {
          const d = Math.hypot(dx, dy) || 1;
          const sp = Math.max(280, Math.hypot(b.vx, b.vy));
          b.vx = (dx / d) * sp;
          b.vy = (dy / d) * sp;
          b.gsp = b.vx;
          b.grounded = false;
          b.mode = "air";
          events.push({ type: "bumper", player: pl });
        }
      }
      for (const cp of this.checkpoints) {
        if (cp.on || !this.checkpointOk(cp)) continue;
        if (near(cp.x, cp.y, 16, 28)) {
          cp.on = true;
          cp.sprite.setFrame("28");
          events.push({ type: "checkpoint", x: cp.x, y: cp.y, id: cp.id, player: pl });
        }
      }
      for (const secret of this.level.secrets || []) {
        if (this.secretFired.has(secret.id)) continue;
        if (b.x > secret.x && b.x < secret.x + secret.w && b.y > secret.y && b.y < secret.y + secret.h) {
          this.secretFired.add(secret.id);
          events.push({ type: "secret", id: secret.id, player: pl });
        }
      }
      for (const g of this.giants) {
        if (Math.hypot(g.x - b.x, g.y - (b.y - 16)) < 28) events.push({ type: "giant", id: g.id, player: pl });
      }
      if (this.goal && !this.goalFired && near(this.goal.x, this.goal.y, 20, 30)) {
        if (!this.goal.afterBoss || this.bossDead) {
          this.goalFired = true;
          this.goal.sprite.setFrame("28");
          events.push({ type: "goal", player: pl });
        }
      }
    }
    return events;
  }

  /** Every breakable rock whose centre is within `radius` of (x, y) (Knuckles' quake). */
  breakNear(x, y, radius) {
    const hit = [];
    for (const br of this.breakables) {
      if (!br.box.alive) continue;
      const cx = br.x + br.w / 2;
      const cy = br.y + br.h / 2;
      if (Math.hypot(x - cx, y - cy) < radius + Math.max(br.w, br.h) / 2) {
        br.box.alive = false;
        br.sprite.destroy();
        hit.push(br);
      }
    }
    return hit;
  }

  breakAt(body) {
    const hit = [];
    const x0 = body.x + body.facing * 20;
    const y0 = body.y - 16;
    for (const br of this.breakables) {
      if (!br.box.alive) continue;
      const cx = br.x + br.w / 2;
      const cy = br.y + br.h / 2;
      if (Math.abs(x0 - cx) < br.w / 2 + 16 && Math.abs(y0 - cy) < br.h / 2 + 12) {
        br.box.alive = false;
        br.sprite.destroy();
        hit.push(br);
      }
    }
    return hit;
  }
}
