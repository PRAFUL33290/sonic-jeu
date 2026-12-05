const ANIMALS = [6, 20, 32, 39, 72, 80];

const KIND = {
  crab: { frames: [0, 1, 4], shoot: [2, 3], points: 100, w: 22, h: 16 },
  buzz: { frames: [7, 8, 10], shoot: [9], points: 200, w: 20, h: 18 },
  motobug: { frames: [27, 28, 29, 30], points: 100, w: 24, h: 14 },
  chopper: { frames: [21, 22, 23, 24], points: 100, w: 22, h: 14 },
  turret: { frames: [67, 68], points: 200, w: 18, h: 18 },
};

export class EnemyManager {
  constructor(scene, defs, aggro) {
    this.scene = scene;
    this.aggro = aggro;
    this.projectiles = [];
    this.animals = [];
    this.enemies = defs.map((d) => {
      const kind = KIND[d.type] || KIND.motobug;
      const s = scene.add.sprite(d.x, d.y, "badniks", String(kind.frames[0])).setOrigin(0.5, 1).setDepth(5);
      return {
        ...d,
        kind,
        sprite: s,
        alive: true,
        dir: -1,
        vx: 0,
        phase: 0,
        timer: 0,
        frame: 0,
        baseY: d.y,
      };
    });
  }

  nearest(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y - 12 - y);
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  update(dt, players) {
    const list = (Array.isArray(players) ? players : [players]).filter((p) => p && !p.dead);
    const hits = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let target = list[0];
      let bestD = Infinity;
      for (const pl of list) {
        const d = Math.hypot(pl.body.x - e.x, pl.body.y - e.y);
        if (d < bestD) {
          bestD = d;
          target = pl;
        }
      }
      if (target) this.step(e, dt, target);
      e.sprite.x = e.x;
      e.sprite.y = e.y;
      e.sprite.setFlipX(e.dir < 0);
      for (const pl of list) {
        if (this.touches(e, pl)) {
          hits.push({ enemy: e, player: pl });
          break;
        }
      }
    }
    for (const p of this.projectiles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.sprite.x = p.x;
      p.sprite.y = p.y;
      for (const pl of list) {
        const b = pl.body;
        if (p.age < 2.2 && Math.hypot(p.x - b.x, p.y - (b.y - 14)) < 12) {
          p.age = 99;
          hits.push({ projectile: p, player: pl });
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => {
      if (p.age > 2.2) p.sprite.destroy();
      return p.age <= 2.2;
    });
    for (const a of this.animals) {
      a.vy += 700 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.y > a.floor) {
        a.y = a.floor;
        a.vy = -Math.abs(a.vy) * 0.35;
      }
      a.sprite.x = a.x;
      a.sprite.y = a.y;
      a.age += dt;
      if (a.age > 1.4) a.sprite.destroy();
    }
    this.animals = this.animals.filter((a) => a.age <= 1.4);
    return hits;
  }

  step(e, dt, player) {
    const speed = 46 * this.aggro;
    e.timer += dt;
    e.frame = (e.frame + dt * 8) % e.kind.frames.length;
    e.sprite.setFrame(String(e.kind.frames[e.frame | 0]));
    if (e.type === "crab") {
      if (e.phase === 0) {
        e.x += e.dir * speed * dt;
        if (e.x < e.left || e.x > e.right) e.dir *= -1;
        if (e.timer > 2.1 / this.aggro) {
          e.phase = 1;
          e.timer = 0;
        }
      } else {
        e.sprite.setFrame(String(e.kind.shoot[0]));
        if (e.timer > 0.45) {
          this.shoot(e, e.dir * 130, 0, "normal");
          e.phase = 0;
          e.timer = 0;
        }
      }
    } else if (e.type === "buzz") {
      e.y = e.baseY + Math.sin(e.timer * 3) * 10;
      e.x += e.dir * 36 * this.aggro * dt;
      if (e.x < e.left || e.x > e.right) e.dir *= -1;
      const dx = player.body.x - e.x;
      if (Math.abs(dx) < 150 && e.timer > 1.4 / this.aggro) {
        e.dir = Math.sign(dx) || e.dir;
        this.shoot(e, e.dir * 150, 20, "normal");
        e.timer = 0;
        e.baseY += (Math.random() - 0.5) * 30;
      }
    } else if (e.type === "motobug") {
      let v = speed;
      if (Math.abs(player.body.x - e.x) < 110 && Math.abs(player.body.y - e.y) < 30) {
        e.dir = Math.sign(player.body.x - e.x) || e.dir;
        v = 120 * this.aggro;
      }
      e.x += e.dir * v * dt;
      if (e.x < e.left || e.x > e.right) e.dir *= -1;
    } else if (e.type === "chopper") {
      const cycle = (e.timer % 1.6) / 1.6;
      const hop = Math.sin(cycle * Math.PI);
      e.y = e.baseY - hop * 70;
    } else if (e.type === "turret") {
      const dx = player.body.x - e.x;
      const dy = (player.body.y - 16) - (e.y - 10);
      if (Math.hypot(dx, dy) < 190 && e.timer > 1.35 / this.aggro) {
        const d = Math.hypot(dx, dy) || 1;
        this.shoot(e, (dx / d) * 140, (dy / d) * 140, "electric");
        e.timer = 0;
        e.sprite.setFrame("68");
      }
    }
  }

  shoot(e, vx, vy, damage) {
    const s = this.scene.add.circle(e.x, e.y - 12, 3, damage === "electric" ? 0x66ccff : 0xffcc33).setDepth(6);
    this.projectiles.push({ x: e.x, y: e.y - 12, vx, vy, age: 0, sprite: s, damage });
  }

  touches(e, player) {
    const b = player.body;
    const cx = b.x;
    const cy = b.y - b.h * 0.5;
    return Math.abs(e.x - cx) < (e.kind.w + b.w) * 0.45 && Math.abs((e.y - e.kind.h * 0.5) - cy) < (e.kind.h + b.h) * 0.45;
  }

  defeat(e, floor) {
    if (!e.alive) return;
    e.alive = false;
    e.sprite.destroy();
    const frame = ANIMALS[(e.x | 0) % ANIMALS.length];
    const s = this.scene.add.sprite(e.x, e.y, "badniks", String(frame)).setOrigin(0.5, 1).setDepth(5);
    this.animals.push({ sprite: s, x: e.x, y: e.y, vx: 40, vy: -160, floor: floor ?? e.y, age: 0 });
  }
}
