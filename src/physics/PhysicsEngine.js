import { stepLoop, tryEnterLoop } from "./LoopController.js";

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function approach(v, target, delta) {
  if (v < target) return Math.min(target, v + delta);
  return Math.max(target, v - delta);
}

export function createBody(stats, x, y) {
  return {
    x, y,
    vx: 0, vy: 0, gsp: 0, angle: 0, spriteAngle: 0,
    grounded: true,
    mode: "ground",
    w: 14,
    h: 30,
    facing: 1,
    rolling: false,
    crouchLock: false,
    control: true,
    gravityScale: 1,
    inWater: false,
    airJumpUsed: false,
    jumpWindow: 0,
    coyoteT: 0,
    jumpBuf: 0,
    speedMul: 1,
    touchHazard: null,
    wallHit: null,
    ceiling: false,
    crushed: false,
    rider: null,
    loop: null,
    loopT: 0,
    loopDir: 1,
    ...stats,
  };
}

/**
 * Fixed substeps so a 60 Hz and a 144 Hz display play the same.
 * Returns true if a substep used a jump press or a buffered jump.
 */
export function stepBody(body, dt, world, input, loops = []) {
  const step = 1 / 250;
  // Cleared once per frame, not per substep: once a wall has stopped the body, later substeps
  // do not touch it again, and the controller (Knuckles grabbing a wall) must still see the hit.
  body.wallHit = null;
  let left = Math.min(Math.max(dt, 0), 0.05);
  let jumpArmed = !!input.jumpPressed;
  let jumped = false;
  while (left > 0.00001) {
    const h = Math.min(step, left);
    const used = substep(body, h, world, input, loops, jumpArmed);
    if (used) {
      jumpArmed = false;
      jumped = true;
    }
    left -= h;
  }
  return jumped;
}

