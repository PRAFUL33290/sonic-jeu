import { SUPER } from "../gameConfig.js";
import { CharacterController } from "./CharacterController.js";

/** Holding F longer than this (seconds) powers the aura up (the aura key T does it at once). */
const SUPER_HOLD = 0.22;
/** Seconds of holding F to reach the full Super Saiyan aura. */
const AURA_CHARGE_TIME = 1.1;
/** Seconds of holding F (transformed) to go from a light tremor to the strongest earthquake. */
const QUAKE_RAMP = 8;
/** Each tap on R pushes Sonic up this fast (px/s): tapping R again and again climbs, no need for Z. */
const FLAP_VY = 300;
/** Super Sonic attack (F + G): length, time between two warps. */
const STORM_TIME = 4;
const STORM_HOP_MIN = 0.07;
const STORM_HOP_MAX = 0.14;
const STORM_COOLDOWN = 1.2;
/**
 * F pressed just before G (within this many seconds) belongs to the Super Sonic attack: if that F press
 * had just turned him yellow, the transformation is undone, so normal Sonic attacks as normal Sonic.
 */
const STORM_F_WINDOW = 0.4;
/**
 * Ultimate attack (G + E together): Sonic powers up in the dark, warps across the screen striking
 * everything, then reappears high above the middle of the screen with a huge fireball and throws it down.
 * Times in seconds.
 */
const ULT_CHARGE = 0.55;
const ULT_WARPS = 8;
const ULT_WARP_GAP = 0.13;
const ULT_BALL = 1.1;
const ULT_AFTER = 1.0;
const ULT_COOLDOWN = 3;
/** Lightning punch (E): time between two punches while E is held, and how long the punch pose lasts. */
const PUNCH_COOLDOWN = 0.2;
/** Tapping E: every new press punches, as long as this much time has passed since the last punch. */
const PUNCH_TAP_GAP = 0.05;
const PUNCH_POSE = 0.18;
/** E held this long (seconds) after a punch: Sonic starts charging a Kamehameha instead of punching again. */
const KAME_HOLD = 0.3;
/** Seconds of charging for the biggest ball. */
const KAME_FULL = 8;

export class SonicController extends CharacterController {
  constructor(body, sprite) {
    super("sonic", body, sprite);
    this.charging = false;
    this.spinCharge = 0;
    this.homing = null;
    this.homingT = 0;
    this.drainAcc = 0;
    /** Key C on the ground: "spin" = spinning on the spot, "dash" = flying along at top speed. */
    this.turbo = null;
    this.turboCharge = 0;
    this.shockCd = 0;
    this.shockT = 0;
    this.superHoldT = null;
    this.auraCharge = 0;
    this.auraPowering = false;
    this.auraBoost = false;
    /** Red Sonic: the form after Super Sonic (F pressed twice). */
    this.redOn = false;
    this.flying = false;
    /** Earthquake while F stays held: quakeT grows, quakeLevel goes 0 (calm) -> 1 (strongest). */
    this.quakeT = 0;
    this.quakeLevel = 0;
    /** Super Sonic attack (F + G): null, or { t, hop, anchor, count }. */
    this.storm = null;
    this.stormCd = 0;
    /** Ultimate attack (G + E): null, or { phase, t, warps, anchor, center }. */
    this.ultimate = null;
    this.ultCd = 0;
    /** Lightning punch (E): pose timer, cooldown, and which fist (alternates). */
    this.punchT = 0;
    this.punchCd = 0;
    this.punchSide = 0;
    /** Kamehameha (E held): null, or { t, charge 0..1 }. eHeldT counts how long E has been held. */
    this.kame = null;
    this.eHeldT = 0;
  }

