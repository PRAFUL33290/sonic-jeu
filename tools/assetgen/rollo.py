"""ROLLO - original speed hero (armadillo). 64x64 cells, feet baseline y=56."""
import math

from PIL import Image

from common import (PAL, OUTLINE, Sheet, add, asset_path, capsule_poly, darker, ellipse_poly, line,
                    m_and, m_not, overlay, part, poly_mask, px, vec)

CELL = 64
GROUND = 56          # baseline (bottom of soles)
FOOT_Y = GROUND - 2  # foot target (shoe centre)
THIGH, SHIN = 5.5, 5.5
UARM, FARM = 4.0, 4.0
HIP_H = 10           # hip height above baseline when standing

SKIN, SHELL, SCARF, SHOE, SOLE = PAL["skin"], PAL["shell"], PAL["scarf"], PAL["shoe"], PAL["sole"]
SKIN_F, SHELL_F, SHOE_F, SOLE_F = darker(SKIN), darker(SHELL), darker(SHOE), darker(SOLE)


def ik(hip, foot, l1=THIGH, l2=SHIN):
    dx, dy = foot[0] - hip[0], foot[1] - hip[1]
    d = math.hypot(dx, dy)
    d = max(0.5, min(d, l1 + l2 - 0.05))
    base = math.atan2(dy, dx)
    a = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    # knee bends forward (towards +x when facing right)
    k1 = (hip[0] + math.cos(base - a) * l1, hip[1] + math.sin(base - a) * l1)
    k2 = (hip[0] + math.cos(base + a) * l1, hip[1] + math.sin(base + a) * l1)
    knee = k1 if k1[0] >= k2[0] else k2
    foot = (hip[0] + math.cos(base) * d, hip[1] + math.sin(base) * d)
    return knee, foot


def draw_leg(c, hip, foot, far, toe=None):
    knee, foot = ik(hip, foot)
    skin = SKIN_F if far else SKIN
    part(c, capsule_poly(hip, knee, 1.6), skin, shade_px=1)
    part(c, capsule_poly(knee, foot, 1.5), skin, shade_px=1)
    # shoe orientation: flat on ground, otherwise perpendicular to the shin
    if toe is None:
        if foot[1] >= FOOT_Y - 1.5:
            toe = 0.0
        else:
            sx, sy = foot[0] - knee[0], foot[1] - knee[1]
            toe = math.degrees(math.atan2(sy, sx)) - 90
            toe = max(-70, min(70, toe))
    cx, cy = foot[0] + math.cos(math.radians(toe)) * 1.8, foot[1] + math.sin(math.radians(toe)) * 1.8
    part(c, ellipse_poly(cx, cy, 3.8, 2.3, toe), SHOE_F if far else SHOE)
    # sole stripe
    sole = ellipse_poly(cx + math.sin(math.radians(toe)) * -1.4, cy + math.cos(math.radians(toe)) * 1.4, 3.6, 0.9, toe)
    overlay(c, sole, (SOLE_F if far else SOLE)[1])


def draw_arm(c, sh, ang, bend, far, fist=False):
    el = add(sh, vec(ang, UARM))
    hand = add(el, vec(ang + bend, FARM))
    skin = SKIN_F if far else SKIN
    part(c, capsule_poly(sh, el, 1.3), skin, shade_px=1)
    part(c, capsule_poly(el, hand, 1.3), skin, shade_px=1)
    part(c, ellipse_poly(hand[0], hand[1], 2.3 if fist else 2.0, 2.3 if fist else 2.0), skin, shade_px=1)