function substep(body, dt, world, input, loops, jumpArmed) {
  body.ceiling = false;
  body.touchHazard = null;
  body.crushed = false;
  body.rider = null;

  if (body.mode === "dead") {
    body.vy += body.gravity * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    return false;
  }
  if (body.mode === "loop") {
    stepLoop(body, dt);
    return false;
  }
  if (body.mode === "climb") {
    moveFree(body, dt, world);
    if (body.grounded) body.gravityScale = 1;
    return false;
  }

  const water = body.inWater ? 0.5 : 1;
  const max = body.max * body.speedMul * (body.inWater ? 0.55 : 1);
  const grav = body.gravity * body.gravityScale * (body.inWater ? 0.38 : 1);
  let jumped = false;

  if (body.grounded) {
    body.coyoteT = 0.09;
    body.airJumpUsed = false;
  } else if (body.coyoteT > 0) {
    body.coyoteT = Math.max(0, body.coyoteT - dt);
  }

  if (jumpArmed) body.jumpBuf = 0.10;
  else if (body.jumpBuf > 0) body.jumpBuf = Math.max(0, body.jumpBuf - dt);

  if ((body.grounded || body.coyoteT > 0) && body.control && (jumpArmed || body.jumpBuf > 0) && !body.crouchLock && body.mode !== "fly" && body.mode !== "glide") {
    body.coyoteT = 0;
    body.jumpBuf = 0;
    doJump(body, input);
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    return true;
  }
  if (jumpArmed && !body.airJumpUsed && !body.grounded && body.mode === "air" && body.control) {
    body.airJumpUsed = true;
    body.coyoteT = 0;
    body.jumpBuf = 0;
    liftOff(body);
    jumped = true;
  }

  if (body.mode === "fly" || body.mode === "glide") {
    body.vy += grav * dt;
    moveFree(body, dt, world);
    return jumped;
  }

  if (body.grounded && body.control) {
    const left = !!(input.left && !body.crouchLock);
    const right = !!(input.right && !body.crouchLock);
    const slopeAcc = Math.sin(body.angle) * body.slope;
    const keepRoll = body.rolling && (input.down || Math.abs(body.gsp) > 260);
    if (keepRoll) {
      body.gsp = approach(body.gsp, 0, body.rollFriction * dt);
      if (Math.abs(body.gsp) < 36) body.rolling = false;
    } else {
      body.rolling = false;
      // Braking may cross zero. If it stopped at zero, the uphill pull would push the speed
      // back below zero every substep and a runner starting on a slope would never move.
      if (right && !left) {
        if (body.gsp < 0) body.gsp = Math.min(max, body.gsp + body.brake * dt);
        else body.gsp = Math.min(max, body.gsp + body.accel * water * dt);
      } else if (left && !right) {
        if (body.gsp > 0) body.gsp = Math.max(-max, body.gsp - body.brake * dt);
        else body.gsp = Math.max(-max, body.gsp - body.accel * water * dt);
      } else if (Math.abs(body.gsp) < 2 && Math.abs(body.angle) < 0.25) {
        body.gsp = 0;
      } else {
        const stopFric = Math.abs(body.angle) >= 0.25 ? body.friction * 0.35 : body.friction;
        body.gsp = approach(body.gsp, 0, stopFric * dt);
      }
    }
    if (!(Math.abs(body.gsp) < 2 && Math.abs(body.angle) < 0.25 && !left && !right && !keepRoll)) {
      const pushingUphill = (right && slopeAcc < 0) || (left && slopeAcc > 0);
      body.gsp += slopeAcc * (pushingUphill ? 0.15 : 1) * dt;
    }
    const cap = max * 1.75;
    body.gsp = clamp(body.gsp, -cap, cap);
    body.vx = body.gsp * Math.cos(body.angle);
    body.vy = body.gsp * Math.sin(body.angle);
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    resolveWalls(body, world);
    if (!stickGround(body, world)) {
      body.grounded = false;
      body.mode = "air";
    } else if (Math.abs(body.angle) > 1.05 && Math.abs(body.gsp) < 70) {
      body.grounded = false;
      body.mode = "air";
    } else if (loops.length) {
      tryEnterLoop(body, loops);
    }
  } else {
    if (body.control && body.gravityScale > 0 && body.mode !== "hurt") {
      if (input.right && !input.left) body.vx += body.air * water * dt;
      else if (input.left && !input.right) body.vx -= body.air * water * dt;
      else body.vx = approach(body.vx, 0, body.airDrag * 2.2 * dt);
      if (Math.abs(body.vx) > max) {
        const pushing = (input.right && body.vx > 0) || (input.left && body.vx < 0);
        if (!pushing) body.vx = approach(body.vx, Math.sign(body.vx) * max, body.airDrag * dt);
      }
      body.vx = clamp(body.vx, -max * 1.85, max * 1.85);
    }
    body.vy += grav * dt;
    if (body.vy > body.maxFall) body.vy = body.maxFall;
    if (body.jumpWindow > 0) {
      body.jumpWindow -= dt;
      const cut = -Math.abs(body.jumpV) * body.jumpCutRatio;
      if (!input.jump && body.vy < cut) body.vy = cut;
    }
    moveFree(body, dt, world);
  }

  if (body.grounded) {
    const head = body.y - body.h;
    if (world.pointSolid(body.x, head) || world.pointSolid(body.x, head + 2)) {
      body.crushed = true;
    }
  }
  return jumped;
}

function doJump(body, input = {}) {
  const a = body.angle || 0;
  const tx = Math.cos(a);
  // Jump cleanly upward while keeping horizontal momentum; never kick backwards on uphill slopes.
  let vx = tx * body.gsp;
  const minDirSpeed = body.max * 0.55 * (body.inWater ? 0.6 : 1);
  if (input.right && !input.left) {
    vx = Math.max(vx, minDirSpeed);
  } else if (input.left && !input.right) {
    vx = Math.min(vx, -minDirSpeed);
  }
  body.vx = vx;
  liftOff(body);
}

function liftOff(body) {
  body.vy = -body.jumpV * (body.inWater ? 0.6 : 1);
  body.grounded = false;
  body.mode = "air";
  body.rolling = true;
  body.jumpWindow = 0.2;
  body.h = 18;
}

