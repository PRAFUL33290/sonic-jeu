"""Badniks (48x48) + freed animals (32x32)."""
import math
import os

from PIL import Image

from common import (OUTLINE, PAL, Sheet, asset_path, capsule_poly, darker, ellipse_poly, line, overlay, part, px)

C = 48
FLOOR = 45
MET, RED, YEL, DARK = PAL["metal"], PAL["red"], PAL["yellow"], PAL["dark"]


def cell(n=C):
    return Image.new("RGBA", (n, n), (0, 0, 0, 0))


def flash(img):
    """Hurt frame: whole sprite turned white, keeping the outline."""
    out = img.copy()
    p = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = p[x, y]
            if a and (r, g, b) != OUTLINE[:3]:
                p[x, y] = (255, 255, 255, a)
    return out


def shatter(img, i):
    """Destruction frames: the sprite splits into 4 chunks flying apart."""
    out = cell(img.width)
    w, h = img.size
    k = (i + 1)
    for j, (bx, by, dx, dy) in enumerate(((0, 0, -1, -1.2), (w // 2, 0, 1, -1.4), (0, h // 2, -1.2, 0.2),
                                          (w // 2, h // 2, 1.1, 0.3))):
        chunk = img.crop((bx, by, bx + w // 2, by + h // 2)).rotate(90 * ((j + i) % 4) if i else 0)
        if i >= 2:
            chunk.putalpha(chunk.getchannel("A").point(lambda v: v * (5 - i) // 4))
        out.alpha_composite(chunk, (int(bx + dx * k * 4), int(by + dy * k * 4 + i * i)))
    return out


def eye(c, x, y, r=3.2, look=1):
    part(c, ellipse_poly(x, y, r, r), PAL["eye"], shade_px=1, highlight=False)
    overlay(c, ellipse_poly(x + look, y, r * 0.45, r * 0.6), RED[2])
    px(c, x + look + 0.6, y - 1, (255, 255, 255, 255))


# ------------------------------------------------------------------ SNAPCLAW
def snapclaw(walk=0.0, claw=0.0, raise_=0.0):
    c = cell()
    body_y = FLOOR - 12 - abs(math.sin(walk)) * 1.5
    # legs (3 per side, spider style)
    for k, base in enumerate((-8, 0, 8)):
        ph = walk + k * 2.1
        hx, hy = 24 + base, body_y + 6
        kx, ky = hx + base * 0.5 + math.cos(ph) * 2, hy + 4 - max(0, math.sin(ph)) * 2
        fx, fy = hx + base * 0.8 + math.cos(ph) * 3, FLOOR - max(0, math.sin(ph)) * 3
        part(c, capsule_poly((hx, hy), (kx, ky), 1.2), DARK, shade_px=1)
        part(c, capsule_poly((kx, ky), (fx, fy), 1.0), DARK, shade_px=1)
    # can shell body (orange/white stripes)
    m = part(c, ellipse_poly(24, body_y, 11, 8, n=40), PAL["orange"], shade_px=2)
    for x in (18, 24, 30):
        overlay(c, [(x - 1, body_y - 9), (x + 1, body_y - 9), (x + 1, body_y + 9), (x - 1, body_y + 9)], PAL["white"][1], clip=m)
    # eye stalks
    for ex in (20, 28):
        line(c, (ex, body_y - 6), (ex, body_y - 11), OUTLINE, 2)
        eye(c, ex, body_y - 13, 2.6)
    # arms + pincers
    for side in (-1, 1):
        sx, sy = 24 + side * 10, body_y - 1
        ang = math.radians(-60 - raise_ * 40)
        ex, ey = sx + side * 3, sy - 6 - raise_ * 6
        part(c, capsule_poly((sx, sy), (ex, ey), 1.4), MET, shade_px=1)
        open_ = 0.3 + claw * 0.6
        cx, cy = ex + side * 1, ey - 3
        part(c, [(cx, cy + 2), (cx + side * 5, cy - 3 - open_ * 4), (cx + side * 2, cy - 2)], RED, shade_px=1)
        part(c, [(cx, cy + 2), (cx + side * 5, cy + 1 + open_ * 3), (cx + side * 2, cy + 3)], RED, shade_px=1)
    return c


def bolt(i):
    c = cell()
    a = i * math.pi / 4
    part(c, ellipse_poly(24, 24, 4, 4), PAL["orange"], shade_px=1)
    for k in range(4):
        aa = a + k * math.pi / 2
        part(c, [(24 + math.cos(aa) * 3, 24 + math.sin(aa) * 3), (24 + math.cos(aa + 0.3) * 7, 24 + math.sin(aa + 0.3) * 7),
                 (24 + math.cos(aa + 0.6) * 3, 24 + math.sin(aa + 0.6) * 3)], YEL, shade_px=1)
    return c


# ------------------------------------------------------------------ BUZZROTOR
def buzzrotor(rot=0.0, bob=0.0, aim=0.0):
    c = cell()
    cy = 23 + bob
    # rotor mast + blades
    line(c, (24, cy - 8), (24, cy - 13), OUTLINE, 2)
    w = abs(math.cos(rot)) * 13 + 3
    part(c, ellipse_poly(24, cy - 14, w, 1.6), [(255, 255, 255, 255), (210, 220, 240, 220), (150, 160, 190, 200)], shade_px=1)
    part(c, ellipse_poly(24, cy - 14, 2, 2), DARK, shade_px=1)
    # abdomen (striped) tilts with aim
    ang = 25 + aim * 50
    ax, ay = 24 - 8, cy + 4
    tip = (ax - math.cos(math.radians(ang)) * 12, ay + math.sin(math.radians(ang)) * 12)
    m = part(c, ellipse_poly((ax + tip[0]) / 2, (ay + tip[1]) / 2, 8, 5, -ang), YEL, shade_px=2)
    for k in (-0.3, 0.1, 0.5):
        mx, my = ax + (tip[0] - ax) * (0.5 + k), ay + (tip[1] - ay) * (0.5 + k)
        overlay(c, ellipse_poly(mx, my, 1.2, 6, -ang), DARK[1], clip=m)
    part(c, [(tip[0] + 2, tip[1] - 2), (tip[0] - 4, tip[1] + 4), (tip[0] + 2, tip[1] + 1)], MET, shade_px=1)  # stinger cannon
    # thorax/head
    part(c, ellipse_poly(26, cy, 9, 7.5), DARK, shade_px=2)
    part(c, ellipse_poly(32, cy + 1, 5, 5), MET, shade_px=1)
    eye(c, 32, cy, 3, 1)
    # side wing-plates
    part(c, ellipse_poly(20, cy - 5, 6, 3, -20), PAL["cyan"], shade_px=1)
    out = cell()
    out.alpha_composite(c, (4, 0))  # keep the stinger inside the cell
    return out


def orb(i):
    c = cell()
    r = 4 + (i % 2)
    part(c, ellipse_poly(24, 24, r + 2, r + 2), [PAL["purple"][0], PAL["purple"][1], PAL["purple"][2]], shade_px=2,
         outline_on=False)
    part(c, ellipse_poly(24, 24, r - 1, r - 1), PAL["white"], outline_on=False, shade_px=1)
    return c


# ------------------------------------------------------------------ ROLLBUG
def rollbug(tread=0, curl=0.0, spin=0.0):
    c = cell()
    if curl >= 1.0:
        m = part(c, ellipse_poly(24, FLOOR - 11, 11, 11, n=48), PAL["purple"], shade_px=3)
        for k in range(-2, 3):
            a = spin + k * 0.6
            x0, y0 = 24 + math.cos(a) * 11, FLOOR - 11 + math.sin(a) * 11
            line(c, (24, FLOOR - 11), (x0, y0), PAL["purple"][2])
        part(c, ellipse_poly(24, FLOOR - 11, 3, 3), MET, shade_px=1)
        return c
    # treads
    part(c, [(10, FLOOR - 7), (38, FLOOR - 7), (40, FLOOR - 3), (38, FLOOR), (10, FLOOR), (8, FLOOR - 3)], DARK, shade_px=1)
    for x in range(11, 38, 4):
        xx = x + tread % 4
        if xx < 38:
            px(c, xx, FLOOR - 1, MET[1])
    for wx in (13, 24, 35):
        part(c, ellipse_poly(wx, FLOOR - 4, 2.4, 2.4), MET, shade_px=1)
    # segmented armour body (pill bug), compressed when curling
    h = 12 - curl * 3
    m = part(c, ellipse_poly(24, FLOOR - 9 - h * 0.5, 15, h, n=40), PAL["purple"], shade_px=3)
    for k in range(-2, 3):
        x = 24 + k * 5
        overlay(c, [(x, FLOOR - 25), (x + 1, FLOOR - 25), (x + 1, FLOOR - 7), (x, FLOOR - 7)], PAL["purple"][2], clip=m)
        overlay(c, [(x + 1, FLOOR - 24), (x + 2, FLOOR - 24), (x + 2, FLOOR - 8), (x + 1, FLOOR - 8)], PAL["purple"][0], clip=m)
    # head with antennae
    part(c, ellipse_poly(38, FLOOR - 10, 5.5, 5), MET, shade_px=1)
    eye(c, 39, FLOOR - 11, 2.4)
    for k in (0, 1):
        line(c, (39 + k, FLOOR - 15), (43 + k * 2, FLOOR - 20 - k), OUTLINE)
        px(c, 43 + k * 2, FLOOR - 21 - k, RED[1])
    return c


# ------------------------------------------------------------------ animals
def animal(kind, i):
    c = cell(32)
    F = 30
    hop = [0, 3, 5, 2][i]
    if kind == "bunny":
        y = F - 8 - hop
        part(c, ellipse_poly(15, y, 6, 5), PAL["white"], shade_px=1)
        part(c, ellipse_poly(21, y - 4, 4, 3.6), PAL["white"], shade_px=1)
        for k, dx in enumerate((-1, 1.5)):
            part(c, ellipse_poly(20 + dx, y - 10, 1.4, 4, -15 + k * 20), PAL["white"], shade_px=1)
        overlay(c, ellipse_poly(21.5, y - 10, 0.6, 2.5, 5), PAL["pink"][1])
        px(c, 23, y - 5, OUTLINE); px(c, 25, y - 3, PAL["pink"][1])
        part(c, ellipse_poly(11 + (2 if hop else 0), y + 4 + (1 if hop else 0), 3.5, 1.6), PAL["white"], shade_px=1)
    elif kind == "bird":
        y = 14 - math.sin(i * math.pi / 2) * 2
        part(c, ellipse_poly(16, y, 6, 4.5), PAL["blue"], shade_px=1)
        part(c, ellipse_poly(17, y + 2, 3.5, 2), PAL["white"], outline_on=False, shade_px=0)
        wy = [-6, -2, 3, -2][i]
        part(c, [(13, y - 1), (9, y + wy), (17, y)], PAL["cyan"], shade_px=1)
        part(c, [(22, y - 1), (26, y), (22, y + 1)], PAL["yellow"], shade_px=0)
        px(c, 20, y - 2, OUTLINE)
    elif kind == "piglet":
        y = F - 7 - (1 if i % 2 else 0)
        for k, lx in enumerate((11, 14, 18, 21)):
            ph = (i + k) % 2
            line(c, (lx, y + 3), (lx + (1 if ph else -1), F), PAL["pink"][2], 2)
        part(c, ellipse_poly(16, y, 8, 5.5), PAL["pink"], shade_px=1)
        part(c, ellipse_poly(25, y - 1, 2.6, 2.2), PAL["pink"], shade_px=1)
        px(c, 25, y - 1, PAL["pink"][2]); px(c, 21, y - 3, OUTLINE)
        part(c, [(18, y - 5), (20, y - 8), (21, y - 4)], PAL["pink"], shade_px=0)
    elif kind == "squirrel":
        y = F - 7 - hop
        part(c, ellipse_poly(9, y - 6, 4, 7, -20), PAL["orange"], shade_px=1)  # tail
        part(c, ellipse_poly(16, y, 5, 5), PAL["orange"], shade_px=1)
        part(c, ellipse_poly(21, y - 4, 3.6, 3.4), PAL["orange"], shade_px=1)
        part(c, [(19, y - 7), (20, y - 10), (21.5, y - 7)], PAL["orange"], shade_px=0)
        px(c, 22, y - 5, OUTLINE)
        part(c, ellipse_poly(17, y + 2, 2.5, 2), PAL["rock3"], outline_on=False, shade_px=0)
    return c


def build():
    sh = Sheet(C, C, 8, packed=True)
    # Snapclaw
    sh.add("snapclaw_idle", [snapclaw(claw=(i % 2) * 0.5) for i in range(4)], fps=6, loop=True, hitbox=(10, 18, 28, 28))
    sh.add("snapclaw_walk", [snapclaw(walk=i * math.pi / 3) for i in range(6)], fps=10, loop=True, hitbox=(10, 18, 28, 28),
           extra={"speed": 40})
    sh.add("snapclaw_attack", [snapclaw(claw=1, raise_=r) for r in (0.3, 0.8, 1.0, 0.5)], fps=8, loop=False,
           hitbox=(8, 10, 32, 36), extra={"shootsFrame": 2, "projectile": "snapclaw_bolt"})
    base = snapclaw()
    sh.add("snapclaw_hurt", [flash(base), base], fps=20, loop=True, hitbox=(10, 18, 28, 28))
    sh.add("snapclaw_destroy", [shatter(base, i) for i in range(4)], fps=12, loop=False)
    sh.add("snapclaw_bolt", [bolt(i) for i in range(4)], fps=16, loop=True, hitbox=(19, 19, 10, 10), anchor=(0.5, 0.5),
           extra={"speed": 160, "arc": True})
    # Buzzrotor
    sh.add("buzzrotor_idle", [buzzrotor(rot=i * 0.8, bob=[0, -1, 0, 1][i]) for i in range(4)], fps=12, loop=True,
           hitbox=(12, 12, 26, 20), anchor=(0.5, 0.5))
    sh.add("buzzrotor_fly", [buzzrotor(rot=i * 1.1, bob=math.sin(i) * 1.5) for i in range(6)], fps=14, loop=True,
           hitbox=(12, 12, 26, 20), anchor=(0.5, 0.5), extra={"speed": 70})
    sh.add("buzzrotor_attack", [buzzrotor(rot=i, aim=a) for i, a in enumerate((0.3, 0.7, 1.0, 1.0))], fps=8, loop=False,
           hitbox=(12, 12, 26, 24), anchor=(0.5, 0.5), extra={"shootsFrame": 3, "projectile": "buzzrotor_orb"})
    b2 = buzzrotor()
    sh.add("buzzrotor_hurt", [flash(b2), b2], fps=20, loop=True, anchor=(0.5, 0.5))
    sh.add("buzzrotor_destroy", [shatter(b2, i) for i in range(4)], fps=12, loop=False, anchor=(0.5, 0.5))
    sh.add("buzzrotor_orb", [orb(i) for i in range(4)], fps=12, loop=True, hitbox=(19, 19, 10, 10), anchor=(0.5, 0.5),
           extra={"speed": 120})
    # Rollbug
    sh.add("rollbug_idle", [rollbug(tread=0, curl=[0, 0.1, 0.2, 0.1][i]) for i in range(4)], fps=6, loop=True,
           hitbox=(8, 22, 34, 24))
    sh.add("rollbug_move", [rollbug(tread=i) for i in range(6)], fps=12, loop=True, hitbox=(8, 22, 34, 24),
           extra={"speed": 60})
    sh.add("rollbug_attack", [rollbug(curl=0.5), rollbug(curl=1.0, spin=0), rollbug(curl=1.0, spin=1.0),
                              rollbug(curl=1.0, spin=2.0)], fps=14, loop=False, hitbox=(13, 24, 22, 22),
           extra={"note": "curls into a ball and charges (speed 220)"})
    r2 = rollbug()
    sh.add("rollbug_hurt", [flash(r2), r2], fps=20, loop=True)
    sh.add("rollbug_destroy", [shatter(r2, i) for i in range(4)], fps=12, loop=False)
    img = sh.save(asset_path("enemies", "badniks_spritesheet.png"), asset_path("metadata", "badniks_spritesheet.json"),
                  "en", (0.5, FLOOR / C), extra_meta={"note": "Faces right. Slice contains 3 of the 12 planned robots."})
    an = Sheet(32, 32, 8, packed=True)
    for k in ("bunny", "bird", "piglet", "squirrel"):
        an.add(k, [animal(k, i) for i in range(4)], fps=10, loop=True, hitbox=(8, 14, 16, 16))
    an.save(asset_path("enemies", "animals_spritesheet.png"), asset_path("metadata", "animals_spritesheet.json"),
            "animal", (0.5, 30 / 32))
    return img


if __name__ == "__main__":
    from common import preview, ROOT
    preview(build(), os.path.join(ROOT, "tools", "previews", "enemies.png"), scale=3, grid=(48, 48))
    preview(Image.open(asset_path("enemies", "animals_spritesheet.png")), os.path.join(ROOT, "tools", "previews", "animals.png"), scale=4, grid=(32, 32))