  before(dt, input, ctx) {
    const b = this.body;
    // The flight charge responds to the held actions, including after a pause has consumed their press edges.
    const flightCharge = input.fly && input.super && input.power && !this.dead;
    if (this.stormCd > 0) this.stormCd -= dt;
    if (this.freshSuperT > 0) this.freshSuperT -= dt;
    // F + G (or Space) together: the Super Sonic attack. Either key can be pressed second.
    const combo = (input.superPressed && input.teleport) || (input.teleportPressed && input.super);
    if (combo && !this.storm && this.stormCd <= 0 && !this.dead && !this.carriedBy && b.mode !== "loop") {
      // The attack never transforms him: if F (pressed a moment before G) just turned him yellow, undo it.
      if (this.superOn && this.freshSuperT > 0) this.cancelFreshSuper();
      this.startStorm(input, ctx);
    }
    if (this.storm) {
      this.updateStorm(dt, input, ctx);
      return;
    }
    // G + E (or Space + E) together: the ultimate attack. Either key can be pressed second.
    if (this.ultCd > 0) this.ultCd -= dt;
    const ultCombo = (input.powerPressed && input.teleport) || (input.teleportPressed && input.power);
    if (ultCombo && !this.ultimate && this.ultCd <= 0 && !this.dead && !this.carriedBy && b.mode !== "loop") {
      this.startUltimate(input, ctx);
    }
    if (this.ultimate) {
      this.updateUltimate(dt, input, ctx);
      return;
    }
    // Super key (F by default): each press moves to the next form, in a loop:
    // plain Sonic -> Super Sonic (yellow) -> Red Sonic -> plain Sonic...
    if (input.superPressed && !this.dead) {
      this.superHoldT = 0;
      if (!this.superOn) {
        this.trySuper(ctx);
        this.freshSuperT = STORM_F_WINDOW;
      } else if (!this.redOn) {
        this.tryRed(ctx);
      } else {
        this.endSuper();
        ctx.audio.superOff();
        ctx.fx?.("spark", b.x, b.y - 14, 10, 0x66e8ff);
        ctx.toast?.("SONIC NORMAL");
      }
    }
    if (flightCharge) {
      if (!this.superOn) this.trySuper(ctx);
      this.superHoldT = Math.max(this.superHoldT ?? 0, SUPER_HOLD);
    }
    if (input.super && !this.dead && this.superHoldT !== null) this.superHoldT += dt;
    else this.superHoldT = null;
    // Aura key (T) held: the aura grows at once. Plain Sonic turns Super first.
    const auraKey = !!input.aura && !this.dead;
    if (auraKey && !this.superOn) this.trySuper(ctx);
    const holdF = this.superHoldT !== null && this.superHoldT > SUPER_HOLD;
    this.auraPowering = this.superOn && !this.dead && (holdF || auraKey);
    const rate = this.auraPowering ? 1 / AURA_CHARGE_TIME : -2.5;
    this.auraCharge = Math.max(0, Math.min(1, (this.auraCharge || 0) + rate * dt));
    // Fully charged aura = speed boost; it lasts while the aura falls back (about 0.4 s after letting go).
    this.setAuraBoost(this.superOn && (this.auraCharge >= 1 || (this.auraBoost && this.auraCharge > 0)), ctx);
    this.updateQuake(dt, ctx);
    if (this.shockCd > 0) this.shockCd -= dt;
    if (this.shockT > 0) this.shockT -= dt;
    if (this.punchT > 0) this.punchT -= dt;
    if (this.punchCd > 0) this.punchCd -= dt;
    if (this.tryTeleport(input, ctx)) {
      if (this.homing) this.stopHoming();
      this.turbo = null;
      this.turboCharge = 0;
      this.shockT = 0;
    }
    // E in the air next to Tails (not while flying with R): team flight.
    if (input.powerPressed && !this.dead && !b.grounded && !this.flying && !input.fly && ctx.tryPairFly?.(this)) {
      return;
    }
    // E = lightning punch, in every situation: standing, running, jumping, flying (R), dashing (C).
    this.tryPunch(dt, input, ctx, flightCharge);
    // R held = flight. The combined charge can lift off even without a new R press.
    if (this.updateFlight(dt, input, ctx, flightCharge)) return;
    // C = speed: spin on the spot / dash (updateTurbo).
    if (this.updateTurbo(dt, input, ctx)) return;

    b.crouchLock = b.grounded && input.down && Math.abs(b.gsp) < 30 && !b.rolling;
    this.charging = false;
    if (this.homing && this.homing.alive) {
      this.homingT += dt;
      const dx = this.homing.x - b.x;
      const dy = (this.homing.y - 12) - b.y;
      const d = Math.hypot(dx, dy) || 1;
      b.gravityScale = 0;
      b.mode = "air";
      b.grounded = false;
      b.rolling = true;
      b.vx = (dx / d) * 480;
      b.vy = (dy / d) * 480;
      b.control = false;
    } else if (!this.homing) {
      b.gravityScale = 1;
      if (this.hurtLock <= 0 && !this.dead) b.control = true;
    }
  }

  after(dt, input, ctx) {
    const b = this.body;
    if (!this.homing) return;
    if (!this.homing.alive) {
      this.stopHoming();
      return;
    }
    const d = Math.hypot(this.homing.x - b.x, (this.homing.y - 12) - b.y);
    if (d < 20 && !b.grounded && !b.wallHit && !b.ceiling) {
      ctx.hitEnemy(this.homing, this);
      b.vy = -320;
      b.vx *= 0.25;
      b.gsp = b.vx;
    }
    if (d < 20 || b.grounded || b.wallHit || b.ceiling || (this.homingT > 0.7 && d > 140)) this.stopHoming();
  }

  stopHoming() {
    this.homing = null;
    this.body.gravityScale = 1;
    if (this.hurtLock <= 0 && !this.dead) this.body.control = true;
  }

