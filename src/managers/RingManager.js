const RING_FRAMES = [0, 1, 2, 3, 4, 5, 6, 7];

export class RingManager {
  constructor(scene, defs) {
    this.scene = scene;
    this.ensureAnim();
    this.rings = defs.map((d) => this.make(d.x, d.y, d.id, false));
    this.loose = [];
  }

  ensureAnim() {
    if (this.scene.anims.exists("objects:ring")) return;
    this.scene.anims.create({
      key: "objects:ring",
      frames: RING_FRAMES.map((i) => ({ key: "objects", frame: String(i) })),
      frameRate: 12,
      repeat: -1,
    });
  }

  make(x, y, id, loose) {
    const s = this.scene.add.sprite(x, y, "objects", "0").setScale(0.65).setDepth(4);
    s.play("objects:ring");
    return { id, x, y, sprite: s, loose, vx: 0, vy: 0, age: 0, bounces: 0, take: !loose };
  }

  update(dt, players) {
    const list = (Array.isArray(players) ? players : [players]).filter((p) => p && !p.dead);
    const picked = [];
    for (const ring of this.rings) {
      if (!ring.sprite.active) continue;
      for (const pl of list) {
        const px = pl.body.x;
        const py = pl.body.y - 16;
        if (Math.hypot(ring.x - px, ring.y - py) < 18) {
          picked.push(ring);
          break;
        }
      }
    }
    for (const ring of this.loose) {
      ring.age += dt;
      ring.vy += 900 * dt;
      ring.x += ring.vx * dt;
      ring.y += ring.vy * dt;
      if (ring.vy > 0 && ring.y > ring.floor) {
        ring.y = ring.floor;
        ring.vy *= -0.55;
        ring.vx *= 0.8;
        ring.bounces += 1;
        if (ring.bounces > 4) ring.vy = 0;
      }
      ring.sprite.x = ring.x;
      ring.sprite.y = ring.y;
      if (ring.age > 0.25) {
        for (const pl of list) {
          if (pl.shield !== "electric") continue;
          const dx = pl.body.x - ring.x;
          const dy = (pl.body.y - 16) - ring.y;
          const d = Math.hypot(dx, dy);
          if (d < 72 && d > 1) {
            ring.vx += (dx / d) * 500 * dt;
            ring.vy += (dy / d) * 500 * dt;
          }
        }
      }
      if (ring.age > 0.35) {
        for (const pl of list) {
          if (Math.hypot(ring.x - pl.body.x, ring.y - (pl.body.y - 16)) < 16) {
            picked.push(ring);
            break;
          }
        }
      }
      if (ring.age > 7.2) ring.sprite.setVisible(Math.floor(ring.age * 12) % 2 === 0);
      if (ring.age > 8) {
        ring.sprite.destroy();
        ring.dead = true;
      }
    }
    this.loose = this.loose.filter((r) => !r.dead);
    return picked;
  }

  take(ring) {
    ring.sprite.destroy();
    if (ring.loose) this.loose = this.loose.filter((r) => r !== ring);
    else this.rings = this.rings.filter((r) => r !== ring);
  }

  scatter(x, y, count, floor) {
    const n = Math.min(32, count);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI - Math.PI / 2;
      const ring = this.make(x, y - 10, null, true);
      ring.vx = Math.cos(a) * (80 + (i % 5) * 30);
      ring.vy = -Math.abs(Math.sin(a)) * 220 - 80;
      ring.floor = floor;
      ring.take = false;
      this.loose.push(ring);
    }
  }
}