def draw_scarf(c, neck, phase, lift, lean):
    """Two flowing scarf tails trailing behind the neck."""
    for k, (ln, off) in enumerate(((13, 0.0), (9.5, 1.7))):
        pts_top, pts_bot = [], []
        for i in range(7):
            t = i / 6
            back = -t * ln
            droop = (1 - lift) * t * ln * 0.9 + 1.2 * k
            wave = math.sin(phase + t * 4 + off) * (0.6 + 1.8 * t)
            x = neck[0] - 1 + back * math.cos(math.radians(lean * 0.3))
            y = neck[1] + droop + wave
            w = 2.2 - 0.9 * t
            pts_top.append((x, y - w))
            pts_bot.append((x, y + w))
        part(c, pts_top + pts_bot[::-1], SCARF if k == 0 else darker(SCARF, 0.82), shade_px=1)
    # knot
    pass


def draw_head(c, hc, p):
    eye, mouth = p["eye"], p["mouth"]
    tilt = p.get("tilt", 0)
    # ears (back one first)
    for k, dx in enumerate((-4.5, -2.0)):
        ex, ey = hc[0] + dx, hc[1] - 6.5
        rot = -25 + k * 18 + tilt
        part(c, ellipse_poly(ex, ey, 2.0, 4.0, rot), SKIN_F if k == 0 else SKIN, shade_px=1)
        if k == 1:
            overlay(c, ellipse_poly(ex + 0.3, ey + 0.5, 0.8, 2.4, rot), PAL["pink"][1])
    # skull
    m_head = part(c, ellipse_poly(hc[0], hc[1], 7.0, 6.6), SKIN)
    # armoured head-plate (signature trait)
    overlay(c, ellipse_poly(hc[0] - 2.4, hc[1] - 4.6, 5.2, 3.6, -20 + tilt), SHELL[1], clip=m_head)
    overlay(c, ellipse_poly(hc[0] - 2.0, hc[1] - 5.6, 3.6, 1.2, -20 + tilt), SHELL[0], clip=m_head)
    overlay(c, [(hc[0] - 6, hc[1] - 2.2), (hc[0] + 1, hc[1] - 5.5), (hc[0] + 1, hc[1] - 4.8), (hc[0] - 6, hc[1] - 1.4)],
            SHELL[2], clip=m_head)
    # snout
    sx, sy = hc[0] + 6.2, hc[1] + 2.0 + (-1 if eye == "up" else (1 if eye == "down" else 0))
    part(c, ellipse_poly(sx + 0.5, sy, 5.2, 2.5, -8 if eye != "up" else -25), PAL["skin"][:1] + [PAL["skin"][0], PAL["skin"][1]], shade_px=1)
    part(c, ellipse_poly(sx + 5.2, sy - 0.6, 1.6, 1.4), PAL["dark"], shade_px=1)
    # mouth
    mx, my = hc[0] + 4.5, hc[1] + 4.6
    if mouth == "smile":
        for i, (dx, dy) in enumerate(((0, 0), (1, 1), (2, 1), (3, 0))):
            px(c, mx + dx, my + dy, OUTLINE)
    elif mouth == "open":
        part(c, ellipse_poly(mx + 1.5, my + 1.2, 1.8, 1.6), PAL["red"], shade_px=1)
    elif mouth == "grit":
        line(c, (mx, my + 1), (mx + 3, my + 1), OUTLINE)
    # eye
    ex, ey = hc[0] + 2.6, hc[1] - 0.6 + (-1 if eye == "up" else (1 if eye == "down" else 0))
    if eye in ("closed", "happy"):
        if eye == "happy":
            for dx, dy in ((-1, 1), (0, 0), (1, 0), (2, 1)):
                px(c, ex + dx, ey + dy, OUTLINE)
        else:
            line(c, (ex - 1, ey + 1), (ex + 2, ey + 1), OUTLINE)
    elif eye == "hurt":
        for d in range(-1, 2):
            px(c, ex + d, ey + d, OUTLINE)
            px(c, ex + d, ey - d, OUTLINE)
    elif eye == "x":
        for d in range(-2, 3):
            px(c, ex + d, ey + d, OUTLINE)
            px(c, ex + d, ey - d, OUTLINE)
    else:
        ry = 3.4 if eye == "wide" else 3.0
        part(c, ellipse_poly(ex, ey, 2.2, ry), PAL["eye"], shade_px=1, highlight=False)
        pdx = {"up": 0.6, "down": 0.6, "back": -0.8}.get(eye, 0.9)
        pdy = {"up": -1.2, "down": 1.2}.get(eye, 0.0)
        overlay(c, ellipse_poly(ex + pdx, ey + pdy, 1.0, 1.7 if eye != "wide" else 1.2), PAL["pupil"][1])
        px(c, ex + pdx + 0.4, ey + pdy - 1, (255, 255, 255, 255))
        # brow
        if eye == "angry" or p.get("brow"):
            line(c, (ex - 2, ey - 4), (ex + 2, ey - 3), OUTLINE)


