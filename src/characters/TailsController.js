import { CharacterController } from "./CharacterController.js";

export class TailsController extends CharacterController {
  constructor(body, sprite) {
    super("tails", body, sprite);
    this.flyEnergy = body.flyTime || 8;
    this.tired = false;
    /** Key C held: tail tornado (pulls rings in, breaks robots around him). */
    this.tornado = false;
    this.tornadoTick = 0;
    this.evolved = false;
  }

  get powerAttack() {
    return this.tornado;
  }

  get formLabel() {
    return this.evolved ? "SUPER DARK TAILS" : "DARK TAILS";
  }

  get auraSurging() {
    return this.evolved || this.tornado || this.state === "transform" || this.state === "tpIn";
  }

  get formPortrait() {
    if (!this.superOn) return "44";
    if (this.evolved) return "47";
    return this.auraSurging ? "46" : "45";
  }

  get teleportDistance() {
    return this.evolved ? 156 : 120;
  }

  toggleDarkForm(input, ctx) {
    if (this.superOn && input.transform) {
      this.evolved = !this.evolved;
      ctx.toast?.(this.formLabel);
    } else {
      this.evolved = false;
      this.toggleSuperForm(ctx, "TAILS", 0xc338ff, this.formLabel);
    }
    this.animPrefix = !this.superOn ? "tails" : this.evolved ? "superDarkTails" : "darkTails";
    this.auraColor = this.evolved ? 0xe283ff : 0xc338ff;
    this.teleportDirection = 0;
    if (this.superOn) {
      this.playAction("transform");
      ctx.darkTailsFx?.(this, "transform");
    }
  }

  // Tails has its own full-body forms and never uses Sonic's gold sprite set.
  isYellow() { return false; }

  noTransition() { return this.superOn; }

  before(dt, input, ctx) {
    const b = this.body;
    if (input.superPressed && !this.dead) {
      this.toggleDarkForm(input, ctx);
      input.transform = false;
    }
    if (this.superOn) {
      this.flyEnergy = b.flyTime || 8;
      this.tired = false;
      if (this.tryTeleport(input, ctx)) return;
    }
    this.updateTornado(dt, input, ctx);
    if (b.grounded && b.mode !== "fly") {
      this.flyEnergy = b.flyTime || 8;
      this.tired = false;
      b.gravityScale = 1;
    }
    // Single-button flight: works both from the ground AND in mid-air!
    const start = input.powerPressed && b.mode !== "fly" && !this.tired && this.flyEnergy > 0 && !this.dead;
    if (start) {
      b.mode = "fly";
      b.grounded = false;
      b.rolling = false;
      b.y -= 4;
      b.vy = -b.flyLift * 1.15;
      ctx.audio.tailsFly();
      ctx.fx?.("dust", b.x, b.y + 4, 5);
      ctx.tryCarry?.(this, true);
    }
    if (b.mode === "fly") {
      // Throw key ($ for player 2) while carrying friends: throw them all (see GameScene.tailsThrow).
      // A player with no throw key set uses the jump key instead.
      const throwNow = input.throwPressed || (!input.hasThrowKey && input.jumpPressed);
      if (throwNow && !this.dead && ctx.tailsThrow?.(this, input)) input.jumpPressed = false;
      ctx.tryCarry?.(this, false);
      const riderInp = ctx.riderInput?.(this);
      b.gravityScale = 0;
      b.rolling = false;
      const lift = (input.power || riderInp?.power) && this.flyEnergy > 0 && !this.tired;
      if (lift) {
        this.flyEnergy -= dt;
        b.vy = -b.flyLift;
        if (this.flyEnergy <= 0) this.tired = true;
      } else {
        b.vy = this.tired ? b.flyDrop * 1.35 : b.flyDrop * 0.85;
      }
      const cap = b.max * 0.95;
      const steerRight = input.right || (!input.left && riderInp?.right);
      const steerLeft = input.left || (!input.right && riderInp?.left);
      if (steerRight) b.vx = Math.min(cap, b.vx + b.air * dt);
      else if (steerLeft) b.vx = Math.max(-cap, b.vx - b.air * dt);
      else b.vx *= 0.94;
      // Stay inside the level. Flight must not skip the boss lock either:
      // the camera and walls already stop horizontal escape.
      if (ctx.flyCeiling != null && b.y < ctx.flyCeiling) {
        b.y = ctx.flyCeiling;
        b.vy = Math.max(0, b.vy);
      }
    } else b.gravityScale = 1;

    if (b.inWater && input.power) {
      b.vy = Math.min(b.vy, -150);
    }
  }

  /**
   * Hold C: Tails spins his two tails like a propeller. Rings around him are pulled in,
   * robots that come close are destroyed, and he moves slower while it lasts.
   */
  updateTornado(dt, input, ctx) {
    const b = this.body;
    const on = input.transform && !this.dead && this.hurtLock <= 0 && !this.carriedBy;
    if (!on) {
      this.tornado = false;
      return;
    }
    if (!this.tornado) {
      this.tornado = true;
      this.tornadoTick = 0;
      ctx.audio.tornado?.();
    }
    const radius = this.superOn ? 64 : 46;
    ctx.magnet?.(this, this.superOn ? 190 : 130, dt);
    this.tornadoTick -= dt;
    if (this.tornadoTick <= 0) {
      this.tornadoTick = 0.3;
      ctx.whirl?.(this, radius);
      if (this.superOn) ctx.darkTailsFx?.(this, "attack");
    }
    if (b.grounded) {
      const cap = b.max * 0.5;
      if (Math.abs(b.gsp) > cap) b.gsp = Math.sign(b.gsp) * cap;
    }
  }

  after() {
    if (this.body.mode === "fly" && this.body.grounded) {
      this.body.mode = "ground";
      this.flyEnergy = this.body.flyTime || 8;
      this.tired = false;
    }
  }

  pickState(input) {
    const b = this.body;
    if (this.dead || this.hurtLock > 0.05) return super.pickState(input);
    if (this.superOn) {
      if (this.actionPlaying("transform")) return "transform";
      if (this.actionPlaying("tpIn")) return "tpIn";
      if (this.tornado) return "attack";
      if (b.mode === "fly" || (b.inWater && !b.grounded)) return "fly";
      const state = super.pickState(input);
      if (state === "brake") return "run";
      if (state === "land" || state === "look" || state === "crouch") return "idle";
      return state;
    }
    if (this.tornado && b.mode !== "fly") return "fly";
    if (b.mode === "fly") {
      if (this.tired || this.flyEnergy <= 0) return "flyTired";
      if (b.vy < -30) return "flyUp";
      if (Math.abs(b.vx) > 40) return "flyMove";
      return "fly";
    }
    if (b.inWater && !b.grounded) return "swim";
    return super.pickState(input);
  }

  syncSprite() {
    super.syncSprite();
    if (!this.superOn || !this.sprite) return;
    this.sprite.setOrigin(0.5, 1);
    this.sprite.rotation = 0;
    if (!this.dead) this.sprite.setAlpha(1);
  }
}
