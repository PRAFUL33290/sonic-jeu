import { VIEW_H, VIEW_W } from "../gameConfig.js";

export class CameraManager {
  constructor(camera, level) {
    this.camera = camera;
    this.level = level;
    this.look = 0;
    this.ylook = 0;
    this.lock = null;
  }

  targetFor(bodies, input) {
    const list = Array.isArray(bodies) ? bodies.filter(Boolean) : [bodies].filter(Boolean);
    const lead = list[0];
    if (!lead) return { tx: 0, ty: 0 };
    if (this.lock) {
      return {
        tx: this.lock.x + this.lock.w / 2 - VIEW_W / 2,
        ty: this.lock.y + this.lock.h / 2 - VIEW_H / 2,
      };
    }
    let focusX = lead.x;
    let focusY = lead.y;
    if (list.length > 1) {
      const near = list.filter((b) => Math.abs(b.x - lead.x) < VIEW_W * 0.72);
      if (near.length > 1) {
        focusX = near.reduce((acc, b) => acc + b.x, 0) / near.length;
        const maxY = Math.max(...near.map((b) => b.y));
        const minY = Math.min(...near.map((b) => b.y));
        focusY = maxY * 0.72 + minY * 0.28;
      }
    }
    const tx = focusX + this.look - VIEW_W * 0.42;
    // Anchor the ground near the bottom of the screen (80% down), while rising smoothly on hills/jumps.
    const ty = focusY - VIEW_H * 0.80 + this.ylook;
    return { tx, ty };
  }

  clamp(x, y) {
    const maxX = Math.max(0, this.level.width - VIEW_W);
    const maxY = Math.max(0, this.level.height - VIEW_H);
    return {
      x: Math.max(0, Math.min(maxX, x)),
      y: Math.max(0, Math.min(maxY, y)),
    };
  }

  snap(bodies) {
    const { tx, ty } = this.targetFor(bodies, {});
    const c = this.clamp(tx, ty);
    this.camera.scrollX = c.x;
    this.camera.scrollY = c.y;
  }

  update(dt, bodies, input = {}) {
    const list = Array.isArray(bodies) ? bodies.filter(Boolean) : [bodies].filter(Boolean);
    const lead = list[0];
    if (!lead) return;
    if (!this.lock) {
      const ahead = Math.max(-200, Math.min(200, lead.vx)) * 0.38;
      this.look += (ahead - this.look) * Math.min(1, dt * 3);
      const up = input.up && !input.jump && lead.grounded && Math.abs(lead.gsp) < 20 ? -44 : 0;
      const down = input.down && lead.grounded && Math.abs(lead.gsp) < 20 ? 32 : 0;
      this.ylook += (up + down - this.ylook) * Math.min(1, dt * 2.5);
    }
    const { tx, ty } = this.targetFor(list, input);
    const cam = this.camera;
    const kx = Math.min(1, dt * (this.lock ? 4 : 5.5));
    const ky = Math.min(1, dt * (this.lock ? 4 : 6.5));
    const next = this.clamp(
      cam.scrollX + (tx - cam.scrollX) * kx,
      cam.scrollY + (ty - cam.scrollY) * ky,
    );
    cam.scrollX = next.x;
    cam.scrollY = next.y;
  }
}