def draw_ball(c, p):
    b = p["ball"]
    cx, cy = 32 + p["hx"], GROUND - 11 + p["hy"] + b.get("dy", 0)
    rx, ry = 11 * b.get("sx", 1), 11 * b.get("sy", 1)
    ang = b["angle"]
    for g, alpha in b.get("ghosts", ()):
        gl = Image.new("RGBA", c.size, (0, 0, 0, 0))
        part(gl, ellipse_poly(cx - g, cy, rx, ry), SHELL, outline_on=False, shade_px=3)
        gl.putalpha(gl.getchannel("A").point(lambda v: int(v * alpha)))
        c.alpha_composite(gl)
    m = part(c, ellipse_poly(cx, cy, rx, ry, n=64), SHELL, shade_px=3)
    # rotating shell bands: chords across the disc
    for k in range(-2, 3):
        a = math.radians(ang)
        nx, ny = math.cos(a), math.sin(a)
        ox, oy = cx + nx * k * 4.2, cy + ny * k * 4.2
        tx, ty = -ny * 14, nx * 14
        band = [(ox - tx - nx * 0.9, oy - ty - ny * 0.9), (ox + tx - nx * 0.9, oy + ty - ny * 0.9),
                (ox + tx + nx * 0.9, oy + ty + ny * 0.9), (ox - tx + nx * 0.9, oy - ty + ny * 0.9)]
        overlay(c, band, SHELL[3] if k % 2 else SHELL[2], clip=m)
    # skin patch (curled snout/ears) orbiting the rim to sell the spin
    a = math.radians(ang + 40)
    sx, sy = cx + math.cos(a) * rx * 0.62, cy + math.sin(a) * ry * 0.62
    overlay(c, ellipse_poly(sx, sy, 3.2, 2.4, ang + 40), SKIN[1], clip=m)
    overlay(c, ellipse_poly(sx + math.cos(a) * 1.4, sy + math.sin(a) * 1.4, 1.0, 1.0), PAL["dark"][1], clip=m)
    # fixed specular highlight
    overlay(c, ellipse_poly(cx + rx * 0.35, cy - ry * 0.45, rx * 0.28, ry * 0.16, -30), SHELL[0], clip=m)
    px(c, cx + rx * 0.5, cy - ry * 0.62, (255, 255, 255, 255))


def default_pose():
    return dict(hx=0, hy=0, lean=0, eye="open", mouth="none", tilt=0,
                armN=(20, 30), armF=(-15, 25), fistN=False, fistF=False,
                footN=(34, FOOT_Y), footF=(29, FOOT_Y), toeN=None, toeF=None,
                scarf=0.0, lift=0.2, ball=None, blur=False, head_dx=0, head_dy=0, tail=0)


