import assert from "node:assert/strict";
import test from "node:test";
import { KnucklesController } from "../src/characters/KnucklesController.js";
import { SonicController } from "../src/characters/SonicController.js";
import { TailsController } from "../src/characters/TailsController.js";
import { CollisionManager } from "../src/managers/CollisionManager.js";
import { stepLoop } from "../src/physics/LoopController.js";
import { createBody, stepBody } from "../src/physics/PhysicsEngine.js";
import { statsFor } from "../src/gameConfig.js";

function flatWorld(width = 800, surface = 200) {
  const world = new CollisionManager();
  const top = new Array(width).fill(0);
  const bot = new Array(width).fill(40);
  world.add({ x: 0, y: surface, w: width, h: 48, top, bot, kind: "solid" });
  return world;
}

function stats() {
  return statsFor("sonic");
}

function frames(body, world, input, seconds, frame = 1 / 60) {
  let t = 0;
  while (t < seconds) {
    stepBody(body, frame, world, input);
    t += frame;
  }
}

test("ground acceleration is progressive and then friction stops the run", () => {
  const world = flatWorld();
  const body = createBody(stats(), 40, 200);
  const input = { right: true, left: false, jump: false, jumpPressed: false, down: false };
  frames(body, world, input, 0.25);
  const mid = body.gsp;
  assert.ok(mid > 80 && mid < body.max, `speed ${mid} should still be climbing`);
  frames(body, world, input, 1.2);
  assert.ok(Math.abs(body.gsp - body.max) < 8, `expected max, got ${body.gsp}`);
  input.right = false;
  frames(body, world, input, 1.4);
  assert.ok(Math.abs(body.gsp) < 12, `expected a stop, got ${body.gsp}`);
});

test("holding jump reaches higher than a tap", () => {
  function apex(hold) {
    const world = flatWorld();
    const body = createBody(stats(), 40, 200);
    const input = { right: false, left: false, jump: true, jumpPressed: true, down: false };
    stepBody(body, 1 / 60, world, input);
    input.jumpPressed = false;
    input.jump = hold;
    let peak = body.y;
    for (let i = 0; i < 90; i++) {
      stepBody(body, 1 / 60, world, input);
      peak = Math.min(peak, body.y);
    }
    return 200 - peak;
  }
  const held = apex(true);
  const tapped = apex(false);
  assert.ok(held > tapped + 15, `held ${held} should beat tap ${tapped}`);
});

test("a second jump press gives one air jump and landing restores it", () => {
  const world = flatWorld();
  for (const kind of ["sonic", "tails", "knuckles"]) {
    const body = createBody(statsFor(kind), 200, 200);
    const pressJump = () => stepBody(body, 1 / 60, world, { jump: true, jumpPressed: true });

    for (let attempt = 0; attempt < 2; attempt++) {
      assert.ok(pressJump(), kind);
      frames(body, world, { jump: true }, 0.12);
      assert.equal(body.airJumpUsed, false, kind);
      stepBody(body, 1 / 60, world, {});
      const oldVY = body.vy;
      const oldVX = body.vx;
      assert.ok(pressJump(), kind);
      assert.ok(body.vy < oldVY - 50, kind);
      assert.equal(body.vx, oldVX, kind);
      assert.equal(body.airJumpUsed, true, kind);
      stepBody(body, 1 / 60, world, {});
      assert.equal(pressJump(), false, kind);
      frames(body, world, {}, 1.5);
      assert.equal(body.grounded, true, kind);
    }
  }
});

test("walking off a ledge leaves one air jump available", () => {
  const world = flatWorld(200);
  const body = createBody(stats(), 190, 200);
  body.gsp = 280;
  frames(body, world, { right: true }, 0.20);
  assert.equal(body.grounded, false);
  assert.equal(body.coyoteT, 0);
  assert.ok(body.vy > 0);

  const jump = { jump: true, jumpPressed: true };
  assert.equal(stepBody(body, 1 / 60, world, jump), true);
  assert.ok(body.vy < 0);
  stepBody(body, 1 / 60, world, {});
  assert.equal(stepBody(body, 1 / 60, world, jump), false);
});