  /**
   * E: a lightning bolt flies from Sonic's fist and destroys the robots it meets.
   * Tapping E punches on every tap, as fast as you tap.
   * Holding E: after KAME_HOLD Sonic charges a Kamehameha; the ball grows (with lightning of its colour)
   * until E is let go, then it is fired and hits very hard (see GameScene.kameFire).
   * Works whatever else he is doing (flying with R, dashing with C, jumping...).
   */
  tryPunch(dt, input, ctx, flightCharge) {
    const b = this.body;
    const blocked = this.dead || this.hurtLock > 0 || b.mode === "loop";
    if (this.kame) {
      if (blocked) {
        this.cancelKame(ctx);
        return;
      }
      // Started with R + F + E: keeps charging while E is held, or while R and F both are. A keyboard
      // (iPad) may report E as let go while three keys are down: the ball still grows until the combo ends.
      const holding = input.power || (this.kame.combo && input.fly && input.super);
      if (holding) {
        const wasFull = this.kame.charge === 1;
        // Red Sonic is overpowered: his ball charges several times faster.
        const speed = this.redOn ? SUPER.redKameSpeed : 1;
        this.kame.t = Math.min(KAME_FULL, this.kame.t + (ctx.kameDt ?? dt) * speed);
        this.kame.charge = this.kame.t / KAME_FULL;
        if (!wasFull && this.kame.charge === 1) ctx.toast?.("KAMEHAMEHA MAX");
        this.punchT = Math.max(this.punchT, 0.05);
        if (input.right && !input.left) b.facing = 1;
        else if (input.left && !input.right) b.facing = -1;
        return;
      }
      // E let go: fire.
      const charge = this.kame.charge;
      this.kame = null;
      this.eHeldT = 0;
      this.punchT = PUNCH_POSE * 2;
      this.punchCd = PUNCH_COOLDOWN;
      ctx.kameFire?.(this, charge);
      return;
    }
    if (!input.power) this.eHeldT = 0;
    if (blocked || !(input.power || input.powerPressed)) return;
    if (input.powerPressed && !flightCharge) {
      this.eHeldT = 0;
      // A new tap punches at once (only PUNCH_TAP_GAP between two).
      if (this.punchCd <= PUNCH_COOLDOWN - PUNCH_TAP_GAP) {
        this.punchCd = PUNCH_COOLDOWN;
        this.punchT = PUNCH_POSE;
        this.punchSide = 1 - this.punchSide;
        if (input.right && !input.left) b.facing = 1;
        else if (input.left && !input.right) b.facing = -1;
        ctx.lightningPunch?.(this);
      }
      return;
    }
    // Still held: start the Kamehameha.
    this.eHeldT += dt;
    if (flightCharge || this.eHeldT >= KAME_HOLD) {
      this.kame = { t: 0, charge: 0, combo: !!flightCharge };
      ctx.kameStart?.(this);
    }
  }

  /** Drops a Kamehameha being charged (hit, death, Super Sonic attack...). */
  cancelKame(ctx) {
    if (!this.kame) return;
    this.kame = null;
    this.eHeldT = 0;
    ctx.kameCancel?.(this);
  }

  /**
   * Hold C on the ground: Sonic spins on the spot. Press Left or Right while holding C: he dashes
   * that way at top speed, and keeps that speed while both keys are held.
   * Returns true when it took control of Sonic this frame.
   */
  updateTurbo(dt, input, ctx) {
    const b = this.body;
    const holding = input.transform && !this.dead && this.hurtLock <= 0 && !this.homing && !this.carriedBy;
    if (!holding || (!b.grounded && this.turbo !== "dash")) {
      if (this.turbo === "spin") b.crouchLock = false;
      this.turbo = null;
      return false;
    }
    if (!b.grounded) return false; // dashed off a ledge: keep the momentum, normal air control
    const dir = input.right && !input.left ? 1 : input.left && !input.right ? -1 : 0;
    const top = b.max * 1.7;
    if (dir) {
      // Leaving a full-charge spin gives an extra burst on top of top speed.
      const burst = this.turbo === "spin" ? 1 + this.turboCharge * 0.25 : 1;
      if (this.turbo !== "dash" || Math.sign(b.gsp) !== dir) {
        ctx.audio.spindash(1);
        ctx.fx?.("spark", b.x - dir * 10, b.y - 8, 10, 0x66e8ff);
        ctx.fx?.("dust", b.x - dir * 12, b.y, 4);
      }
      this.turbo = "dash";
      b.facing = dir;
      b.crouchLock = false;
      b.rolling = true;
      b.gsp = dir * Math.max(Math.abs(b.gsp) * (Math.sign(b.gsp) === dir ? 1 : 0), top * burst);
      this.turboCharge = 0;
      b.vx = b.gsp * Math.cos(b.angle || 0);
      if (Math.random() < dt * 20) ctx.fx?.("dust", b.x - dir * 12, b.y, 1);
      return false;
    }
    // No direction: brake, then spin on the spot.
    if (Math.abs(b.gsp) > 30) {
      b.gsp -= Math.sign(b.gsp) * Math.min(Math.abs(b.gsp), b.brake * 1.5 * dt);
      b.rolling = true;
      b.crouchLock = false;
      return false;
    }
    if (this.turbo !== "spin") {
      this.turboCharge = 0;
      ctx.audio.spindash(0.3);
    }
    this.turbo = "spin";
    this.turboCharge = Math.min(1, this.turboCharge + dt / 0.8);
    this.spinT = (this.spinT || 0) + dt;
    if (this.spinT > 0.2 - this.turboCharge * 0.12) {
      this.spinT = 0;
      ctx.audio.spindash(0.3 + this.turboCharge * 0.7);
      ctx.fx?.("dust", b.x - b.facing * 8, b.y, 2);
      if (this.turboCharge >= 1) ctx.fx?.("spark", b.x, b.y - 12, 3, 0x66e8ff);
    }
    b.gsp = 0;
    b.vx = 0;
    b.rolling = false;
    b.crouchLock = true;
    this.charging = false;
    return true;
  }