def render(p):
    c = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    if p["ball"]:
        draw_ball(c, p)
        return c
    up = vec(180 + p["lean"])  # torso up-vector
    hip = (32 + p["hx"], GROUND - HIP_H + p["hy"])
    neck = add(hip, up, 9.5)
    hc = add(add(neck, up, 5.5), (1.5 + p["head_dx"], p["head_dy"]))
    shN = add(add(neck, up, -1.5), (1.2, 0))
    shF = add(add(neck, up, -1.5), (-1.8, 0))
    # far limbs
    draw_arm(c, shF, *p["armF"], far=True, fist=p["fistF"])
    if p["blur"]:
        blur = Image.new("RGBA", c.size, (0, 0, 0, 0))
        ring = m_and(poly_mask(CELL, CELL, ellipse_poly(hip[0] + 2, hip[1] + 5, 9.5, 6.0)),
                     m_not(poly_mask(CELL, CELL, ellipse_poly(hip[0] + 2, hip[1] + 5, 7.0, 3.6))))
        blur.paste(Image.new("RGBA", c.size, PAL["shoe"][1][:3] + (150,)), (0, 0), ring)
        ring2 = m_and(poly_mask(CELL, CELL, ellipse_poly(hip[0] + 2, hip[1] + 5, 9.5, 6.0)),
                      m_not(poly_mask(CELL, CELL, ellipse_poly(hip[0] + 2.5, hip[1] + 4, 9.5, 6.0))))
        blur.paste(Image.new("RGBA", c.size, PAL["sole"][1][:3] + (170,)), (0, 0), ring2)
        c.alpha_composite(blur)
    draw_leg(c, (hip[0] - 1.5, hip[1]), p["footF"], far=True, toe=p["toeF"])
    # tail (banded, pointing back)
    tb = add(hip, up, 1)
    tt = add(tb, vec(-60 - p["lean"] * 0.4 + p["tail"], 8))
    part(c, [add(tb, (0, -2)), add(tb, (0, 2.2)), tt], SHELL, shade_px=1)
    draw_scarf(c, add(neck, (-1, 1.5)), p["scarf"], p["lift"], p["lean"])
    # torso: cream belly in front, big banded shell dome on the back
    body_c = add(hip, up, 4.5)
    part(c, ellipse_poly(body_c[0] + 0.5, body_c[1], 5.2, 6.6, p["lean"]), PAL["rock3"])
    sc = add(add(body_c, vec(-90 + p["lean"], 2.4)), up, 1.0)
    shell_pts = ellipse_poly(sc[0], sc[1], 6.4, 8.4, p["lean"], n=40)
    m_shell = part(c, shell_pts, SHELL, shade_px=2)
    for k in (-4.5, -1.5, 1.5, 4.5):
        a = add(sc, up, k)
        b = add(a, vec(90 + p["lean"], 8))
        a2 = add(a, vec(-90 + p["lean"], 8))
        overlay(c, [add(a2, up, -0.5), add(b, up, -0.5), add(b, up, 0.5), add(a2, up, 0.5)], SHELL[3], clip=m_shell)
        overlay(c, [add(a2, up, 0.5), add(b, up, 0.5), add(b, up, 1.4), add(a2, up, 1.4)], SHELL[0],
                clip=m_and(m_shell, poly_mask(CELL, CELL, ellipse_poly(sc[0] + 1, sc[1], 4.6, 7.0, p["lean"]))))
    # scarf knot sits on top of the shell
    knot = add(neck, (0.5, 1))
    part(c, ellipse_poly(knot[0], knot[1], 4.0, 2.2, p["lean"] * 0.5), SCARF, shade_px=1)
    # near leg, head, near arm
    draw_leg(c, (hip[0] + 1.5, hip[1]), p["footN"], far=False, toe=p["toeN"])
    draw_head(c, hc, p)
    draw_arm(c, shN, *p["armN"], far=False, fist=p["fistN"])
    return c


# ---------------------------------------------------------------------------
# Animation poses
# ---------------------------------------------------------------------------
def P(**kw):
    p = default_pose()
    p.update(kw)
    return p


