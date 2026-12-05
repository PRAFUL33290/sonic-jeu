/**
 * Semicircle loop. Both ends sit on the ground line, the top is one radius up.
 * Too little speed on the upper half drops the runner inside the loop.
 */

export function tryEnterLoop(body, loops) {
  if (body.mode === "loop" || !body.grounded) return false;
  const speed = body.gsp;
  const dir = Math.sign(speed);
  if (!dir) return false;
  for (const loop of loops) {
    if (Math.abs(speed) < loop.minSpeed) continue;
    const gate = dir > 0 ? loop.cx - loop.r : loop.cx + loop.r;
    if (Math.abs(body.x - gate) > 22) continue;
    if (Math.abs(body.y - loop.groundY) > 22) continue;
    body.mode = "loop";
    body.grounded = false;
    body.loop = loop;
    body.loopT = 0;
    body.loopDir = dir;
    body.rolling = true;
    return true;
  }
  return false;
}

export function stepLoop(body, dt) {
  const loop = body.loop;
  const r = loop.r;
  body.loopT += (Math.abs(body.gsp) / r) * dt;
  const theta = body.loopDir > 0 ? Math.PI + body.loopT : -body.loopT;
  body.x = loop.cx + Math.cos(theta) * r;
  body.y = loop.groundY + Math.sin(theta) * r;
  body.spriteAngle = theta - Math.PI / 2;
  body.vx = -Math.sin(theta) * body.gsp;
  body.vy = Math.cos(theta) * body.gsp * (body.loopDir > 0 ? 1 : -1);
  const upper = body.loopT > 0.55 && body.loopT < Math.PI - 0.55;
  if (upper && Math.abs(body.gsp) < loop.fallSpeed) {
    leave(body);
    return "fall";
  }
  if (body.loopT >= Math.PI) {
    body.mode = "ground";
    body.grounded = true;
    body.rolling = Math.abs(body.gsp) > 80;
    body.x = loop.cx + body.loopDir * (r + 6);
    body.y = loop.groundY;
    body.vx = body.gsp;
    body.vy = 0;
    body.angle = 0;
    body.spriteAngle = 0;
    body.loop = null;
    return "exit";
  }
  return "ride";
}

function leave(body) {
  const theta = body.loopDir > 0 ? Math.PI + body.loopT : -body.loopT;
  const speed = body.gsp;
  body.mode = "air";
  body.grounded = false;
  body.vx = -Math.sin(theta) * speed;
  body.vy = Math.cos(theta) * speed;
  body.angle = 0;
  body.spriteAngle = 0;
  body.loop = null;
  body.gsp = body.vx;
}
