"""Interactive objects (48x48 cells) + giant gear-ring (96x96)."""
import math
import os

from PIL import Image, ImageDraw

from common import (OUTLINE, PAL, Sheet, asset_path, darker, ellipse_poly, line, m_and, m_not, outline_all,
                    overlay, part, poly_mask, px, write_json)

C = 48
GOLD, METAL, RED, YEL, BLUE = PAL["gold"], PAL["metal"], PAL["red"], PAL["yellow"], PAL["blue"]
FLOOR = 45  # objects stand on y=46 (anchor 0.5, 46/48)


def cell(w=C, h=C):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


# ---------------------------------------------------------------- gear ring
def gear_ring(size, s, phase, R=16.0, r=9.5, teeth=8):
    """Gold gear-ring, s = horizontal scale (spin), phase = tooth rotation."""
    k = size / 48
    R, r = R * k, r * k
    c = cell(size, size)
    cx, cy = size / 2, size / 2
    if abs(s) < 0.14:  # edge-on
        part(c, [(cx - 1.5 * k, cy - R), (cx + 1.5 * k, cy - R), (cx + 1.5 * k, cy + R), (cx - 1.5 * k, cy + R)], GOLD, shade_px=1)
        return c
    pts = []
    n = teeth * 8
    for i in range(n):
        a = 2 * math.pi * i / n + phase
        tooth = 1 if (i % 8) in (1, 2, 3, 4) else 0
        rr = R + tooth * 2.6 * k
        pts.append((cx + math.cos(a) * rr * s, cy + math.sin(a) * rr))
    outer = poly_mask(size, size, pts)
    inner = poly_mask(size, size, ellipse_poly(cx, cy, r * abs(s), r, n=40))
    m = m_and(outer, m_not(inner))
    from common import shaded_layer, stamp
    stamp(c, shaded_layer(m, GOLD, shade_px=max(1, int(2 * k))))
    # inner bevel highlight
    overlay(c, ellipse_poly(cx + R * 0.55 * s, cy - R * 0.55, 2.2 * k * abs(s) + 0.6, 1.4 * k, 45 * (1 if s > 0 else -1)),
            GOLD[0], clip=m)
    px(c, cx + R * 0.62 * s, cy - R * 0.62, (255, 255, 255, 255))
    return c


SPIN = [1.0, 0.75, 0.42, 0.0, -0.42, -0.75, -1.0, -0.75]


def ring_frames(size=C):
    out = []
    for i in range(8):
        s = math.cos(i * math.pi / 4)
        out.append(gear_ring(size, s, i * math.pi / 16))
    return out


def sparkle(i, n=4, col=GOLD):
    c = cell()
    k = [0.4, 1.0, 0.7, 0.3][i]
    for a in range(4):
        ang = a * math.pi / 2 + i * 0.3
        L = 14 * k
        part(c, [(24, 24), (24 + math.cos(ang + 0.25) * 4 * k, 24 + math.sin(ang + 0.25) * 4 * k),
                 (24 + math.cos(ang) * L, 24 + math.sin(ang) * L),
                 (24 + math.cos(ang - 0.25) * 4 * k, 24 + math.sin(ang - 0.25) * 4 * k)], [(255, 255, 255, 255), col[0], col[1]],
             shade_px=1, outline_on=False)
    return c


# ---------------------------------------------------------------- springs
def spring(color, state, angle=0):
    c = cell(96, 96)
    cx, base = 48, 68
    comp = {"idle": 7, "compressed": 3, "extended": 14}[state]
    # base plate
    part(c, [(36, base - 4), (60, base - 4), (60, base), (36, base)], METAL)
    # coil
    for i in range(3):
        y = base - 4 - (i + 1) * comp / 3
        part(c, ellipse_poly(cx, y + 1, 9, 1.6), darker(METAL, 0.85), shade_px=1)
    top = base - 4 - comp - 3
    part(c, [(34, top), (62, top), (62, top + 5), (34, top + 5)], color)
    overlay(c, [(36, top + 1), (60, top + 1), (60, top + 2), (36, top + 2)], color[0])
    if angle:
        c = c.rotate(angle, resample=Image.NEAREST, center=(48, 50))
    dx, dy = (-2, 4) if angle == -45 else (0, 0)
    c = c.crop((24 + dx, 24 + dy, 72 + dx, 72 + dy))
    return c