def gait(i, n, A, B, lean, arm_amp, elbow, bounce, scarf_speed, lift, hipx=0, eye="open", blur=False, mouth="none"):
    t = 2 * math.pi * i / n
    hx = hipx
    hip_x = 32 + hx
    bob = -abs(math.sin(t)) * bounce
    def foot(ph):
        x = hip_x + 1 + A * math.cos(ph)
        y = FOOT_Y - B * max(0.0, -math.sin(ph))
        return (x, y)
    return P(hx=hx, hy=bob + (2 if A > 6 else 1), lean=lean, footN=foot(t), footF=foot(t + math.pi),
             armN=(-arm_amp * math.cos(t) + lean * 0.5, elbow), armF=(arm_amp * math.cos(t) + lean * 0.5, elbow),
             fistN=A > 6, fistF=A > 6, scarf=t * scarf_speed, lift=lift, eye=eye, blur=blur, mouth=mouth)


def anim_idle(i, n):
    breathe = [0, 0, 1, 1, 0, 0][i]
    eye = "closed" if i == 4 else "open"
    tap = -2 if i == 5 else 0
    return P(hy=breathe * 0.6, armN=(22 + breathe * 3, 35), armF=(-12, 25), eye=eye, scarf=i * 1.05, lift=0.15,
             footN=(36, FOOT_Y + tap), toeN=-25 if tap else None, mouth="smile" if i in (2, 3) else "none")


def anim_walk(i, n):
    return gait(i, n, A=5, B=3, lean=6, arm_amp=35, elbow=30, bounce=1, scarf_speed=1, lift=0.35)


def anim_run(i, n):
    return gait(i, n, A=7, B=6, lean=16, arm_amp=65, elbow=75, bounce=1.5, scarf_speed=2, lift=0.7, mouth="smile")


def anim_sprint(i, n):
    p = gait(i, n, A=8.5, B=8, lean=28, arm_amp=20, elbow=10, bounce=1, scarf_speed=3, lift=1.0, blur=True, mouth="grit")
    p["armN"] = (-70 + 8 * math.sin(i), 15)
    p["armF"] = (-60 + 8 * math.cos(i), 15)
    p["brow"] = True
    return p


def anim_accel(i, n):
    k = i / (n - 1)
    return gait(i, n, A=5 + 3 * k, B=3 + 4 * k, lean=4 + 22 * k, arm_amp=35 + 25 * k, elbow=40 + 30 * k,
                bounce=1, scarf_speed=1.5 + k, lift=0.3 + 0.6 * k, mouth="grit")


def anim_brake(i, n):
    jit = [0, 1, 0, -1][i]
    return P(hx=-2 + jit * 0.5, hy=2, lean=-20, eye="wide", mouth="open",
             footN=(42, FOOT_Y), toeN=-30, footF=(27, FOOT_Y - 0.5),
             armN=(120 + 25 * math.sin(i * 1.6), 30), armF=(150 + 25 * math.cos(i * 1.6), 30),
             scarf=i * 2, lift=0.9 - 0.1 * jit)


def anim_jump(i, n):
    if i == 0:
        return P(hy=3, lean=10, footN=(35, FOOT_Y), footF=(29, FOOT_Y), armN=(-30, 20), armF=(-40, 20), lift=0.3,
                 mouth="grit")
    if i == 1:
        return P(hy=-4, lean=-4, footN=(33, FOOT_Y - 2), footF=(30, FOOT_Y - 1), toeN=50, toeF=50,
                 armN=(160, 10), armF=(170, 10), fistN=True, fistF=True, lift=-0.3, eye="up", mouth="open")
    if i == 2:
        return P(hy=-6, lean=30, head_dy=2, footN=(38, FOOT_Y - 9), footF=(35, FOOT_Y - 10),
                 armN=(70, 90), armF=(60, 90), lift=0.2, eye="closed", scarf=1)
    return P(ball=dict(angle=(i - 3) * 50, dy=-6, sx=1, sy=1))


def anim_roll(i, n):
    return P(ball=dict(angle=i * 45, dy=-4))


