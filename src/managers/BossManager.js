/**
 * Egg Mobile, a small boss for the end of world 1: a swinging wrecking ball and a cabin.
 * The cabin takes a hit from a jump on top, any attack (ball, E, homing), Super Sonic
 * dashing into it, or a teleport straight through it. Only the ball hurts.
 */

export class BossManager {
  constructor(scene, def, hpMul) {
    this.scene = scene;
    this.def = def;
    this.max = Math.max(1, Math.round(def.hp * hpMul));
    this.hp = this.max;
    this.x = def.x;
    this.y = def.y;
    this.t = 0;
    this.hitT = 0;
    this.dead = false;
    this.dying = 0;
    this.ballA = 0;
    this.sprite = scene.add.sprite(def.x, def.y, "boss", "11").setOrigin(0.5, 0.6).setDepth(6);
    this.ball = scene.add.sprite(def.x, def.y + 40, "boss", "7").setOrigin(0.5, 0.5).setDepth(6);
    this.chain = scene.add.graphics().setDepth(5);
    this.flash = 0;
    if (!scene.anims.exists("boss:hover")) {
      scene.anims.create({
        key: "boss:hover",
        frames: ["11", "12", "13", "14"].map((f) => ({ key: "boss", frame: f })),
        frameRate: 8,
        repeat: -1,
      });
      scene.anims.create({
        key: "boss:hurt",
        frames: ["19", "20", "21"].map((f) => ({ key: "boss", frame: f })),
        frameRate: 10,
        repeat: 0,
      });
      scene.anims.create({
        key: "boss:boom",
        frames: ["25", "26", "27", "28"].map((f) => ({ key: "boss", frame: f })),
        frameRate: 10,
        repeat: 0,
      });
    }
    this.sprite.play("boss:hover");
  }

  get ballPos() {
    return {
      x: this.x + Math.sin(this.ballA) * 78,
      y: this.y + Math.cos(this.ballA) * 54 + 10,
    };
  }

  get vulnerable() {
    return this.hitT <= 0 && !this.dead;
  }

  /** Homing target: same shape as a robot (x, y at the feet, alive). */
  get target() {
    if (!this.targetProxy) {
      const boss = this;
      // Live getters: the homing attack follows the cabin as it moves.
      this.targetProxy = {
        isBoss: true,
        get x() { return boss.x; },
        get y() { return boss.y + 12; },
        get alive() { return !boss.dead && boss.vulnerable; },
      };
    }
    return this.targetProxy;
  }

  /** Distance from a point to the cabin's centre. */
  distTo(x, y) {
    return Math.hypot(this.x - x, this.y - y);
  }

  /** Takes one life off. Returns true if the hit counted (not during the blink after a hit). */
  damage() {
    if (!this.vulnerable) return false;
    this.hp -= 1;
    this.hitT = 0.7;
    this.flash = 0.25;
    if (this.hp <= 0) {
      this.dead = true;
      this.sprite.play("boss:boom");
      this.ball.setVisible(false);
      this.chain.clear();
      return true;
    }
    this.sprite.play("boss:hurt");
    this.sprite.once("animationcomplete", () => {
      if (!this.dead) this.sprite.play("boss:hover");
    });
    return true;
  }

  update(dt, players) {
    if (this.dead) {
      this.dying += dt;
      return { done: this.dying > 1.3 };
    }
    // A later boss (act 6) sets `speed` above 1: it swings and sweeps the arena faster.
    this.t += dt * (this.def.speed || 1);
    if (this.hitT > 0) this.hitT -= dt;
    const span = this.def.right - this.def.left;
    this.x = this.def.left + (Math.sin(this.t * 0.5) * 0.5 + 0.5) * span;
    this.y = this.def.y + Math.sin(this.t * 1.4) * 12;
    this.ballA = Math.sin(this.t * 1.1) * 1.0;
    this.sprite.x = this.x;
    this.sprite.y = this.y;
    this.sprite.setFlipX(Math.cos(this.t * 0.5) > 0);
    const ball = this.ballPos;
    this.ball.x = ball.x;
    this.ball.y = ball.y;
    this.chain.clear();
    this.chain.lineStyle(2, 0xdddddd, 1);
    this.chain.beginPath();
    this.chain.moveTo(this.x, this.y + 6);
    this.chain.lineTo(ball.x, ball.y);
    this.chain.strokePath();
    if (this.flash > 0) {
      this.flash -= dt;
      this.sprite.setTint(this.flash > 0 ? 0xff8888 : 0xffffff);
    } else this.sprite.clearTint();

    const list = (Array.isArray(players) ? players : [players]).filter((p) => p && !p.dead);
    const events = { hit: false, hitPlayer: null, hurtPlayers: [] };
    for (const player of list) {
      const b = player.body;
      const pcx = b.x;
      const pcy = b.y - b.h * 0.45;
      if (this.hitT <= 0 && Math.hypot(ball.x - pcx, ball.y - pcy) < 22) {
        events.hurtPlayers.push({ player, kind: "normal" });
      }
      if (events.hit || !this.vulnerable || player.hurtLock > 0) continue;
      // Cabin contact: a jump landing on top always counts; from the side you need an attack
      // (ball, roll, Super Sonic, invincibility...).
      const near = Math.abs(this.x - pcx) < 34 && Math.abs(this.y - pcy) < 30;
      const stomp = near && b.vy > 0 && pcy < this.y;
      if (near && (stomp || player.attacking) && this.damage()) {
        events.hit = true;
        events.hitPlayer = player;
        events.stomp = stomp;
      }
    }
    return events;
  }
}