  /** Homing attack and shock wave go straight to their own animation. */
  noTransition() {
    return this.state === "tpIn" || !!this.homing || this.shockT > 0 || !!this.storm || !!this.ultimate || this.punchT > 0;
  }

  get teleportDistance() {
    return this.superOn ? 280 : 120;
  }

  pickState(input) {
    if (this.storm && !this.dead) return this.actionPlaying("tpIn") ? "tpIn" : "fall";
    // Ultimate attack: warp poses, then the fist-forward pose when he throws the fireball.
    if (this.ultimate && !this.dead) {
      if (this.actionPlaying("tpIn")) return "tpIn";
      return this.punchT > 0 ? "homing" : "fall";
    }
    // Lightning punch: the fist-forward pose (Super Sonic's dash pose, blue when he is not Super).
    if (this.punchT > 0 && !this.dead && this.hurtLock <= 0 && !this.turbo) return "homing";
    if (!this.dead && this.hurtLock <= 0 && this.actionPlaying("tpIn")) return "tpIn";
    if (!this.dead && this.superOn && this.actionPlaying("transform")) return "transform";
    // Charging on the spot: the spin-dash ball, its glow growing (blue, not yellow, until he dashes).
    if (this.turbo === "spin") return "spindash";
    if (this.turbo === "spin" || this.turbo === "dash" || this.shockT > 0) return "roll";
    if (this.homing) return this.isYellow() ? "homing" : "roll";
    // Flying: dash pose at speed, otherwise rising / floating.
    // Flying (blue or Super): Super Sonic's dash pose at speed, otherwise rising / floating.
    if (this.flying) {
      if (Math.abs(this.body.vx) > 220) return "homing";
      return this.body.vy < -60 ? "rise" : "fall";
    }
    // Yellow in the air without rolling: rising pose, then the floating one.
    if (this.isYellow() && !this.body.grounded && this.body.mode === "air" && !this.body.rolling) {
      return this.body.vy < 0 ? "rise" : "fall";
    }
    if (this.superOn && this.body.grounded && Math.abs(this.body.gsp) > 20) return "sprint";
    return super.pickState(input);
  }

  /** The spin-dash ball sits in a 32 px cell with ~5 px of air under it: rest it on the ground. */
  syncSprite() {
    super.syncSprite();
    this.syncRedTint();
    if (this.sprite && (this.state === "tpIn" || this.state === "transform")) {
      this.sprite.setOrigin(0.5, 1).setAlpha(1);
      this.sprite.rotation = 0;
    }
    if (this.sprite && this.state === "spindash") this.sprite.setOrigin(0.5, 0.84);
    // Super Sonic's homing frames stand on their feet like the running ones.
    if (this.sprite && this.state === "homing") this.sprite.setOrigin(0.5, 1);
  }

  /** Speed (key C): Sonic turns yellow when he dashes (charging on the spot stays blue, with the glowing ball). */
  isYellow() {
    return !!this.superOn || (!this.dead && this.turbo === "dash");
  }

  /** Spinning on the spot speeds the ball animation up as the charge builds. */
  applyTimeScale(name) {
    if (name === "transform") {
      super.applyTimeScale(name);
      return;
    }
    if (this.turbo === "spin" && this.sprite?.anims.currentAnim) {
      this.sprite.anims.timeScale = 1.2 + this.turboCharge * 1.6;
      return;
    }
    if (this.shockT > 0 && this.sprite?.anims.currentAnim) {
      this.sprite.anims.timeScale = 2.4;
      return;
    }
    super.applyTimeScale(name);
  }

