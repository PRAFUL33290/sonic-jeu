/** Tile columns measured from the Green Hill sheet, plus runtime boxes. */

export class CollisionManager {
  constructor() {
    this.items = [];
  }

  add(entry) {
    const item = {
      alive: true,
      kind: "solid",
      hazard: null,
      dx: 0,
      dy: 0,
      ...entry,
    };
    this.items.push(item);
    return item;
  }

  addTile(col, frame, x, y, extra = {}) {
    if (!col || col.kind === "decor") return null;
    return this.add({
      x, y, w: frame.w, h: frame.h,
      top: col.top, bot: col.bot,
      kind: col.kind,
      ...extra,
    });
  }

  addBox(x, y, w, h, kind = "solid", extra = {}) {
    const top = new Array(w).fill(0);
    const bot = new Array(w).fill(Math.max(0, h - 1));
    return this.add({ x, y, w, h, top, bot, kind, ...extra });
  }

  /** Solid column at a point. One-way surfaces are ignored. */
  pointSolid(px, py) {
    const x = px;
    const y = py;
    for (const c of this.items) {
      if (!c.alive || c.kind === "oneway" || c.kind === "decor") continue;
      if (x < c.x || x >= c.x + c.w || y < c.y || y >= c.y + c.h) continue;
      const lx = (x - c.x) | 0;
      const t = c.top[lx];
      const b = c.bot[lx];
      if (t < 0) continue;
      const ly = y - c.y;
      if (ly >= t && ly <= b) return c;
    }
    return null;
  }

  /** Clearance for Sonic's upright body at one step of the teleport path. */
  blocksTeleport(x, y, width, previousY, support) {
    const left = x - width / 2;
    const right = x + width / 2;
    const head = y - 30;
    for (const c of this.items) {
      if (!c.alive || c.kind === "decor" || right <= c.x || left >= c.x + c.w ||
          y <= c.y || head >= c.y + c.h) continue;
      const first = Math.max(0, Math.floor(left - c.x));
      const end = Math.min(c.w, Math.ceil(right - c.x));
      const foot = Math.floor(x - c.x);
      const nearTop = c.top[Math.max(0, Math.min(c.w - 1, foot))];
      const followsFloor = support && nearTop >= 0 && Math.abs(c.y + nearTop - y) <= 2;
      for (let col = first; col < end; col++) {
        if (c.top[col] < 0) continue;
        const top = c.y + c.top[col];
        if (c.kind === "oneway" || c.kind === "platform") {
          if (previousY <= top && y > top) return true;
          continue;
        }
        const base = c.y + c.bot[col] + 1;
        // A continuous slope may rise under the sides of the body, including at tile seams.
        const clearance = followsFloor && base >= y ? (col === foot ? 2 : 6) : 0;
        if (y - clearance > top && head < base) return true;
      }
    }
    return false;
  }

  /**
   * Nearest walkable surface around a foot position.
   * maxDown / maxUp are in pixels. One-way surfaces only count from above.
   */
  ground(px, py, maxDown = 14, maxUp = 10) {
    let best = null;
    for (const c of this.items) {
      if (!c.alive || c.kind === "decor") continue;
      if (px < c.x || px >= c.x + c.w) continue;
      const lx = Math.floor(px - c.x);
      const t = c.top[lx];
      if (t < 0) continue;
      const sy = c.y + t;
      const dy = sy - py;
      if (dy > maxDown || dy < -maxUp) continue;
      if ((c.kind === "oneway" || c.kind === "platform") && dy < -3) continue;
      if (!best || Math.abs(dy) < Math.abs(best.dy)) {
        best = { y: sy, dy, c, kind: c.kind };
      }
    }
    return best;
  }
}
