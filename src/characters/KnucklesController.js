import { CharacterController } from "./CharacterController.js";

const FORMS = {
  superKnuckles: { label: "SUPER KNUCKLES", color: 0xff3150, portrait: "47" },
  electricKnuckles: { label: "KNUCKLES ÉLECTRIQUE", color: 0x68d9ff, portrait: "48" },
  hyperKnuckles: { label: "HYPER KNUCKLES", color: 0xffd65d, portrait: "49" },
};

export class KnucklesController extends CharacterController {
  constructor(body, sprite) {
    super("knuckles", body, sprite);
    this.punchT = 0;
    this.punched = false;
    /** Key C: earthquake. On the ground right away, in the air after a straight dive down. */
    this.diving = false;
    this.quakeCd = 0;
    this.quakeT = 0;
    this.spinCharge = 0;
  }

  get powerAttack() {
    return this.diving;
  }

  get formLabel() {
    return FORMS[this.animPrefix]?.label;
  }

  get formPortrait() {
    return FORMS[this.animPrefix]?.portrait || "46";
  }

  get auraSurging() {
    return this.spinCharge > 0 || this.diving || this.quakeT > 0 || this.state === "transform";
  }

  isYellow() { return false; }

  noTransition() { return this.superOn; }

  togglePowerForm(input, ctx) {
    const alternate = input.transform ? "hyperKnuckles" : input.power ? "electricKnuckles" : null;
    if (this.superOn && alternate) {
      this.animPrefix = this.animPrefix === alternate ? "superKnuckles" : alternate;
      ctx.toast?.(this.formLabel);
    } else {
      this.toggleSuperForm(ctx, "KNUCKLES", FORMS.superKnuckles.color);
      this.animPrefix = this.superOn ? "superKnuckles" : "knuckles";
    }
    this.auraColor = FORMS[this.animPrefix]?.color;
    if (this.superOn) {
      this.playAction("transform");
      ctx.knucklesFx?.(this, "transform");
    }
  }

  updateSpinDash(dt, input, ctx) {
    const b = this.body;
    const canSpin = this.superOn && b.grounded && this.hurtLock <= 0 && !this.dead && !this.carriedBy;
    if (canSpin && input.down && input.transform) {
      if (!this.spinCharge) ctx.audio.spindash(0.55);
      this.spinCharge += dt;
      b.gsp = b.vx = 0;
      b.crouchLock = true;
      input.jumpPressed = input.jump = false;
      return true;
    }
    if (this.spinCharge > 0) {
      if (canSpin) {
        b.gsp = b.facing * b.max * (1.15 + Math.min(0.55, this.spinCharge));
        b.vx = b.gsp;
        b.rolling = true;
        ctx.audio.spindash(1);
        ctx.knucklesFx?.(this, "dash");
      }
      b.crouchLock = false;
      this.spinCharge = 0;
    }
    return false;
  }

  quake(ctx) {
    const impact = this.diving;
    this.diving = false;
    this.quakeCd = 0.9;
    this.quakeT = 0.3;
    ctx.quake?.(this, this.superOn ? 150 : 110, impact);
  }

  get punching() {
    return this.punchT > 0.08 && this.punchT < 0.24;
  }