  /** Super key: yellow Super Sonic, on and off at will (no ring cost). */
  trySuper(ctx) {
    if (this.superOn) return;
    this.superOn = true;
    this.animPrefix = "super";
    const mul = SUPER;
    this.body.max *= mul.maxMul;
    this.body.accel *= mul.accelMul;
    this.body.jumpV *= mul.jumpMul;
    this.playAction("transform");
    // The aura sound (release + fluxing loop) starts in GameScene as soon as Sonic turns yellow.
    ctx.fx?.("spark", this.body.x, this.body.y - 14, 18, 0xffe14a);
    ctx.toast?.("SUPER SONIC !");
    ctx.onSuper(this);
  }

  /**
   * Red Sonic: the form after Super Sonic (second press on F). Faster than Super Sonic,
   * red aura and red Kamehameha. The next press on F turns him back into plain Sonic.
   */
  tryRed(ctx) {
    if (!this.superOn || this.redOn) return;
    this.redOn = true;
    this.body.max *= SUPER.redMaxMul;
    this.body.accel *= SUPER.redAccelMul;
    this.playAction("transform");
    ctx.fx?.("spark", this.body.x, this.body.y - 14, 24, 0xff3b30);
    ctx.audio.transform?.();
    ctx.toast?.("SONIC ROUGE !");
    ctx.onSuper(this);
  }

  /** Red Sonic back to Super Sonic's stats (endSuper calls it). */
  endRed() {
    if (!this.redOn) return;
    this.redOn = false;
    this.body.max /= SUPER.redMaxMul;
    this.body.accel /= SUPER.redAccelMul;
  }

  /**
   * While a Kamehameha is charging, the arrow keys alone choose where it faces, even if Sonic is still
   * sliding the other way (otherwise his speed would turn him back and the ball would fire backwards).
   */
  face(input) {
    if (this.kame && !this.dead) {
      const b = this.body;
      if (input.right && !input.left) b.facing = 1;
      else if (input.left && !input.right) b.facing = -1;
      return;
    }
    super.face(input);
  }

  /** Red Sonic: Super Sonic's frames tinted red. */
  syncRedTint() {
    if (!this.sprite) return;
    const red = this.redOn && this.superOn && !this.dead;
    if (red) this.sprite.setTint(0xff4a3a);
    else if (this.sprite.isTinted) this.sprite.clearTint();
  }

  /**
   * Fly key held: Sonic flies freely in 8 directions with the movement keys, gravity off,
   * hovering in place when no direction is held. Plain Sonic stays blue (blue flames around him),
   * Super Sonic flies a bit faster.
   * From the ground he takes off on the press (or with Up). Down into the floor lands him; he then
   * runs until Up or a new press. Letting go drops him back to a normal fall.
   */
  updateFlight(dt, input, ctx, flightCharge) {
    const b = this.body;
    const wasFlying = this.flying;
    if (this.dead || !input.fly) {
      if (wasFlying) this.stopFlight();
      return false;
    }
    if (!wasFlying) {
      const takeOff = flightCharge || input.flyPressed || input.up || !b.grounded;
      if (!takeOff) return false;
      this.flying = true;
      this.turbo = null;
      this.turboCharge = 0;
      if (this.homing) this.stopHoming();
      if (b.grounded) { b.y -= 4; b.vy = -160; this.flyLiftT = 0.22; }
      b.mode = "fly";
      b.grounded = false;
      b.rolling = false;
      ctx.fx?.("spark", b.x, b.y, 8, 0xffe14a);
      ctx.audio.airDash?.();
    }
    // Every new press of R pushes him up: tap R again and again to climb (letting go = normal fall).
    if (input.flyPressed) {
      b.vy = Math.min(b.vy, -FLAP_VY);
      this.flyLiftT = Math.max(this.flyLiftT || 0, 0.15);
      this.hoverY = null;
    }
    if (b.grounded) {
      // Down into the floor = land and run. Otherwise (e.g. the transformation pinned him) lift off again.
      if (input.down) {
        this.stopFlight();
        return false;
      }
      b.y -= 4;
      b.vy = Math.min(b.vy, -160);
      b.grounded = false;
      this.flyLiftT = 0.22;
    }
    b.mode = "fly";
    b.gravityScale = 0;
    b.rolling = false;
    // Plain Sonic flies too (blue flames, no transformation), a little slower than Super Sonic.
    const top = SUPER.flySpeed * (this.superOn ? 1 : 0.85) * (this.auraBoost ? SUPER.auraMaxMul : 1);
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const n = dx && dy ? Math.SQRT1_2 : 1;
    const step = SUPER.flyAccel * dt;
    const toward = (v, target) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
    b.vx = toward(b.vx, dx * top * n);
    // Hovering bobs gently instead of freezing in mid-air.
    // Just left the ground with no direction: rise ~40 px so he hovers clear of the floor.
    // Hovering then holds that height (a small bob around it), whatever else happens (F, aura, transformation).
    this.flyLiftT = Math.max(0, (this.flyLiftT || 0) - dt);
    this.flyT = (this.flyT || 0) + dt;
    let idleVy = -240;
    if (dy || this.flyLiftT > 0) this.hoverY = null;
    else {
      if (this.hoverY == null) this.hoverY = b.y;
      idleVy = Math.max(-200, Math.min(200, (this.hoverY + Math.sin(this.flyT * 4) * 3 - b.y) * 8));
    }
    b.vy = toward(b.vy, dy ? dy * top * n : idleVy);
    if (dx) b.facing = dx;
    if (ctx.flyCeiling != null && b.y < ctx.flyCeiling) {
      b.y = ctx.flyCeiling;
      b.vy = Math.max(0, b.vy);
    }
    if (Math.abs(b.vx) + Math.abs(b.vy) > top * 0.7 && Math.random() < dt * 30) {
      ctx.fx?.("spark", b.x - b.facing * 10, b.y - 14 + (Math.random() - 0.5) * 16, 1, 0xfff27a);
    }
    return true;
  }