# ---------------------------------------------------------------- checkpoint
def checkpoint(state):
    c = cell()
    part(c, [(22, 16), (26, 16), (26, FLOOR), (22, FLOOR)], BLUE, shade_px=1)
    part(c, [(19, FLOOR - 3), (29, FLOOR - 3), (29, FLOOR), (19, FLOOR)], METAL, shade_px=1)
    lamp = RED if state >= 3 else BLUE
    ang = [0, 60, 120, 0][state] if state < 3 else 0
    a = math.radians(-90 + ang)
    ox, oy = 24 + math.cos(a) * 9, 16 + math.sin(a) * 9
    line(c, (24, 16), (ox, oy), OUTLINE, 2)
    part(c, ellipse_poly(24, 16, 3, 3), METAL, shade_px=1)
    part(c, ellipse_poly(ox, oy, 4.5, 4.5), lamp, shade_px=2)
    px(c, ox + 1, oy - 2, (255, 255, 255, 255))
    return c


# ---------------------------------------------------------------- emblems
def villain_emblem(c, cx, cy, s=1.0):
    pts = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        rr = (9 + (2.5 if (i % 6) in (1, 2, 3) else 0)) * s
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    part(c, pts, PAL["purple"], shade_px=2)
    part(c, ellipse_poly(cx + 2 * s, cy - 1 * s, 4 * s, 4 * s), RED, shade_px=1)   # monocle eye
    line(c, (cx - 6 * s, cy + 4 * s), (cx + 6 * s, cy + 4 * s), OUTLINE, max(1, int(2 * s)))
    px(c, cx + 3 * s, cy - 2 * s, (255, 255, 255, 255))


def hero_emblem(c, cx, cy, s=1.0):
    part(c, ellipse_poly(cx, cy, 9 * s, 9 * s), PAL["shell"], shade_px=2)
    part(c, ellipse_poly(cx + 3 * s, cy + 2 * s, 5 * s, 3 * s), PAL["skin"], shade_px=1)
    part(c, ellipse_poly(cx + 1 * s, cy - 2 * s, 2 * s, 2.6 * s), PAL["eye"], shade_px=1, highlight=False)
    px(c, cx + 1.6 * s, cy - 2 * s, PAL["pupil"][1])
    px(c, cx + 7.5 * s, cy + 1.5 * s, OUTLINE)


def goal_sign(i):
    c = cell()
    part(c, [(22, 30), (26, 30), (26, FLOOR), (22, FLOOR)], METAL, shade_px=1)
    s = math.cos(i * math.pi / 4)
    w = max(1.5, 14 * abs(s))
    board = [(24 - w, 4), (24 + w, 4), (24 + w, 31), (24 - w, 31)]
    m = part(c, board, METAL if abs(s) > 0.2 else darker(METAL), shade_px=1)
    if abs(s) > 0.35:
        face = cell()
        (villain_emblem if (i < 2 or i > 6) else hero_emblem)(face, 24, 17, 1.0)
        face = face.resize((max(1, int(48 * abs(s))), 48), Image.NEAREST)
        ff = cell()
        ff.alpha_composite(face, (int(24 - face.width / 2), 0))
        c.alpha_composite(ff)
    return c


