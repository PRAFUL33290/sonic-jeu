import { POWERUP, SUPER, WORLD } from "../gameConfig.js";
import { clamp, stepBody } from "../physics/PhysicsEngine.js";

/** Ball states, and the short poses played going in and out of them (spin sheet). */
const BALL = new Set(["jump", "roll"]);
const BALL_EXIT_TO = new Set(["idle", "walk", "run", "sprint", "land", "brake", "look", "crouch", "balance", "push"]);
const TRANSITION = { spinIn: 0.12, spinOut: 0.1, dashIn: 0.19 };

const GROUND_STATES = new Set(["idle", "walk", "run", "sprint", "crouch", "look", "brake", "land", "balance"]);

export class CharacterController {
  constructor(kind, body, sprite) {
    this.kind = kind;
    this.body = body;
    this.sprite = sprite;
    this.state = "idle";
    this.stateTime = 0;
    this.iframe = 0;
    this.shield = null;
    this.invuln = 0;
    /** Invincible mode (Options or key V): no damage, no death, enemies break on contact. */
    this.god = false;
    this.safe = null;
    /** Seconds after Tails lets go during which a fall returns you to safe ground instead of killing. */
    this.dropSafeT = 0;
    this.speedT = 0;
    this.superOn = false;
    this.oxygen = WORLD.oxygen;
    this.hurtLock = 0;
    this.landT = 0;
    this.dead = false;
    this.carriedBy = null;
    this.carrySlot = 0;
    this.carryCooldown = 0;
    this.animPrefix = kind === "sonic" ? "sonic" : kind;
    /** Short pose between two states: "spinIn", "spinOut" or "dashIn", for transitionT seconds. */
    this.transition = null;
    this.transitionT = 0;
    this.lastBase = "idle";
    this.teleportDirection = 0;
  }

  get attacking() {
    const b = this.body;
    return !!(
      b.rolling || b.mode === "loop" || b.mode === "glide" ||
      this.superOn || this.invuln > 0 || this.god || this.punching || this.powerAttack
    );
  }

  get punching() {
    return false;
  }

  /** True while a special move (Tails' tornado, Knuckles' dive) breaks robots on contact. */
  get powerAttack() {
    return false;
  }

  /**
   * Shared speed, jump and protection bonuses for Tails' and Knuckles' powered forms.
   */
  toggleSuperForm(ctx, name, color, poweredName = `SUPER ${name}`) {
    const b = this.body;
    if (this.superOn) {
      this.superOn = false;
      b.max /= SUPER.maxMul;
      b.accel /= SUPER.accelMul;
      b.jumpV /= SUPER.jumpMul;
      ctx.audio.superOff();
      ctx.fx?.("spark", b.x, b.y - 14, 10, 0x66e8ff);
      ctx.toast?.(`${name} NORMAL`);
      return;
    }
    this.superOn = true;
    b.max *= SUPER.maxMul;
    b.accel *= SUPER.accelMul;
    b.jumpV *= SUPER.jumpMul;
    ctx.fx?.("spark", b.x, b.y - 14, 18, color);
    ctx.toast?.(`${poweredName} !`);
  }

  update(dt, input, ctx) {
    const body = this.body;
    this.stateTime += dt;
    if (this.transitionT > 0) this.transitionT -= dt;
    if (this.iframe > 0) this.iframe -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.dropSafeT > 0 && !this.carriedBy && body.grounded) this.dropSafeT -= dt;
    if (body.grounded && body.mode === "ground" && !this.dead && !body.touchHazard && !body.rider) {
      this.safe = { x: body.x, y: body.y };
    }
    if (this.speedT > 0) {
      this.speedT -= dt;
      body.speedMul = this.speedT > 0 ? POWERUP.speedMul : 1;
    } else body.speedMul = body.speedMul || 1;
    if (this.hurtLock > 0) {
      this.hurtLock -= dt;
      body.control = this.hurtLock <= 0 && !this.dead;
    }
    if (this.landT > 0) this.landT -= dt;
    if (this.carryCooldown > 0) this.carryCooldown -= dt;

