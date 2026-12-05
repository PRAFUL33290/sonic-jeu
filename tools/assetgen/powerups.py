"""Item boxes, icons, box destruction, shield overlays. 48x48 cells."""
import math
import os

from PIL import Image

from common import (OUTLINE, PAL, Sheet, asset_path, darker, ellipse_poly, line, overlay, part, px)
from objects import gear_ring, hero_emblem

C = 48
FLOOR = 45
TYPES = ["rings10", "extra_life", "shield", "shield_electric", "shield_fire", "shield_water", "invincibility",
         "speed", "score"]


def cell():
    return Image.new("RGBA", (C, C), (0, 0, 0, 0))


def icon(kind, size=16):
    """16x16 icon drawn at 3x then downsampled with NEAREST => chunky."""
    c = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    if kind == "rings10":
        c.alpha_composite(gear_ring(48, 1.0, 0, R=17, r=9))
    elif kind == "extra_life":
        hero_emblem(c, 24, 24, 2.3)
    elif kind.startswith("shield") or kind == "invincibility":
        col = {"shield": PAL["blue"], "shield_electric": PAL["yellow"], "shield_fire": PAL["red"],
               "shield_water": PAL["cyan"], "invincibility": PAL["white"]}[kind]
        part(c, ellipse_poly(24, 24, 20, 20, n=48), col, shade_px=5)
        if kind == "shield_electric":
            part(c, [(26, 6), (14, 26), (23, 26), (19, 42), (34, 20), (25, 20), (30, 6)], PAL["white"], shade_px=2)
        elif kind == "shield_fire":
            part(c, [(24, 6), (34, 24), (32, 38), (24, 42), (16, 38), (14, 26), (20, 18), (22, 26)], PAL["orange"], shade_px=3)
            part(c, ellipse_poly(24, 34, 5, 6), PAL["yellow"], shade_px=2)
        elif kind == "shield_water":
            part(c, [(24, 8), (34, 28), (30, 38), (18, 38), (14, 28)], PAL["blue"], shade_px=3)
            part(c, ellipse_poly(20, 26, 3, 5), PAL["white"], outline_on=False, shade_px=0)
        elif kind == "invincibility":
            for k in range(3):
                a = math.radians(k * 120 - 90)
                star(c, 24 + math.cos(a) * 9, 24 + math.sin(a) * 9, 9, PAL["yellow"])
        else:
            part(c, ellipse_poly(18, 16, 6, 4, -30), PAL["white"], outline_on=False, shade_px=0)
    elif kind == "speed":
        part(c, ellipse_poly(26, 30, 16, 9), PAL["shoe"], shade_px=3)
        part(c, [(10, 36), (42, 36), (42, 40), (10, 40)], PAL["sole"], shade_px=1)
        for k in range(3):
            part(c, [(2, 16 + k * 7), (14, 18 + k * 7), (14, 21 + k * 7), (2, 19 + k * 7)], PAL["white"], shade_px=1)
    elif kind == "score":
        star(c, 24, 24, 21, PAL["gold"])
    small = c.resize((size, size), Image.NEAREST)
    return small


def star(c, cx, cy, r, col):
    pts = []
    for i in range(10):
        a = math.radians(-90 + i * 36)
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    part(c, pts, col, shade_px=2)


def box(kind, frame):
    c = cell()
    # chunky steel crate with rivets and a CRT screen
    part(c, [(9, 14), (39, 14), (41, FLOOR - 4), (7, FLOOR - 4)], PAL["metal"], shade_px=2)
    part(c, [(13, FLOOR - 5), (35, FLOOR - 5), (37, FLOOR), (11, FLOOR)], PAL["dark"], shade_px=1)
    for (x, y) in ((11, 16), (37, 16), (10, FLOOR - 7), (38, FLOOR - 7)):
        px(c, x, y, PAL["metal"][3])
    scr = [(13, 18), (35, 18), (35, 36), (13, 36)]
    part(c, scr, [(60, 80, 120, 255), (20, 30, 60, 255), (10, 15, 35, 255)], shade_px=1, highlight=False)
    if frame == 0:
        ic = icon(kind, 16)
        c.alpha_composite(ic, (16, 19))
    else:
        for y in range(19, 36):
            for x in range(14, 35):
                if (x * 7 + y * 13 + frame * 5) % 5 < 2:
                    c.putpixel((x, y), (200, 220, 255, 255))
    # scanline glare
    for y in range(19, 36, 2):
        for x in range(14, 35):
            r, g, b, a = c.getpixel((x, y))
            c.putpixel((x, y), (int(r * 0.85), int(g * 0.85), int(b * 0.9), a))
    line(c, (15, 20), (19, 20), (255, 255, 255, 255))
    return c


def box_broken():
    c = cell()
    part(c, [(9, FLOOR - 10), (14, FLOOR - 14), (20, FLOOR - 9), (28, FLOOR - 15), (34, FLOOR - 9), (39, FLOOR - 12),
             (41, FLOOR - 4), (7, FLOOR - 4)], PAL["metal"], shade_px=2)
    part(c, [(13, FLOOR - 5), (35, FLOOR - 5), (37, FLOOR), (11, FLOOR)], PAL["dark"], shade_px=1)
    return c