  /** Blue Sonic flying uses the recoloured Super Sonic poses (see CharacterController.setState). */
  bluePose() {
    return (!!this.flying || !!this.storm || !!this.ultimate || this.punchT > 0) && !this.superOn;
  }

  stopFlight() {
    this.flying = false;
    this.hoverY = null;
    const b = this.body;
    if (b.mode === "fly") b.mode = b.grounded ? "ground" : "air";
    b.gravityScale = 1;
  }

  /**
   * F held (Sonic transformed): the earth shakes right away, gently at first, then harder and harder
   * the longer F stays down. Letting go calms it within about half a second.
   * GameScene reads quakeLevel (0..1) to shake the camera, raise dust and rumble.
   */
  updateQuake(dt, ctx) {
    const charging = this.auraPowering;
    this.quakeT = charging ? this.quakeT + dt : Math.max(0, this.quakeT - dt * QUAKE_RAMP * 2);
    const was = this.quakeLevel;
    this.quakeLevel = Math.max(0, Math.min(1, this.quakeT / QUAKE_RAMP));
    if (charging && was < 0.35 && this.quakeLevel >= 0.35) ctx.toast?.("LA TERRE TREMBLE !");
    if (charging && was < 1 && this.quakeLevel >= 1) ctx.toast?.("SÉISME MAXIMUM !");
  }

  /**
   * F + G: the Super Sonic attack. Sonic warps at random all over the screen for 4 seconds, always
   * coming back through the middle of it, and strikes every robot on his path. He keeps his form:
   * blue Sonic stays blue (blue lightning), Super Sonic stays gold.
   * The camera holds still meanwhile, the ground shakes a little and lightning flashes everywhere
   * (GameScene.updateQuakeFx). The last warp brings him back where he started.
   */
  startStorm(input, ctx) {
    const b = this.body;
    if (this.flying) this.stopFlight();
    if (this.homing) this.stopHoming();
    this.turbo = null;
    this.turboCharge = 0;
    this.shockT = 0;
    this.cancelKame(ctx);
    // The F press belongs to the attack: no tap-to-turn-back, no aura charging.
    this.superHoldT = null;
    this.auraPowering = false;
    this.quakeT = 0;
    this.quakeLevel = 0;
    this.storm = {
      t: STORM_TIME,
      hop: 0.12,
      count: 0,
      fails: 0,
      anchor: { x: b.x, y: b.y, grounded: b.grounded },
      // Middle of the screen: every warp starts from it, so the attack stays centred.
      center: ctx.screenCenter?.() || { x: b.x, y: b.y - 40 },
    };
    input.teleport = input.teleportPressed = false;
    ctx.toast?.("ATTAQUE SUPER SONIC !");
    ctx.stormFx?.(this, "start");
  }

  updateStorm(dt, input, ctx) {
    const b = this.body;
    const s = this.storm;
    if (this.dead) {
      this.endStorm(ctx, false);
      return;
    }
    // Sonic hangs where each warp leaves him; the movement keys do nothing meanwhile.
    input.left = input.right = input.up = input.down = false;
    input.jump = input.jumpPressed = input.teleport = input.teleportPressed = false;
    this.iframe = Math.max(this.iframe, 0.3);
    b.vx = b.vy = b.gsp = 0;
    b.gravityScale = 0;
    b.control = false;
    b.rolling = b.crouchLock = false;
    s.t -= dt;
    s.hop -= dt;
    if (s.t <= 0) {
      this.endStorm(ctx, true);
      return;
    }
    if (s.hop > 0) return;
    const spot = this.stormSpot(ctx);
    if (!spot) {
      s.fails += 1;
      s.hop = 0.02;
      return;
    }
    this.stormWarp(spot, ctx);
    s.hop = STORM_HOP_MIN + Math.random() * (STORM_HOP_MAX - STORM_HOP_MIN);
  }