    // Co-op Air Lift: carried underneath Tails while Tails flies!
    if (this.carriedBy) {
      const c = this.carriedBy;
      if (this.dead || c.dead) {
        // Tails went down: let go, but a fall into a pit just after does not kill (see dropSafeT).
        this.carriedBy = null;
        this.carryCooldown = 0.45;
        this.dropSafeT = 2.5;
        body.gravityScale = 1;
      } else if (c.body.grounded) {
        // Tails has landed: set the friend down on the ground beside him, never inside it.
        this.carriedBy = null;
        this.carryCooldown = 0.6;
        body.gravityScale = 1;
        // Dropped from a little above Tails' feet, so a slope beside him cannot swallow the feet.
        body.x = c.body.x + (this.carrySlot ? 18 : -18) * (c.body.facing || 1);
        body.y = c.body.y - 24;
        body.vx = 0;
        body.vy = 0;
        body.gsp = 0;
        body.grounded = false;
        body.mode = "air";
        body.rolling = false;
        this.iframe = Math.max(this.iframe, 0.6);
        this.dropSafeT = 1.5;
      } else if (input.jumpPressed || input.down) {
        this.carriedBy = null;
        this.carryCooldown = 0.6;
        body.gravityScale = 1;
        body.grounded = false;
        body.mode = "air";
        body.rolling = true;
        body.vx = c.body.vx + (input.right ? 120 : input.left ? -120 : 0);
        body.vy = input.down ? 60 : -body.jumpV * 0.68;
        input.jumpPressed = false;
        ctx.audio.jump();
      } else {
        body.x = c.body.x;
        body.y = c.body.y + 26 + (this.carrySlot || 0) * 24;
        this.dropSafeT = 1.5;
        body.vx = c.body.vx;
        body.vy = c.body.vy;
        body.gsp = c.body.vx;
        body.grounded = false;
        body.mode = "air";
        body.rolling = false;
        body.facing = c.body.facing;
        this.setState("jump");
        this.syncSprite();
        return;
      }
    }