def box_explode(i):
    c = cell()
    k = i + 1
    for j, (dx, dy) in enumerate(((-1, -1), (1, -1.2), (-1.3, 0.2), (1.2, 0.3), (0, -1.5))):
        x, y = 24 + dx * k * 5, 30 + dy * k * 5 + i * i * 0.8
        r = 4 - i * 0.5
        part(c, [(x - r, y), (x, y - r), (x + r, y), (x, y + r)], PAL["metal"], shade_px=1)
    if i < 3:
        part(c, ellipse_poly(24, 30, 10 - i * 2, 10 - i * 2), [PAL["white"][0], PAL["yellow"][1], PAL["orange"][1]],
             shade_px=2, outline_on=False)
    return c


def shield(kind, i):
    c = cell()
    col = {"classic": PAL["blue"], "electric": PAL["yellow"], "fire": PAL["red"], "water": PAL["cyan"]}[kind]
    r = 18 + (1 if i % 2 else 0)
    ring = Image.new("RGBA", (C, C), (0, 0, 0, 0))
    part(ring, ellipse_poly(24, 24, r, r, n=56), [col[0], col[1], col[2]], shade_px=3, outline_on=False)
    part(ring, ellipse_poly(24, 24, r - 3, r - 3, n=56), [(255, 255, 255, 40), col[1][:3] + (60,), col[2][:3] + (60,)],
         outline_on=False, shade_px=0, flat=True)
    # make the interior mostly transparent
    a = ring.getchannel("A")
    inner = Image.new("L", (C, C), 0)
    from common import poly_mask
    hole = poly_mask(C, C, ellipse_poly(24, 24, r - 3, r - 3, n=56))
    a = Image.composite(Image.new("L", (C, C), 70), a, hole)
    ring.putalpha(a)
    c.alpha_composite(ring)
    ang = i * math.pi / 2
    if kind == "electric":
        for k in range(2):
            a0 = ang + k * math.pi
            x0, y0 = 24 + math.cos(a0) * 18, 24 + math.sin(a0) * 18
            pts = [(x0, y0), (x0 + math.cos(a0 + 2) * 6, y0 + math.sin(a0 + 2) * 6),
                   (x0 + math.cos(a0 + 2.6) * 10, y0 + math.sin(a0 + 2.6) * 10)]
            for p, q in zip(pts, pts[1:]):
                line(c, p, q, (255, 255, 220, 255), 2)
    elif kind == "fire":
        for k in range(4):
            a0 = ang * 0.5 + k * math.pi / 2
            x0, y0 = 24 + math.cos(a0) * 16, 24 + math.sin(a0) * 16
            part(c, [(x0 - 3, y0 + 2), (x0, y0 - 6), (x0 + 3, y0 + 2)], PAL["orange"], outline_on=False, shade_px=1)
    elif kind == "water":
        for k in range(3):
            a0 = -ang * 0.6 + k * 2.1
            part(c, ellipse_poly(24 + math.cos(a0) * 15, 24 + math.sin(a0) * 15, 2.2, 2.2), PAL["white"], outline_on=False)
    part(c, ellipse_poly(15, 13, 4, 2, -40), [(255, 255, 255, 220)] * 3, outline_on=False, flat=True)
    return c


def invincible(i):
    c = cell()
    for k in range(4):
        a = i * math.pi / 4 + k * math.pi / 2
        star(c, 24 + math.cos(a) * 15, 24 + math.sin(a) * 15, 4 + (k + i) % 2 * 2, PAL["yellow"] if k % 2 else PAL["white"])
    return c


def build():
    sh = Sheet(C, C, 8, packed=True)
    for t in TYPES:
        sh.add(f"box_{t}", [box(t, 0), box(t, 1), box(t, 0), box(t, 2)], fps=8, loop=True, hitbox=(8, 14, 32, 32),
               extra={"item": t})
    sh.add("box_broken", [box_broken()], fps=1, loop=False, hitbox=(8, 34, 32, 12))
    sh.add("box_explode", [box_explode(i) for i in range(4)], fps=14, loop=False)
    icons = []
    for t in TYPES:
        c = cell()
        c.alpha_composite(icon(t, 16), (16, 16))
        icons.append(c)
    sh.add("icons", icons, fps=1, loop=False, anchor=(0.5, 0.5),
           extra={"order": TYPES, "note": "Static icon frames (one per item) used for the rise-up appear tween"})
    for kind in ("classic", "electric", "fire", "water"):
        sh.add(f"shield_{kind}", [shield(kind, i) for i in range(4)], fps=12, loop=True, anchor=(0.5, 0.5),
               extra={"overlay": True, "offsetY": -14})
    sh.add("invincibility_stars", [invincible(i) for i in range(8)], fps=16, loop=True, anchor=(0.5, 0.5),
           extra={"overlay": True})
    return sh.save(asset_path("powerups", "powerups_spritesheet.png"), asset_path("metadata", "powerups_spritesheet.json"),
                   "pw", (0.5, FLOOR / C))


if __name__ == "__main__":
    from common import preview, ROOT
    preview(build(), os.path.join(ROOT, "tools", "previews", "powerups.png"), scale=3, grid=(48, 48))