  /**
   * Next warp, always swept from the middle of the screen: about a third close to the middle,
   * a third straight onto a robot (or Eggman) on screen, the rest anywhere on the screen.
   * If the middle of the screen is inside a wall, the warps start from where Sonic stood instead.
   */
  stormSpot(ctx) {
    const { anchor, center } = this.storm;
    const from = this.storm.fails > 6
      ? { x: anchor.x, y: anchor.y - 20, grounded: false }
      : { x: center.x, y: center.y, grounded: false };
    const roll = Math.random();
    if (roll < 0.35) {
      const angle = Math.random() * Math.PI * 2;
      return this.sweepSpot(from, Math.cos(angle), Math.sin(angle), 8 + Math.random() * 50, ctx);
    }
    const targets = roll < 0.7 ? ctx.targetsNear?.(center.x, center.y, 260) || [] : [];
    if (targets.length) {
      const t = targets[Math.floor(Math.random() * targets.length)];
      const dx = t.x - from.x;
      const dy = t.y - 6 - from.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) return this.sweepSpot(from, dx, dy, d + 14, ctx);
    }
    // Anywhere on the screen (480 x 270), keeping clear of its edges.
    const dx = (Math.random() - 0.5) * 400;
    const dy = (Math.random() - 0.5) * 200;
    return this.sweepSpot(from, dx, dy, Math.hypot(dx, dy), ctx);
  }

  stormWarp(spot, ctx) {
    const b = this.body;
    const origin = { x: b.x, y: b.y };
    b.x = spot.x;
    b.y = spot.y;
    b.angle = b.spriteAngle = 0;
    b.grounded = !!spot.grounded;
    b.mode = b.grounded ? "ground" : "air";
    b.rider = null;
    if (Math.abs(spot.x - origin.x) > 2) b.facing = Math.sign(spot.x - origin.x);
    this.storm.count += 1;
    if (this.storm.count % 2) ctx.audio.teleport();
    ctx.teleportFx?.(this, origin, spot);
    ctx.stormStrike?.(this, origin, spot);
    this.playAction("tpIn");
  }

  endStorm(ctx, warpBack) {
    const b = this.body;
    const { anchor } = this.storm;
    if (warpBack && Math.hypot(b.x - anchor.x, b.y - anchor.y) > 2) this.stormWarp(anchor, ctx);
    this.storm = null;
    this.stormCd = STORM_COOLDOWN;
    b.gravityScale = 1;
    b.vx = b.vy = b.gsp = 0;
    b.mode = b.grounded ? "ground" : "air";
    if (this.hurtLock <= 0 && !this.dead) b.control = true;
    this.iframe = Math.max(this.iframe, 0.6);
    ctx.stormFx?.(this, "end");
  }

  /**
   * G + E: the ultimate attack, in four steps.
   * 1. "charge": the screen goes dark, Sonic floats and flames burst around him.
   * 2. "warps": 8 lightning-fast warps across the screen (onto the robots when there are some),
   *    each leaving a trail of fire and destroying everything on its path.
   * 3. "ball": Sonic reappears high above the middle of the screen; a fireball grows above his head.
   * 4. "after": he throws it down; it explodes (GameScene.ultimateBoom). He then warps back where he started.
   */
  startUltimate(input, ctx) {
    const b = this.body;
    if (this.flying) this.stopFlight();
    if (this.homing) this.stopHoming();
    this.turbo = null;
    this.turboCharge = 0;
    this.shockT = 0;
    this.cancelKame(ctx);
    this.superHoldT = null;
    this.auraPowering = false;
    this.quakeT = 0;
    this.quakeLevel = 0;
    this.ultimate = {
      phase: "charge",
      t: ULT_CHARGE,
      warps: 0,
      ball: 0,
      anchor: { x: b.x, y: b.y, grounded: b.grounded },
      center: ctx.screenCenter?.() || { x: b.x, y: b.y - 40 },
    };
    input.teleport = input.teleportPressed = input.power = input.powerPressed = false;
    ctx.toast?.("ATTAQUE ULTIME !");
    ctx.ultimateFx?.(this, "start");
  }

  updateUltimate(dt, input, ctx) {
    const b = this.body;
    const u = this.ultimate;
    if (this.dead) {
      this.endUltimate(ctx, false);
      return;
    }
    input.left = input.right = input.up = input.down = false;
    input.jump = input.jumpPressed = input.teleport = input.teleportPressed = false;
    input.power = input.powerPressed = false;
    this.iframe = Math.max(this.iframe, 0.3);
    b.vx = b.vy = b.gsp = 0;
    b.gravityScale = 0;
    b.control = false;
    b.rolling = b.crouchLock = false;
    u.t -= dt;
    if (u.phase === "charge") {
      // Sonic rises a little while he powers up.
      if (!b.grounded || u.t < ULT_CHARGE - 0.1) {
        b.grounded = false;
        b.mode = "air";
        b.y -= 30 * dt;
      }
      if (u.t <= 0) {
        u.phase = "warps";
        u.t = 0;
      }
      return;
    }
    if (u.phase === "warps") {
      if (u.t > 0) return;
      if (u.warps >= ULT_WARPS) {
        // Last warp: the middle of the screen, a little high, so the fireball above his head stays in view.
        const top = this.sweepSpot({ x: u.center.x, y: u.center.y + 30, grounded: false }, 0, -1, 20, ctx) ||
          { x: u.center.x, y: u.center.y, grounded: false };
        this.ultWarp(top, ctx);
        u.phase = "ball";
        u.t = ULT_BALL;
        ctx.ultimateFx?.(this, "ball");
        return;
      }
      const spot = this.ultSpot(ctx);
      if (spot) this.ultWarp(spot, ctx);
      u.warps += 1;
      u.t = ULT_WARP_GAP;
      return;
    }
    if (u.phase === "ball") {
      u.ball = Math.min(1, 1 - u.t / ULT_BALL);
      if (u.t <= 0) {
        u.phase = "after";
        u.t = ULT_AFTER;
        this.punchT = 0.4;
        ctx.ultimateFx?.(this, "throw");
      }
      return;
    }
    if (u.t <= 0) this.endUltimate(ctx, true);
  }

  /** Each warp crosses the screen: left side, right side, left side... aiming at a robot when there is one. */
  ultSpot(ctx) {
    const u = this.ultimate;
    const side = u.warps % 2 ? 1 : -1;
    const from = { x: u.center.x, y: u.center.y, grounded: false };
    const targets = (ctx.targetsNear?.(u.center.x, u.center.y, 260) || [])
      .filter((t) => Math.sign(t.x - u.center.x || side) === side);
    if (targets.length && Math.random() < 0.7) {
      const t = targets[Math.floor(Math.random() * targets.length)];
      const dx = t.x - from.x;
      const dy = t.y - 6 - from.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) return this.sweepSpot(from, dx, dy, d + 14, ctx);
    }
    const dx = side * (130 + Math.random() * 70);
    const dy = -70 + Math.random() * 120;
    return this.sweepSpot(from, dx, dy, Math.hypot(dx, dy), ctx);
  }

  ultWarp(spot, ctx) {
    const b = this.body;
    const origin = { x: b.x, y: b.y };
    b.x = spot.x;
    b.y = spot.y;
    b.angle = b.spriteAngle = 0;
    b.grounded = !!spot.grounded;
    b.mode = b.grounded ? "ground" : "air";
    b.rider = null;
    if (Math.abs(spot.x - origin.x) > 2) b.facing = Math.sign(spot.x - origin.x);
    ctx.audio.teleport();
    ctx.teleportFx?.(this, origin, spot);
    ctx.stormStrike?.(this, origin, spot);
    ctx.ultimateFx?.(this, "trail", { origin, spot });
    this.playAction("tpIn");
  }

  endUltimate(ctx, warpBack) {
    const b = this.body;
    const { anchor } = this.ultimate;
    if (warpBack && Math.hypot(b.x - anchor.x, b.y - anchor.y) > 2) {
      // The explosion may have dug a hole where he stood: he then simply falls into it.
      this.ultWarp({ x: anchor.x, y: anchor.y - 4, grounded: false }, ctx);
    }
    this.ultimate = null;
    this.ultCd = ULT_COOLDOWN;
    this.punchT = 0;
    b.gravityScale = 1;
    b.vx = b.vy = b.gsp = 0;
    b.grounded = false;
    b.mode = "air";
    if (this.hurtLock <= 0 && !this.dead) b.control = true;
    this.iframe = Math.max(this.iframe, 0.8);
    ctx.ultimateFx?.(this, "end");
  }

  /** Turns the charged-aura speed boost on or off (stacks on top of Super's own bonus). */
  setAuraBoost(on, ctx) {
    if (!!this.auraBoost === on) return;
    this.auraBoost = on;
    const k = on ? 1 : -1;
    this.body.max *= SUPER.auraMaxMul ** k;
    this.body.accel *= SUPER.auraAccelMul ** k;
    if (on) ctx?.toast?.("PUISSANCE MAX !");
  }

  /** Undoes a transformation started a moment ago (F pressed just before G): back to plain Sonic, quietly. */
  cancelFreshSuper() {
    this.freshSuperT = 0;
    this.endSuper();
    this.auraCharge = 0;
    if (this.transformFx) {
      this.transformFx.destroy?.();
      this.transformFx = null;
    }
  }

  endSuper() {
    if (!this.superOn) return;
    this.setAuraBoost(false);
    this.endRed();
    if (this.flying) this.stopFlight();
    this.superOn = false;
    this.animPrefix = "sonic";
    this.body.max /= SUPER.maxMul;
    this.body.accel /= SUPER.accelMul;
    this.body.jumpV /= SUPER.jumpMul;
  }
}