# ---------------------------------------------------------------- capsule
def capsule(state):
    c = cell()
    part(c, [(6, FLOOR - 16), (42, FLOOR - 16), (44, FLOOR), (4, FLOOR)], METAL, shade_px=2)
    overlay(c, [(8, FLOOR - 9), (40, FLOOR - 9), (40, FLOOR - 7), (8, FLOOR - 7)], YEL[1])
    for x in range(10, 40, 6):
        overlay(c, [(x, FLOOR - 9), (x + 2, FLOOR - 9), (x, FLOOR - 7), (x - 2, FLOOR - 7)], OUTLINE)
    if state < 2:
        part(c, ellipse_poly(24, FLOOR - 18, 16, 12, n=48), [(230, 250, 255, 200), (140, 200, 240, 170), (80, 130, 200, 170)], shade_px=2)
        bh = 5 if state == 0 else 2
        part(c, [(20, 6 + (5 - bh) + 3), (28, 6 + (5 - bh) + 3), (28, 11 + 3), (20, 11 + 3)], RED, shade_px=1)
        villain_emblem(c, 24, FLOOR - 19, 0.6)
    else:
        part(c, [(8, FLOOR - 16), (14, FLOOR - 24), (18, FLOOR - 16)], [(230, 250, 255, 200), (140, 200, 240, 170), (80, 130, 200, 170)])
        part(c, [(30, FLOOR - 16), (36, FLOOR - 26), (40, FLOOR - 16)], [(230, 250, 255, 200), (140, 200, 240, 170), (80, 130, 200, 170)])
    return c


# ---------------------------------------------------------------- platforms & misc
def platform(variant, crack=0):
    c = cell()
    rmp = PAL["rock2"] if variant == "crumble" else METAL
    pieces = [(3, 44)] if crack == 0 else [(3, 14), (17, 30), (32, 44)]
    for k, (x0, x1) in enumerate(pieces):
        dy = 0 if crack < 2 else (k + 1) * (crack - 1) * 0.9
        dx = 0 if crack < 2 else (k - 1) * (crack - 1) * 0.5
        part(c, [(x0 + dx, 30 + dy), (x1 + dx, 30 + dy), (x1 + dx - 2, 40 + dy), (x0 + dx + 2, 40 + dy)], rmp, shade_px=2)
        if variant != "crumble":
            overlay(c, [(x0 + 3, 34), (x1 - 3, 34), (x1 - 3, 35), (x0 + 3, 35)], YEL[1])
        else:
            overlay(c, [(x0 + dx, 30 + dy), (x1 + dx, 30 + dy), (x1 + dx, 32 + dy), (x0 + dx, 32 + dy)], PAL["turf"][1])
    return c


def bridge_break(i):
    c = cell()
    wood = [(222, 150, 90, 255), (170, 96, 52, 255), (110, 56, 32, 255)]
    for k in range(3):
        dy = i * i * (1 + k) * 0.8
        rot = i * (k - 1) * 10
        p = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        part(p, [(1, 5), (14, 5), (14, 10), (1, 10)], wood, shade_px=1)
        p = p.rotate(rot, resample=Image.NEAREST)
        c.alpha_composite(p, (int(k * 16), int(20 + dy)))
    return c


def spikes(side=False, ext=1.0):
    c = cell()
    for i in range(4):
        x = 8 + i * 8
        h = 14 * ext
        part(c, [(x, FLOOR), (x + 4, FLOOR - h), (x + 8, FLOOR)], METAL, shade_px=1)
    part(c, [(6, FLOOR - 2), (42, FLOOR - 2), (42, FLOOR), (6, FLOOR)], PAL["dark"], shade_px=1)
    if side:
        c = c.rotate(90, resample=Image.NEAREST)
    return c


def switch(down):
    c = cell()
    part(c, [(12, FLOOR - 4), (36, FLOOR - 4), (38, FLOOR), (10, FLOOR)], METAL, shade_px=1)
    h = 2 if down else 6
    part(c, [(16, FLOOR - 4 - h), (32, FLOOR - 4 - h), (32, FLOOR - 4), (16, FLOOR - 4)], RED if not down else PAL["green"], shade_px=1)
    return c