def anim_land(i, n):
    d = [5, 3, 1, 0][i]
    return P(hy=d, lean=12 * d / 5, footN=(37, FOOT_Y), footF=(27, FOOT_Y),
             armN=(70 - 10 * d, 40), armF=(-50 + 5 * d, 30), lift=0.1 + 0.1 * d, scarf=i * 1.5,
             eye="closed" if i == 0 else "open", mouth="smile" if i == 3 else "none")


def anim_charge(i, n):
    wob = [0, 1, 0, -1, 0, 1][i]
    return P(hx=-2, ball=dict(angle=i * 70, sx=1.12, sy=0.86, dy=1.5, ghosts=((1 + wob, 0.0),)))


def anim_dashroll(i, n):
    return P(ball=dict(angle=i * 60, sx=1.08, sy=0.95, dy=0, ghosts=((6, 0.35), (12, 0.18))))


def anim_strike(i, n):
    if i == 0:
        return P(hy=-6, lean=40, head_dy=2, footN=(36, FOOT_Y - 9), footF=(33, FOOT_Y - 10),
                 armN=(60, 100), armF=(50, 100), eye="closed", lift=0.4)
    k = min(1, (i - 1) / 2)
    return P(hx=-3, hy=-8, lean=40 + 35 * k, footN=(18 - 2 * k, FOOT_Y - 12 + 2 * (i % 2)),
             footF=(16, FOOT_Y - 8 - 2 * (i % 2)), toeN=-60, toeF=-60, armN=(100, 0), armF=(85, 10),
             fistN=True, fistF=True, eye="angry", brow=True, mouth="grit", lift=1.0, scarf=i * 2.4, head_dx=1)


def anim_hurt(i, n):
    s = [0, 1, 0, 1][i]
    return P(hx=-2, hy=-3, lean=-22, eye="hurt", mouth="open", footN=(39, FOOT_Y - 4), footF=(25, FOOT_Y - 3),
             toeN=40, toeF=-20, armN=(150 + 20 * s, 30), armF=(195 - 20 * s, 20), lift=-0.4, scarf=i * 2.5)


def anim_fall(i, n):
    s = math.sin(i * math.pi / 2)
    return P(hy=-3, lean=-6, eye="wide", mouth="open", footN=(36, FOOT_Y - 2 - s), footF=(29, FOOT_Y - 1 + s),
             toeN=30, toeF=30, armN=(150 + 20 * s, 20), armF=(170 - 20 * s, 20), lift=-0.8, scarf=i * 1.8)


def anim_drown(i, n):
    eye = "wide" if i < 3 else ("hurt" if i < 5 else "x")
    s = [0, 1, 0, 1, 0, 0][i]
    return P(hy=-2 - i * 0.6, lean=-8, eye=eye, mouth="open", footN=(35, FOOT_Y - 1 - s), footF=(29, FOOT_Y),
             toeN=30, armN=(165 - 20 * s, 25), armF=(140 + 20 * s, 25), fistN=True, lift=-0.6 + s * 0.2,
             scarf=i * 0.8)


def anim_defeat(i, n):
    lean = [-10, -25, -40, -55, -70, -82][i]
    return P(hx=-i * 0.5, hy=-3 - i * 1.5, lean=lean, eye="x", mouth="open", footN=(37 + i, FOOT_Y - 3 - i * 2),
             footF=(30 + i, FOOT_Y - 2 - i * 2), toeN=40, toeF=40, armN=(150 + i * 5, 30), armF=(195, 20),
             lift=-0.9, scarf=i * 1.5)