function moveFree(body, dt, world) {
  const previousY = body.y;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  resolveWalls(body, world);
  resolveCeiling(body, world);
  if (body.vy >= 0) tryLand(body, world, previousY);
  else body.grounded = false;
}

function stickGround(body, world) {
  const spread = 6;
  const left = world.ground(body.x - spread, body.y, 16, 14);
  const right = world.ground(body.x + spread, body.y, 16, 14);
  if (!left && !right) return false;
  if (left && right) {
    body.y = (left.y + right.y) / 2;
    body.angle = Math.atan2(right.y - left.y, spread * 2);
    body.rider = left.c.kind === "platform" ? left.c : right.c.kind === "platform" ? right.c : null;
    const hazard = left.c.hazard || right.c.hazard;
    if (hazard) body.touchHazard = hazard;
  } else {
    const hit = left || right;
    body.y = hit.y;
    body.rider = hit.c.kind === "platform" ? hit.c : null;
    if (hit.c.hazard) body.touchHazard = hit.c.hazard;
  }
  body.grounded = true;
  body.mode = "ground";
  body.spriteAngle = body.angle;
  return true;
}

function tryLand(body, world, previousY) {
  // Check the full downward step before looking for nearby ground at its end.
  const crossed = world.ground(body.x, previousY, body.y - previousY, 0);
  const hit = crossed || world.ground(body.x, body.y, 14, 4);
  if (!hit) return;
  if (!crossed && hit.dy < 0 && (hit.kind === "oneway" || hit.kind === "platform")) return;
  if (!crossed && hit.dy < -2 && body.vy < 40) return;
  body.y = hit.y;
  const spread = 6;
  const left = world.ground(body.x - spread, body.y, 8, 8);
  const right = world.ground(body.x + spread, body.y, 8, 8);
  const angle = left && right ? Math.atan2(right.y - left.y, spread * 2) : 0;
  body.angle = angle;
  body.spriteAngle = angle;
  const tx = Math.cos(angle);
  const ty = Math.sin(angle);
  // Vertical speed only partly becomes slope speed, so a landing does not fire you back down the hill.
  body.gsp = clamp(body.vx * tx + body.vy * ty * 0.25, -body.max * 1.45, body.max * 1.45);
  body.vx = body.gsp * tx;
  body.vy = body.gsp * ty;
  body.grounded = true;
  body.airJumpUsed = false;
  body.mode = "ground";
  body.rider = hit.c.kind === "platform" ? hit.c : null;
  if (hit.c.hazard) body.touchHazard = hit.c.hazard;
  if (Math.abs(body.gsp) < 260) body.rolling = false;
}

function resolveWalls(body, world) {
  const dir = Math.sign(body.vx) || Math.sign(body.gsp);
  if (!dir) return;
  const r = body.w / 2;
  // Probe above slope height when grounded so uphill slopes never trigger false wall stops!
  const lowY = body.grounded ? body.y - 16 : body.y - 10;
  const highY = body.y - body.h + 5;
  for (let i = 0; i < 8; i++) {
    const px = body.x + dir * (r + 0.5);
    const hit = world.pointSolid(px, lowY) || world.pointSolid(px, highY);
    if (!hit) return;
    body.x -= dir * 0.5;
    body.wallHit = hit;
    if (Math.sign(body.vx) === dir) body.vx = 0;
    if (Math.sign(body.gsp) === dir) body.gsp = 0;
  }
}

function resolveCeiling(body, world) {
  if (body.vy >= 0) return;
  const head = body.y - body.h;
  const hit = world.pointSolid(body.x - 3, head) || world.pointSolid(body.x + 3, head);
  if (!hit) return;
  body.ceiling = true;
  body.vy = Math.max(0, body.vy);
  for (let i = 0; i < 8; i++) {
    if (!world.pointSolid(body.x, body.y - body.h)) break;
    body.y += 0.5;
  }
}