test("a downhill slope speeds the runner up without input", () => {
  const world = new CollisionManager();
  const w = 500;
  const top = [];
  const bot = [];
  for (let x = 0; x < w; x++) {
    top.push(Math.floor(x * 0.8));
    bot.push(top[x] + 30);
  }
  world.add({ x: 0, y: 100, w, h: 260, top, bot, kind: "solid" });
  const body = createBody(stats(), 20, 100 + top[20]);
  body.grounded = true;
  const input = { right: false, left: false, jump: false, jumpPressed: false };
  frames(body, world, input, 0.8);
  assert.ok(body.gsp > 70, `downhill gsp ${body.gsp}`);
});

test("a wall stops a fast run", () => {
  const world = flatWorld();
  world.addBox(220, 160, 30, 80, "solid");
  const body = createBody(stats(), 40, 200);
  body.gsp = 400;
  body.vx = 400;
  const input = { right: true, left: false, jump: false, jumpPressed: false };
  stepBody(body, 0.6, world, input);
  assert.ok(body.x < 220, `passed the wall at ${body.x}`);
});

test("loop completes with speed and drops when too slow on the upper half", () => {
  const loop = { cx: 300, groundY: 200, r: 50, minSpeed: 200, fallSpeed: 140 };
  const fast = createBody(stats(), 250, 200);
  fast.mode = "loop";
  fast.loop = loop;
  fast.loopT = 0;
  fast.loopDir = 1;
  fast.gsp = 320;
  fast.grounded = false;
  let guard = 0;
  while (fast.mode === "loop" && guard++ < 400) stepLoop(fast, 1 / 60);
  assert.equal(fast.mode, "ground");
  assert.ok(fast.x > loop.cx, `exit x ${fast.x}`);

  const slow = createBody(stats(), 250, 200);
  slow.mode = "loop";
  slow.loop = loop;
  slow.loopT = 0;
  slow.loopDir = 1;
  slow.gsp = 100;
  slow.grounded = false;
  let fell = false;
  for (let i = 0; i < 120 && slow.mode === "loop"; i++) {
    const r = stepLoop(slow, 1 / 60);
    if (r === "fall") fell = true;
  }
  assert.ok(fell, "slow runner should leave the loop");
  assert.equal(slow.mode, "air");
});

test("two frame rates stay close on the same flat run", () => {
  function run(frame) {
    const world = flatWorld();
    const body = createBody(stats(), 30, 200);
    const input = { right: true, left: false, jump: false, jumpPressed: false };
    let t = 0;
    while (t < 1) {
      stepBody(body, frame, world, input);
      t += frame;
    }
    return body.x;
  }
  const a = run(1 / 60);
  const b = run(1 / 144);
  assert.ok(Math.abs(a - b) < 8, `60Hz ${a} vs 144Hz ${b}`);
});

test("jumping on an uphill slope with right+jump goes up-right, and left+jump goes up-left", () => {
  const world = new CollisionManager();
  const w = 400;
  const top = [];
  const bot = [];
  for (let x = 0; x < w; x++) {
    top.push(Math.floor(200 - x * 0.45));
    bot.push(top[x] + 30);
  }
  world.add({ x: 0, y: 0, w, h: 260, top, bot, kind: "solid" });

  const bRight = createBody(stats(), 120, top[120]);
  bRight.grounded = true;
  bRight.angle = -0.42;
  stepBody(bRight, 1 / 60, world, { right: true, left: false, jump: true, jumpPressed: true, down: false });
  assert.ok(bRight.vx > 100 && bRight.vy < -200, `expected up-right jump, got vx=${bRight.vx} vy=${bRight.vy}`);

  const bLeft = createBody(stats(), 120, top[120]);
  bLeft.grounded = true;
  bLeft.angle = 0.42;
  stepBody(bLeft, 1 / 60, world, { right: false, left: true, jump: true, jumpPressed: true, down: false });
  assert.ok(bLeft.vx < -100 && bLeft.vy < -200, `expected up-left jump, got vx=${bLeft.vx} vy=${bLeft.vy}`);
});