  before(dt, input, ctx) {
    const b = this.body;
    if (input.superPressed && !this.dead) {
      this.togglePowerForm(input, ctx);
      input.transform = input.transformPressed = input.power = input.powerPressed = false;
    }
    if (this.quakeCd > 0) this.quakeCd -= dt;
    if (this.quakeT > 0) this.quakeT -= dt;
    if (this.punchT > 0) this.punchT -= dt;
    if (this.updateSpinDash(dt, input, ctx)) return;
    if (input.transformPressed && !this.dead && this.hurtLock <= 0 && this.quakeCd <= 0 && !this.carriedBy && b.mode !== "climb") {
      if (b.grounded) this.quake(ctx);
      else if (!this.diving) {
        // Straight down, fists first; the quake goes off on landing.
        this.diving = true;
        b.mode = "air";
        b.gravityScale = 1;
        b.vx *= 0.2;
        b.gsp = b.vx;
        ctx.audio.airDash();
        ctx.fx?.("spark", b.x, b.y - 14, 8, 0xff6644);
      }
    }
    if (this.diving) {
      if (b.mode !== "air" || this.dead) this.diving = false;
      else {
        b.vy = Math.max(b.vy, 640);
        b.vx *= 0.9;
        b.rolling = true;
        input.jumpPressed = false;
        return;
      }
    }
    if (input.powerPressed && !this.dead && ctx.tryPairFly?.(this)) {
      return;
    }
    if (b.grounded && input.powerPressed && b.mode !== "glide" && b.mode !== "climb") {
      this.punchT = 0.32;
      this.punched = false;
      b.gsp = b.facing * Math.max(Math.abs(b.gsp), 210);
      b.vx = b.gsp;
      ctx.audio.knucklesPunch();
      ctx.fx?.("spark", b.x + b.facing * 14, b.y - 14, 7, 0xff5544);
      ctx.teamLaunch?.(this);
      if (this.superOn) ctx.knucklesFx?.(this, "punch");
    }
    if (!b.grounded && b.mode === "air" && input.power && this.hurtLock <= 0 && !this.dead) {
      b.mode = "glide";
      b.rolling = false;
      ctx.audio.glide();
    }
    if (b.mode === "glide") {
      if (!input.power) {
        b.mode = "air";
        b.gravityScale = 1;
      } else {
        b.gravityScale = 0;
        b.vx = b.facing * b.glide * (this.superOn ? 1.4 : 1);
        b.vy = b.glideDrop;
        b.gsp = b.vx;
      }
    }
    if (b.mode === "climb") {
      b.gravityScale = 0;
      b.vx = 0;
      b.gsp = 0;
      if (input.up) b.vy = -b.climb;
      else if (input.down) b.vy = b.climb;
      else b.vy = 0;
      // Up is also the jump key, so jumping off a wall needs the direction away from it.
      const away = b.facing > 0 ? input.left : input.right;
      if (input.jumpPressed && (away || !input.up)) {
        b.mode = "air";
        b.gravityScale = 1;
        b.facing *= -1;
        b.vx = b.facing * 170;
        b.vy = -b.jumpV * 0.75;
        b.gsp = b.vx;
        input.jumpPressed = false;
      }
    }
  }

  after(dt, input, ctx) {
    const b = this.body;
    if (this.diving && b.grounded) this.quake(ctx);
    if (b.mode === "glide" && b.wallHit) {
      if (b.wallHit.kind === "climb") {
        b.mode = "climb";
        b.gravityScale = 0;
        b.vx = 0;
        b.vy = 0;
        const w = b.wallHit;
        b.x = b.facing > 0 ? w.x - b.w * 0.4 : w.x + w.w + b.w * 0.4;
        ctx.audio.grab();
      } else {
        b.mode = "air";
        b.gravityScale = 1;
        b.vx = 0;
        b.vy = 40;
      }
    }
    if (b.mode === "climb") {
      const probeX = b.x + b.facing * (b.w * 0.5 + 3);
      const probe = ctx.world.pointSolid(probeX, b.y - 14) || ctx.world.pointSolid(probeX, b.y - 26);
      const below = !probe && ctx.world.pointSolid(probeX, b.y + 2);
      if (below && below.kind === "climb" && input.up) {
        // Reached the top while climbing: pull up onto it instead of letting go.
        let top = b.y + 2;
        while (top > b.y - 30 && ctx.world.pointSolid(probeX, top - 1)) top -= 1;
        b.x = probeX + b.facing * 4;
        b.y = top - 1;
        b.vx = 0;
        b.vy = 0;
        b.gsp = 0;
        b.mode = "air";
        b.gravityScale = 1;
        ctx.audio.grab();
      } else if (!probe || (probe.kind !== "climb" && probe.kind !== "metal")) {
        b.mode = "air";
        b.gravityScale = 1;
      }
      if (probe && probe.kind === "metal") {
        // Slippery metal: leave the wall.
        b.mode = "air";
        b.gravityScale = 1;
        b.vy = 30;
      }
    }
    if (b.grounded && (b.mode === "glide" || b.mode === "climb")) {
      b.mode = "ground";
      b.gravityScale = 1;
    }
    if (this.punching && !this.punched) {
      this.punched = true;
      ctx.punch(b);
    }
  }

  pickState(input) {
    const b = this.body;
    if (this.dead || this.hurtLock > 0.05) return super.pickState(input);
    if (this.superOn) {
      if (this.actionPlaying("transform")) return "transform";
      if (this.spinCharge > 0) return "spinCharge";
      if (this.diving) return "dive";
      if (this.quakeT > 0 && b.grounded) return "quakePose";
      if (b.mode === "glide") return "glide";
      if (b.mode === "air" && b.jumpWindow > 0) return "jump";
      const state = super.pickState(input);
      if (state === "brake") return "run";
      if (state === "land" || state === "look" || state === "crouch") return "idle";
    }
    if (this.diving) return "roll";
    if (this.quakeT > 0 && b.grounded) return "punch";
    if (this.punchT > 0 && b.grounded) return "punch";
    if (b.mode === "glide") return b.vy > 70 ? "glideDown" : "glide";
    if (b.mode === "climb") return "climb";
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