def anim_victory(i, n):
    hop = [0, -2, -4, -5, -4, -2, 0, 0][i]
    pump = i in (2, 3, 4)
    return P(hy=hop, lean=-4 if pump else 4, eye="happy" if pump else "open", mouth="smile",
             footN=(35, FOOT_Y + hop * 0.0) if hop == 0 else (35, FOOT_Y - 2), footF=(29, FOOT_Y) if hop == 0 else (28, FOOT_Y - 1),
             toeN=None if hop == 0 else 35, toeF=None if hop == 0 else 35,
             armN=(175, 5) if pump else (40, 90), fistN=True, armF=(-20, 30), lift=0.4 + (0.4 if hop else 0),
             scarf=i * 1.6)


def anim_balance(i, n):
    s = [0, 1, 2, 1][i]
    return P(hx=2, lean=18 + 3 * s, eye="wide", mouth="open", footN=(39, FOOT_Y - 3 - s), toeN=-10,
             footF=(30, FOOT_Y), armN=(120 + 30 * s, 20), armF=(200 - 25 * s, 20), lift=0.3, scarf=i * 1.5)


def anim_lookup(i, n):
    k = [0.3, 0.6, 0.9, 1.0][i]
    return P(lean=-5 * k, eye="up", head_dy=-k, head_dx=-k * 0.5, tilt=-10 * k, armN=(25, 35), armF=(-12, 25),
             scarf=i * 0.5, lift=0.15)


def anim_crouch(i, n):
    k = [0.3, 0.6, 0.9, 1.0][i]
    return P(hy=5 * k, lean=16 * k, eye="down", head_dy=1.5 * k, footN=(36 + k, FOOT_Y), footF=(27, FOOT_Y),
             armN=(40 + 20 * k, 40), armF=(10, 35), scarf=i * 0.5, lift=0.1)


STAND = (24, 26, 16, 30)
BALL = (22, 34, 20, 22)
CROUCH = (24, 34, 16, 22)

ANIMS = [
    # name, frames, fps, loop, posefn, hitbox
    ("idle", 6, 6, True, anim_idle, STAND),
    ("walk", 8, 12, True, anim_walk, STAND),
    ("run", 8, 16, True, anim_run, STAND),
    ("sprint", 8, 24, True, anim_sprint, STAND),
    ("accelerate", 6, 14, False, anim_accel, STAND),
    ("brake", 4, 12, True, anim_brake, STAND),
    ("jump", 6, 18, False, anim_jump, STAND),
    ("roll", 8, 24, True, anim_roll, BALL),
    ("land", 4, 16, False, anim_land, STAND),
    ("spindash_charge", 6, 24, True, anim_charge, BALL),
    ("spindash_move", 8, 30, True, anim_dashroll, BALL),
    ("dash_strike", 6, 16, False, anim_strike, (18, 24, 26, 20)),
    ("hurt", 4, 10, True, anim_hurt, STAND),
    ("fall", 4, 10, True, anim_fall, STAND),
    ("drown", 6, 6, False, anim_drown, STAND),
    ("defeat", 6, 10, False, anim_defeat, None),
    ("victory", 8, 10, True, anim_victory, STAND),
    ("balance", 4, 8, True, anim_balance, STAND),
    ("look_up", 4, 12, False, anim_lookup, STAND),
    ("crouch", 4, 12, False, anim_crouch, CROUCH),
]


def build():
    sheet = Sheet(CELL, CELL, 8)
    for name, n, fps, loop, fn, hb in ANIMS:
        frames = [render(fn(i, n)) for i in range(n)]
        sheet.add(name, frames, fps=fps, loop=loop, hitbox=hb)
    img = sheet.save(asset_path("characters", "rollo", "rollo_spritesheet.png"),
                     asset_path("metadata", "rollo_spritesheet.json"), "rollo", (0.5, GROUND / CELL),
                     extra_meta={"character": "Rollo", "baselineY": GROUND,
                                 "notes": "Faces right. Flip with setFlipX(true) for left. Ball hitbox for roll/spindash."})
    return img


if __name__ == "__main__":
    from common import preview, ROOT
    import os
    img = build()
    preview(img, os.path.join(ROOT, "tools", "previews", "rollo.png"), scale=3, grid=(64, 64))