test("a runner standing still on an uphill slope can walk up it, both ways", () => {
  for (const [ch, slopeK] of [["sonic", 0.45], ["knuckles", 0.45], ["tails", 0.6]]) {
    for (const dir of [1, -1]) {
      const world = new CollisionManager();
      const w = 600;
      const top = [];
      const bot = [];
      for (let x = 0; x < w; x++) {
        // dir 1: ground rises to the right. dir -1: ground rises to the left.
        top.push(Math.floor(dir > 0 ? 300 - x * slopeK : 300 - (w - x) * slopeK));
        bot.push(top[x] + 30);
      }
      world.add({ x: 0, y: 0, w, h: 400, top, bot, kind: "solid" });
      const x0 = 300;
      const body = createBody(statsFor(ch), x0, top[x0]);
      body.grounded = true;
      body.gsp = -dir * 8; // the slope has just pulled it back a little, as after a landing
      const input = { right: dir > 0, left: dir < 0, jump: false, jumpPressed: false, down: false };
      frames(body, world, input, 1.0);
      const moved = (body.x - x0) * dir;
      assert.ok(moved > 60, `${ch} dir ${dir}: moved only ${moved.toFixed(1)} px uphill`);
    }
  }
});

test("a wall hit during a frame is still reported at the end of that frame", () => {
  const world = flatWorld();
  world.addBox(220, 140, 26, 100, "climb");
  const body = createBody(statsFor("knuckles"), 150, 170);
  body.grounded = false;
  body.mode = "glide";
  body.gravityScale = 0;
  let hit = null;
  for (let i = 0; i < 60 && !hit; i++) {
    body.vx = 195;
    body.vy = 0;
    body.gsp = 195;
    stepBody(body, 1 / 60, world, { right: true });
    hit = body.wallHit;
  }
  assert.ok(hit && hit.kind === "climb", "gliding into a climb wall must report the wall");
});

test("Sonic teleports immediately, can move on the next update and can chain warps", () => {
  const body = createBody(stats(), 200, 200);
  const sonic = new SonicController(body, null);
  const warps = [];
  const ctx = {
    world: flatWorld(),
    audio: { teleport() {} },
    teleportFx: (_who, from, to) => warps.push([from, to]),
  };
  const tick = (input) => sonic.update(1 / 60, input, ctx);

  tick({ teleport: true, right: true });
  assert.equal(body.x, 320);
  tick({ teleport: true, right: true });
  assert.ok(body.x > 320, "holding the direction should resume running");
  assert.equal(warps.length, 1);
  tick({ teleport: true, left: true });
  assert.equal(warps.length, 2, "a second warp can start while the first effect is still visible");
  assert.ok(body.x > 200 && body.x < 201);
  assert.equal(body.control, true);
});

test("teleport stops above thin terrain in either form and cannot cross walls", () => {
  const body = createBody(stats(), 120, 150);
  body.grounded = false;
  const sonic = new SonicController(body, null);
  const world = new CollisionManager();
  world.addBox(0, 200, 800, 1);
  world.addBox(175, 100, 1, 60);
  const ctx = { world };
  for (const superOn of [false, true]) {
    sonic.superOn = superOn;
    const vertical = sonic.teleportSpot(0, 1, ctx);
    const diagonal = sonic.teleportSpot(-1, 1, ctx);
    const horizontal = sonic.teleportSpot(1, 0, ctx);
    assert.ok(vertical && vertical.y > 199 && vertical.y <= 200);
    assert.ok(diagonal && diagonal.y > 199 && diagonal.y <= 200);
    assert.ok(horizontal && horizontal.x > 167 && horizontal.x <= 168);
  }

  body.y = 200;
  body.grounded = true;
  assert.equal(sonic.teleportSpot(0, 1, ctx), null);
});

test("Super Sonic can warp 280 px in open space, including diagonally", () => {
  const body = createBody(stats(), 300, 300);
  body.grounded = false;
  const sonic = new SonicController(body, null);
  const ctx = { world: new CollisionManager() };

  assert.equal(sonic.teleportSpot(1, 0, ctx).x, 420);
  sonic.superOn = true;
  assert.equal(sonic.teleportSpot(1, 0, ctx).x, 580);
  const spot = sonic.teleportSpot(1, -1, ctx);
  assert.ok(Math.abs(Math.hypot(spot.x - body.x, spot.y - body.y) - 280) < 0.001);
});

test("one-way platforms stop downward warps and accept landings at fractional x", () => {
  const body = createBody(stats(), 120, 150);
  body.grounded = false;
  body.mode = "air";
  const sonic = new SonicController(body, null);
  const world = flatWorld();
  const platform = world.addBox(80.25, 170, 100, 12, "platform");
  assert.equal(sonic.teleportSpot(0, 1, { world }).y, 170);
  body.y = 185;
  assert.ok(sonic.teleportSpot(0, -1, { world }).y < 170);

  body.y = 150;
  body.vy = 500;
  stepBody(body, 1 / 30, world, {});
  assert.equal(body.y, 170);
  assert.equal(body.rider, platform);
});