    const wasGrounded = body.grounded;
    this.applyHeight();
    this.before(dt, input, ctx);
    const jumped = stepBody(body, dt, ctx.world, input, this.dead ? [] : ctx.loops || []);
    if (jumped || (wasGrounded && !body.grounded && body.vy < -150)) {
      ctx.audio.jump();
      if (wasGrounded) ctx.fx?.("dust", body.x, body.y, 5);
    } else if (!wasGrounded && body.grounded) {
      this.landT = 0.08;
      ctx.fx?.("dust", body.x, body.y, 4);
    }
    if (body.rider && body.rider.alive !== false) {
      body.x += body.rider.dx || 0;
      body.y += body.rider.dy || 0;
    }
    this.after(dt, input, ctx);
    this.syncWater(dt, ctx);
    if (body.touchHazard && !this.dead) this.damage(body.touchHazard, ctx);
    if (body.crushed && !this.dead) this.damage("crush", ctx);
    this.face(input);
    const next = this.withTransition(this.pickState(input));
    this.setState(next);
    this.syncSprite();
  }

  /** States that skip the in/out poses (Sonic: homing attack, shock wave). */
  noTransition() {
    return false;
  }

  /**
   * Puts a short pose between two states: preparation -> curl-up before the ball, the exit pose
   * when coming out of it, stance -> charge before Sonic's on-the-spot spin dash.
   */
  withTransition(base) {
    const prev = this.lastBase;
    this.lastBase = base;
    if (this.dead || this.isYellow() || this.hurtLock > 0 || this.noTransition()) {
      this.transition = null;
      return base;
    }
    let start = null;
    if (BALL.has(base) && !BALL.has(prev) && prev !== "spindash") start = "spinIn";
    else if (base === "spindash" && prev !== "spindash") start = "dashIn";
    else if (BALL_EXIT_TO.has(base) && (BALL.has(prev) || prev === "spindash") && this.body.grounded) start = "spinOut";
    if (start && this.sprite?.scene.anims.exists(`${this.animPrefix}:${start}`)) {
      this.transition = start;
      this.transitionT = TRANSITION[start];
    }
    if (this.transition && this.transitionT > 0) {
      // A transition only stands in for the state it leads to.
      const t = this.transition;
      const leadsTo = t === "spinIn" ? BALL.has(base) : t === "dashIn" ? base === "spindash" : !BALL.has(base);
      if (leadsTo) return t;
    }
    this.transition = null;
    return base;
  }

  /** Warp on the input frame, even if a previous arrival animation is still playing. */
  tryTeleport(input, ctx) {
    const b = this.body;
    const dx = Number(!!input.right) - Number(!!input.left);
    const dy = Number(!!input.down) - Number(!!input.up);
    const direction = input.teleport ? dx + dy * 3 : 0;
    const requested = direction && (direction !== this.teleportDirection || input.teleportPressed);
    this.teleportDirection = direction;
    if (!requested || this.dead || this.carriedBy || b.mode === "loop" || this.hurtLock > 0) return false;

    input.left = input.right = input.up = input.down = false;
    if (dy < 0) input.jump = input.jumpPressed = false;
    const spot = this.teleportSpot(dx, dy, ctx);
    if (!spot) return false;

    const origin = { x: b.x, y: b.y };
    b.rolling = b.crouchLock = false;
    b.h = 30;
    b.x = spot.x;
    b.y = spot.y;
    b.vx = b.vy = b.gsp = 0;
    b.angle = b.spriteAngle = 0;
    b.jumpBuf = b.coyoteT = b.jumpWindow = 0;
    b.grounded = spot.grounded;
    b.mode = b.grounded ? "ground" : "air";
    b.rider = null;
    b.gravityScale = 1;
    if (dx) b.facing = dx;
    this.iframe = Math.max(this.iframe, 0.25);
    ctx.audio.teleport();
    ctx.teleportFx?.(this, origin, spot);

    this.playAction("tpIn");
    return true;
  }

  /** Sweep along the requested ray, stopping on the near side of the first obstruction. */
  teleportSpot(dx, dy, ctx) {
    const b = this.body;
    return this.sweepSpot({ x: b.x, y: b.y, grounded: b.grounded }, dx, dy, this.teleportDistance, ctx);
  }

  /** Same sweep from any point (`from`), any direction (dx, dy need not be unit) and any distance. */
  sweepSpot(from, dx, dy, dist, ctx) {
    const b = this.body;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.ceil(dist * 2);
    const { minX = 16, maxX = Infinity, h = Infinity } = ctx.bounds || {};
    let support = from.grounded && dy === 0 ? ctx.world.ground(from.x, from.y, 2, 2) : null;
    let last = { x: from.x, y: from.y, grounded: from.grounded };
    for (let i = 1; i <= steps; i++) {
      const reach = dist * i / steps;
      const x = from.x + dx / len * reach;
      if (support) support = ctx.world.ground(x, last.y, 2, 2);
      const y = support?.y ?? (dy === 0 ? last.y : from.y + dy / len * reach);
      if (x < minX || x > maxX || y < 30 || y > h - 6) break;
      if (ctx.world.blocksTeleport(x, y, b.w, last.y, !!support)) break;
      last = { x, y, grounded: !!support };
    }
    return last.x === from.x && last.y === from.y ? null : last;
  }

  playAction(name) {
    const key = `${this.animPrefix}:${name}`;
    if (!this.sprite?.scene.anims.exists(key)) return;
    this.state = name;
    this.stateTime = 0;
    this.sprite.play(key);
    this.sprite.anims.timeScale = 1;
  }

  actionPlaying(name) {
    return this.state === name && this.sprite?.anims.isPlaying &&
      this.sprite.anims.currentAnim?.key === `${this.animPrefix}:${name}`;
  }

  before() {}
  after() {}

  applyHeight() {
    const b = this.body;
    if (b.rolling || b.mode === "loop" || b.mode === "fly") b.h = 18;
    else if (b.crouchLock) b.h = 16;
    else b.h = 30;
  }

  face(input) {
    const b = this.body;
    if (b.mode === "climb") return;
    if (Math.abs(b.gsp) > 10) b.facing = Math.sign(b.gsp);
    else if (Math.abs(b.vx) > 10 && !b.grounded) b.facing = Math.sign(b.vx);
    else if (input.left) b.facing = -1;
    else if (input.right) b.facing = 1;
  }

  pickState(input) {
    const b = this.body;
    if (this.dead) return "death";
    if (this.hurtLock > 0.05) return "hurt";
    if (b.mode === "loop" || (b.rolling && (b.mode === "air" || Math.abs(b.gsp) > 40))) return "roll";
    if (!b.grounded && b.mode === "air") return "jump";
    if (this.landT > 0 && Math.abs(b.gsp) < 30) return "land";
    const braking = b.grounded && Math.abs(b.gsp) > 90 &&
      ((input.left && b.gsp > 0) || (input.right && b.gsp < 0));
    if (braking) return "brake";
    const sp = Math.abs(b.gsp);
    if (sp < 14) {
      if (input.up) return "look";
      if (input.down) return "crouch";
      return "idle";
    }
    if (sp < b.max * 0.38) return "walk";
    if (sp < b.max * 0.72) return "run";
    return "sprint";
  }

  setState(name) {
    if (!this.sprite) return;
    const yellow = this.isYellow();
    const prefix = yellow ? "super" : this.animPrefix;
    let key = `${prefix}:${name}`;
    if (yellow) {
      key = superKey(name);
      if (!this.sprite.scene.anims.exists(key)) key = superKeyOld(name);
    } else if (this.bluePose?.()) {
      // Blue Sonic in flight: Super Sonic's poses, recoloured blue (superBlue:*).
      const blue = superKey(name).replace("super:", "superBlue:");
      if (this.sprite.scene.anims.exists(blue)) key = blue;
    }
    if (this.state === name && this.sprite.anims.currentAnim?.key === key) {
      this.applyTimeScale(name);
      return;
    }
    if (!this.sprite.scene.anims.exists(key)) {
      const fallback = `${prefix}:idle`;
      if (this.state !== name) {
        this.state = name;
        this.stateTime = 0;
        if (this.sprite.scene.anims.exists(fallback) && this.sprite.anims.currentAnim?.key !== fallback) {
          this.sprite.play(fallback, true);
        }
      }
      return;
    }
    this.state = name;
    this.stateTime = 0;
    this.sprite.play(key, true);
    this.applyTimeScale(name);
  }

  /** True when the yellow Super sprites should be shown. */
  isYellow() {
    return !!this.superOn;
  }

  applyTimeScale(name) {
    if (!this.sprite?.anims.currentAnim) return;
    if (name === "walk" || name === "run" || name === "sprint" || name === "roll") {
      const sp = Math.abs(this.body.gsp);
      this.sprite.anims.timeScale = clamp(sp / (this.body.max * 0.55), 0.45, 1.7);
    } else this.sprite.anims.timeScale = 1;
  }

  syncSprite() {
    const s = this.sprite;
    if (!s) return;
    const b = this.body;
    s.x = Math.round(b.x);
    s.y = Math.round(b.y);
    // Standing still: the idle frames barely differ at this size, so add a breath and, after
    // a few seconds, a glance over the shoulder now and then. Feet stay put (origin at the feet).
    const idle = this.state === "idle" && b.grounded && !this.dead;
    const t = this.stateTime || 0;
    const breath = idle ? (1 - Math.cos(t * 4.2)) / 2 : 0;
    s.setScale(1 - breath * 0.02, 1 + breath * 0.05);
    const glance = idle && t > 4 && (t - 4) % 5 < 0.9;
    s.setFlipX((b.facing < 0) !== glance);
    const tilt = b.mode === "loop" || (b.grounded && Math.abs(b.angle) > 0.18 && !b.rolling);
    s.rotation = tilt ? b.spriteAngle || b.angle : 0;
    s.setOrigin(0.5, b.rolling || b.mode === "loop" ? 0.7 : 1);
    // The in/out poses stand on their feet, upright (no slope tilt).
    if (TRANSITION[this.state]) {
      s.setOrigin(0.5, 1);
      s.rotation = 0;
    }
    const blink = this.iframe > 0 && Math.floor(this.iframe * 14) % 2 === 0;
    s.alpha = blink ? 0.35 : 1;
  }

  syncWater(dt, ctx) {
    const b = this.body;
    if (b.inWater) {
      this.oxygen -= dt * (this.shield === "aqua" ? 0 : 1);
      if (this.oxygen <= 0 && !this.dead) this.damage("drown", ctx);
    } else if (this.oxygen < WORLD.oxygen) {
      this.oxygen = WORLD.oxygen;
    }
  }

  refillAir() {
    this.oxygen = WORLD.oxygen;
  }

  damage(type, ctx) {
    if (this.dead) return;
    if (this.god) {
      this.protect(type);
      return;
    }
    // Carried by Tails: nothing hurts. Just let go: a fall puts you back on safe ground.
    if (this.carriedBy) return;
    if (this.dropSafeT > 0 && (type === "pit" || type === "crush")) {
      this.protect(type);
      return;
    }
    if (this.iframe > 0 && type !== "pit" && type !== "crush" && type !== "drown") return;
    const fatalEnv = type === "pit" || type === "crush" || type === "drown";
    if (this.superOn && !fatalEnv) return;
    if (this.invuln > 0 && !fatalEnv) return;
    if (type === "drown" && this.shield === "aqua") return;
    if (type === "fire" && this.shield === "fire") return;
    if (type === "electric" && this.shield === "electric") return;
    if (!fatalEnv && this.shield === "classic" && (type === "normal" || type === "spike")) {
      this.shield = null;
      this.iframe = 0.8;
      ctx.run.noDamage = false;
      ctx.audio.hurt();
      return;
    }
    ctx.run.noDamage = false;
    if (fatalEnv || ctx.run.rings <= 0) {
      this.kill(type, ctx);
      return;
    }
    ctx.scatterRings(this.body.x, this.body.y, ctx.run.rings);
    ctx.run.rings = 0;
    this.iframe = ctx.iframe || 2;
    this.hurtLock = 0.45;
    this.body.control = false;
    this.body.grounded = false;
    this.body.mode = "air";
    this.body.rolling = false;
    this.body.vy = -240;
    this.body.vx = -this.body.facing * 90;
    this.body.gsp = this.body.vx;
    ctx.audio.hurt();
  }

  /** Invincible mode: undo whatever would have hurt. A fall puts you back on the last safe ground. */
  protect(type) {
    const b = this.body;
    if (type === "drown") {
      this.oxygen = WORLD.oxygen;
    } else if (type === "pit" && this.safe) {
      b.x = this.safe.x;
      b.y = this.safe.y - 2;
      b.vx = 0;
      b.vy = 0;
      b.gsp = 0;
      b.mode = "air";
      b.grounded = false;
      b.rolling = false;
      this.iframe = 1;
    } else if (type === "crush") {
      b.y -= 6;
    }
  }

  kill(type, ctx) {
    if (this.dead) return;
    this.dead = true;
    this.body.mode = "dead";
    this.body.control = false;
    this.body.grounded = false;
    this.body.airJumpUsed = false;
    this.body.vx = 0;
    this.body.vy = type === "pit" ? 40 : -260;
    this.body.gsp = 0;
    this.setState("death");
    ctx.onDeath(type);
  }

  grantShield(kind) {
    this.shield = kind;
  }

  grantInvuln() {
    this.invuln = POWERUP.invincible;
  }

  grantSpeed() {
    this.speedT = POWERUP.speed;
    this.body.speedMul = POWERUP.speedMul;
  }
}

/** Yellow sprites (Super Sonic, or blue Sonic dashing): which Super animation plays for a state. */
const SUPER_ANIM = {
  tpIn: "tpIn", transform: "transform",
  roll: "roll", spindash: "spindash", homing: "homing",
  rise: "rise", fall: "air", jump: "air", walk: "walk", push: "walk", run: "run", brake: "run",
  sprint: "sprint", victory: "victory",
};

function superKey(name) {
  return `super:${SUPER_ANIM[name] || "idle"}`;
}

// Older mapping, used only if the Super Sonic sheet (superV2) is missing.
function superKeyOld(name) {
  // The pack's "jump" frames are blue Sonic: use the yellow dash frames for every ball/air state.
  if (name === "jump" || name === "roll" || name === "fall" || name === "spindash") return "super:dash";
  if (name === "victory") return "super:victory";
  if (name === "idle" || name === "look" || name === "crouch" || name === "land" || name === "hurt" || name === "death") {
    return "super:idle";
  }
  return "super:run";
}

export { GROUND_STATES };
