/**
 * Crater carving on a tile collider: only the columns inside the blast circle lose earth.
 *
 * A collider column is one solid span, from `top[col]` to `bot[col]` (pixels below the collider's y).
 * The blast is a circle (cx, cy, r) in world coordinates. In each column it crosses, everything
 * above the bottom of the circle goes away: the surface drops to the bottom of the crater.
 * If the crater goes past the bottom of the span, the column becomes empty (top = -1).
 *
 * `floorDepth` (optional) lets the earth go deeper than the collider: Green Hill tiles sit on
 * a painted soil fill with no collision of its own, so the bottom-most tiles pass the soil's
 * depth here. The crater then keeps a floor instead of opening a bottomless pit.
 *
 * The collider's `top` / `bot` arrays are shared between every tile of the same kind, so the
 * first carve gives this collider its own copies.
 *
 * Returns the carved columns as world points { x, y } (the new surface), or [] if none.
 */
export function carveCollider(collider, cx, cy, r, floorDepth = null) {
  const { x, y, w } = collider;
  if (r <= 0 || x >= cx + r || x + w <= cx - r) return [];
  let top = collider.top;
  let bot = collider.bot;
  const carved = [];
  const first = Math.max(0, Math.floor(cx - r - x));
  const end = Math.min(w, Math.ceil(cx + r - x));
  for (let col = first; col < end; col++) {
    const t = top[col];
    if (t < 0) continue;
    const dx = x + col + 0.5 - cx;
    if (dx * dx >= r * r) continue;
    const half = Math.sqrt(r * r - dx * dx);
    // Bottom of the crater in this column, in the collider's own pixels.
    const craterBottom = Math.ceil(cy + half - y);
    const craterTop = cy - half - y;
    const b = floorDepth != null ? Math.max(bot[col], floorDepth) : bot[col];
    if (craterBottom <= t || craterTop > b) continue;
    if (!collider.ownColumns) {
      top = collider.top = top.slice();
      bot = collider.bot = bot.slice();
      collider.ownColumns = true;
    }
    if (craterBottom > b) {
      top[col] = -1;
      carved.push({ x: x + col, y: y + b });
    } else {
      top[col] = craterBottom;
      if (b > bot[col]) bot[col] = b;
      carved.push({ x: x + col, y: y + craterBottom });
    }
  }
  if (floorDepth != null && carved.length && floorDepth + 1 > collider.h) collider.h = floorDepth + 1;
  return carved;
}