test("a low obstruction at the side of Sonic's feet stops an air warp", () => {
  const world = new CollisionManager();
  world.addBox(160, 148, 1, 1);
  const body = createBody(stats(), 120, 150);
  body.grounded = false;
  const sonic = new SonicController(body, null);
  assert.equal(sonic.teleportSpot(1, 0, { world }).x, 153);
});

test("a grounded warp follows a gentle rise across adjoining tiles", () => {
  const world = new CollisionManager();
  world.addBox(0, 200, 100, 24);
  const top = Array.from({ length: 100 }, (_, x) => Math.max(0, 10 - Math.floor(x / 2)));
  world.add({ x: 98, y: 189, w: 100, h: 24, top, bot: top.map(() => 23) });
  const sonic = new SonicController(createBody(stats(), 40, 200), null);
  assert.deepEqual(sonic.teleportSpot(1, 0, { world }), { x: 160, y: 189, grounded: true });
});

test("a fast fall lands on the first surface crossed for all three characters", () => {
  const world = flatWorld(800, 202);
  const platform = world.addBox(80.25, 200, 100, 1, "platform");
  for (const kind of ["sonic", "tails", "knuckles"]) {
    const body = createBody(statsFor(kind), 120, 199.75);
    body.mode = "air";
    body.grounded = false;
    body.vy = body.maxFall;
    stepBody(body, 1 / 250, world, {});
    assert.equal(body.y, 200, kind);
    assert.equal(body.rider, platform, kind);
  }
});

test("Dark Tails warps only while transformed and stops at a solid wall", () => {
  const world = flatWorld();
  world.addBox(170, 150, 1, 50);
  const tails = new TailsController(createBody(statsFor("tails"), 120, 200), null);
  const ctx = { world, audio: { teleport() {}, superOff() {} } };
  const tick = input => tails.update(1 / 60, input, ctx);
  tick({ teleport: true });
  tick({ teleport: true, right: true });
  assert.ok(tails.body.x < 121);
  tick({ superPressed: true, teleport: true, right: true });
  assert.equal(tails.animPrefix, "darkTails");
  assert.ok(tails.body.x > 162 && tails.body.x <= 163);
  tick({ superPressed: true });
  assert.equal(tails.animPrefix, "tails");
});

test("Knuckles can switch powered palettes without stacking Super stats and can release a spin dash", () => {
  const knuckles = new KnucklesController(createBody(statsFor("knuckles"), 120, 200), null);
  const normalSpeed = knuckles.body.max;
  const ctx = { world: flatWorld(), audio: { spindash() {}, superOff() {} } };
  const tick = input => knuckles.update(1 / 60, input, ctx);
  tick({ superPressed: true });
  const poweredSpeed = knuckles.body.max;
  tick({ superPressed: true, power: true });
  assert.equal(knuckles.animPrefix, "electricKnuckles");
  tick({ superPressed: true, transform: true });
  assert.equal(knuckles.animPrefix, "hyperKnuckles");
  assert.equal(knuckles.body.max, poweredSpeed);
  tick({ down: true, transform: true, transformPressed: true });
  assert.equal(knuckles.body.gsp, 0);
  tick({});
  assert.ok(knuckles.body.rolling && knuckles.body.gsp > poweredSpeed);
  tick({ superPressed: true });
  assert.equal(knuckles.body.max, normalSpeed);
});

test("descending a climb wall stops at the solid floor", () => {
  const world = flatWorld();
  world.addBox(120, 80, 30, 120, "climb");
  const body = createBody(statsFor("knuckles"), 114, 185);
  body.mode = "climb";
  body.grounded = false;
  body.gravityScale = 0;
  body.vy = 190;
  frames(body, world, { down: true }, 0.3);
  assert.equal(body.y, 200);
  assert.equal(body.mode, "ground");
  assert.equal(body.gravityScale, 1);
});

function sonicCtx() {
  const noop = () => {};
  return {
    world: flatWorld(),
    audio: new Proxy({}, { get: () => noop }),
    toast: noop,
    fx: noop,
    onSuper: noop,
    kameStart: noop,
    kameCancel: noop,
    fired: [],
    kameFire(who, charge) { this.fired.push({ dir: who.body.facing, charge }); },
  };
}