def door(i):
    c = cell()
    part(c, [(12, 2), (36, 2), (36, FLOOR), (12, FLOOR)], PAL["dark"], shade_px=1)
    off = i * 12
    if FLOOR - off > 5:
        part(c, [(15, 3), (33, 3), (33, FLOOR - off), (15, FLOOR - off)], METAL, shade_px=2)
        for y in range(6, FLOOR - off - 2, 8):
            overlay(c, [(17, y), (31, y), (31, y + 1), (17, y + 1)], YEL[1])
    return c


def booster(i):
    c = cell()
    part(c, [(4, FLOOR - 6), (44, FLOOR - 6), (44, FLOOR), (4, FLOOR)], PAL["dark"], shade_px=1)
    for k in range(3):
        on = (k + i) % 2 == 0
        x = 10 + k * 11
        part(c, [(x, FLOOR - 5), (x + 6, FLOOR - 3), (x, FLOOR - 1)], YEL if on else darker(YEL, 0.5), shade_px=1)
    return c


def teleporter(i):
    c = cell()
    part(c, ellipse_poly(24, FLOOR - 4, 18, 4), METAL, shade_px=2)
    part(c, ellipse_poly(24, FLOOR - 5, 13, 2.4), PAL["cyan"], shade_px=1)
    beam = cell()
    for k in range(4):
        y = FLOOR - 6 - ((k * 10 + i * 4) % 32)
        part(beam, ellipse_poly(24, y, 11 - k, 1.6), PAL["cyan"], outline_on=False, shade_px=0)
    beam.putalpha(beam.getchannel("A").point(lambda v: v * 160 // 255))
    c.alpha_composite(beam)
    return c


def breakable_block(state):
    c = cell()
    if state < 2:
        m = part(c, [(8, 14), (40, 14), (40, FLOOR), (8, FLOOR)], PAL["rock1"], shade_px=3)
        overlay(c, [(10, 16), (38, 16), (38, 18), (10, 18)], PAL["rock1"][0], clip=m)
        if state == 1:
            for seg in (((14, 18), (20, 26), (16, 34), (22, 44)), ((30, 16), (26, 26), (33, 32))):
                for a, b in zip(seg, seg[1:]):
                    line(c, a, b, OUTLINE)
    else:
        for k, (x, y, r) in enumerate(((12, 30, 5), (26, 22, 6), (36, 36, 4), (18, 42, 4), (32, 12, 3))):
            part(c, [(x - r, y), (x, y - r), (x + r, y + 1), (x, y + r)], PAL["rock1"], shade_px=1)
    return c


def bumper(hit):
    c = cell()
    r = 15 if hit else 13
    part(c, ellipse_poly(24, 24, r, r, n=48), RED if not hit else YEL, shade_px=3)
    part(c, ellipse_poly(24, 24, r - 5, r - 5, n=40), (PAL["white"]), shade_px=1)
    villain_emblem(c, 24, 24, 0.35) if False else part(c, ellipse_poly(24, 24, 3, 3), RED, shade_px=1)
    return c


def ring_scatter(i):
    f = ring_frames()[i * 2 % 8]
    if i % 2:
        f.putalpha(f.getchannel("A").point(lambda v: v * 110 // 255))
    return f


def build():
    sh = Sheet(C, C, 8, packed=True)
    rf = ring_frames()
    sh.add("ring", rf, fps=12, loop=True, hitbox=(10, 10, 28, 28), anchor=(0.5, 0.5))
    sh.add("ring_scatter", [ring_scatter(i) for i in range(4)], fps=16, loop=True, hitbox=(10, 10, 28, 28), anchor=(0.5, 0.5))
    sh.add("ring_collect", [sparkle(i) for i in range(4)], fps=16, loop=False, anchor=(0.5, 0.5))
    for col, rmp in (("red", RED), ("yellow", YEL)):
        sh.add(f"spring_{col}", [spring(rmp, s) for s in ("idle", "compressed", "extended")], fps=20, loop=False,
               hitbox=(10, 30, 28, 16), extra={"launchSpeed": 1000 if col == "red" else 640, "direction": "up"})
    sh.add("spring_horizontal", [spring(RED, s, angle=-90) for s in ("idle", "compressed", "extended")], fps=20,
           loop=False, hitbox=(16, 10, 16, 28), extra={"launchSpeed": 1000, "direction": "right"})
    sh.add("spring_diagonal", [spring(YEL, s, angle=-45) for s in ("idle", "compressed", "extended")], fps=20,
           loop=False, hitbox=(12, 16, 24, 24), extra={"launchSpeed": 640, "direction": "up-right"})
    sh.add("checkpoint", [checkpoint(i) for i in range(4)], fps=12, loop=False, hitbox=(18, 8, 12, 38),
           extra={"note": "frame 0 inactive, 1-2 spin, 3 active"})
    sh.add("goal_sign", [goal_sign(i) for i in range(8)], fps=12, loop=True, hitbox=(8, 2, 32, 44),
           extra={"note": "spin while active, stop on frame 4 (hero face)"})
    sh.add("capsule", [capsule(i) for i in range(3)], fps=6, loop=False, hitbox=(4, 14, 40, 32),
           extra={"note": "0 closed, 1 button pressed, 2 open (release animals)"})
    sh.add("platform_moving", [platform("moving")], fps=1, loop=False, hitbox=(2, 30, 44, 6), extra={"oneway": True})
    sh.add("platform_crumble", [platform("crumble", k) for k in range(4)], fps=8, loop=False, hitbox=(2, 30, 44, 6),
           extra={"oneway": True})
    sh.add("bridge_break", [bridge_break(i) for i in range(4)], fps=10, loop=False)
    sh.add("spikes_up", [spikes(), spikes(ext=0.5), spikes(ext=0.15)], fps=10, loop=False, hitbox=(8, 32, 32, 14),
           extra={"hazard": True, "note": "frames 1-2 = retracting"})
    sh.add("spikes_side", [spikes(side=True)], fps=1, loop=False, hitbox=(32, 8, 14, 32), extra={"hazard": True})
    sh.add("switch", [switch(False), switch(True)], fps=1, loop=False, hitbox=(12, 36, 24, 10))
    sh.add("door", [door(i) for i in range(5)], fps=12, loop=False, hitbox=(15, 0, 18, 46))
    sh.add("booster", [booster(i) for i in range(2)], fps=8, loop=True, hitbox=(4, 40, 40, 6), extra={"boost": 900})
    sh.add("teleporter", [teleporter(i) for i in range(4)], fps=10, loop=True, hitbox=(8, 20, 32, 26))
    sh.add("breakable_block", [breakable_block(i) for i in range(3)], fps=10, loop=False, hitbox=(8, 14, 32, 32),
           extra={"breakable": True})
    sh.add("bumper", [bumper(False), bumper(True)], fps=10, loop=False, hitbox=(10, 10, 28, 28), anchor=(0.5, 0.5),
           extra={"bounce": 700})
    img = sh.save(asset_path("objects", "interactive_objects.png"), asset_path("metadata", "interactive_objects.json"),
                  "obj", (0.5, FLOOR / C))
    giant = Sheet(96, 96, 8, packed=True)
    giant.add("giant_ring", [gear_ring(96, math.cos(i * math.pi / 4), i * math.pi / 16, teeth=10) for i in range(8)],
              fps=10, loop=True, hitbox=(16, 16, 64, 64), anchor=(0.5, 0.5), extra={"warpsTo": "special_stage"})
    giant.save(asset_path("objects", "giant_ring.png"), asset_path("metadata", "giant_ring.json"), "obj", (0.5, 0.5))
    return img


if __name__ == "__main__":
    from common import preview, ROOT
    img = build()
    preview(img, os.path.join(ROOT, "tools", "previews", "objects.png"), scale=3, grid=(48, 48))