test("Kamehameha turns to the last arrow pressed, even while Sonic still slides the other way", () => {
  const body = createBody(stats(), 400, 200);
  const sonic = new SonicController(body, null);
  const ctx = sonicCtx();
  const tick = (input, n = 1) => { for (let i = 0; i < n; i++) sonic.update(1 / 60, input, ctx); };

  tick({ power: true, powerPressed: true });
  tick({ power: true }, 30); // charging
  assert.ok(sonic.kame, "holding E charges a Kamehameha");
  tick({ power: true, left: true }, 40); // runs left while charging
  assert.ok(body.gsp < -10, "Sonic is moving left");
  assert.equal(body.facing, -1);
  tick({ power: true, right: true }, 2); // right pressed: he still slides left
  assert.ok(body.gsp < 0, "still sliding left");
  assert.equal(body.facing, 1, "the ball must face right at once");
  tick({ right: true }); // E let go
  assert.equal(ctx.fired.length, 1);
  assert.equal(ctx.fired[0].dir, 1, "fired to the right");
});

test("F cycles plain -> Super -> Red -> plain, and T held charges the aura", () => {
  const body = createBody(stats(), 400, 200);
  const sonic = new SonicController(body, null);
  const ctx = sonicCtx();
  const tick = (input, n = 1) => { for (let i = 0; i < n; i++) sonic.update(1 / 60, input, ctx); };
  const baseMax = body.max;

  tick({ super: true, superPressed: true });
  tick({}, 5);
  assert.ok(sonic.superOn && !sonic.redOn, "1st press: Super Sonic");
  tick({ super: true, superPressed: true });
  tick({}, 5);
  assert.ok(sonic.superOn && sonic.redOn, "2nd press: Red Sonic");
  assert.ok(body.max > baseMax);

  tick({ aura: true }, 90); // T held: the aura grows
  assert.equal(sonic.auraCharge, 1, "T held fills the aura");
  tick({}, 60); // T let go: the aura falls back
  tick({ super: true, superPressed: true });
  tick({}, 5);
  assert.ok(!sonic.superOn && !sonic.redOn, "3rd press: plain Sonic");
  assert.ok(Math.abs(body.max - baseMax) < 1e-6, "speed back to normal");
  assert.equal(sonic.auraCharge, 0);
});

test("T held on plain Sonic turns him Super and grows the aura", () => {
  const sonic = new SonicController(createBody(stats(), 400, 200), null);
  const ctx = sonicCtx();
  for (let i = 0; i < 30; i++) sonic.update(1 / 60, { aura: true }, ctx);
  assert.ok(sonic.superOn && !sonic.redOn);
  assert.ok(sonic.auraPowering && sonic.auraCharge > 0.3);
});

test("Red Sonic charges his Kamehameha three times faster", () => {
  const charge = (red) => {
    const sonic = new SonicController(createBody(stats(), 400, 200), null);
    const ctx = sonicCtx();
    const tick = (input, n = 1) => { for (let i = 0; i < n; i++) sonic.update(1 / 60, input, ctx); };
    tick({ super: true, superPressed: true }); tick({}, 2);
    if (red) { tick({ super: true, superPressed: true }); tick({}, 2); }
    assert.equal(sonic.redOn, red);
    tick({ power: true, powerPressed: true });
    tick({ power: true }, 120); // 2 s held
    return sonic.kame.t;
  };
  const normal = charge(false);
  const red = charge(true);
  assert.ok(Math.abs(red - normal * 3) < 0.2, `red ${red} vs super ${normal}`);
});

test("Knuckles stops almost at once when he lets go of the walk key", () => {
  const world = flatWorld();
  const body = createBody(statsFor("knuckles"), 40, 200);
  const input = { right: true, left: false, jump: false, jumpPressed: false, down: false };
  frames(body, world, input, 1.2);
  assert.ok(body.gsp > 200, `should be at full walking speed, got ${body.gsp}`);
  input.right = false;
  const x0 = body.x;
  frames(body, world, input, 0.1);
  assert.equal(body.gsp, 0, "no sliding once the key is released");
  assert.ok(body.x - x0 < 12, `slid ${body.x - x0}px after release`);
});
