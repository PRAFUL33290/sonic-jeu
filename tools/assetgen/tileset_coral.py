"""CORAL CLIFFS ZONE tileset (zone 1). 16x16 tiles, Tiled-compatible JSON.

Terrain pieces are rendered as continuous blocks from a depth function, so
strata, grass and edges stay seamless; blocks are then cut into 16x16 tiles,
de-duplicated, and every tile gets physics properties (heights for slopes).
"""
import hashlib
import math
import os

from PIL import Image, ImageDraw

from common import (PAL, OUTLINE, asset_path, bayer, ellipse_poly, lerp_c, part, overlay, poly_mask, px,
                    write_json, darker, capsule_poly, m_and)

T = 16
COLS = 16
TURF, R1, R2, R3 = PAL["turf"], PAL["rock1"], PAL["rock2"], PAL["rock3"]
SURF = 3  # surface sits 3px below the top of a "top" tile (room for grass blades)


def h32(*a):
    return int(hashlib.md5(repr(a).encode()).hexdigest()[:8], 16)


# --------------------------------------------------------------------------
# Material functions (period 16 => seamless)
# --------------------------------------------------------------------------
def strata(wx, wy, variant=0, cave=False):
    x, y = wx % 16, wy % 16
    wave = 1 if (x // 4) % 4 in (1, 2) else 0
    r = (y + wave) % 16
    # band layout (16 rows): terracotta / orange / cream with dark seams
    if r < 4:
        rmp, tone = R1, 1
    elif r == 4:
        rmp, tone = R1, 3
    elif r < 9:
        rmp, tone = R2, 1
    elif r == 9:
        rmp, tone = R2, 3
    elif r < 14:
        rmp, tone = R3, 1
    else:
        rmp, tone = R1, 2
    # dither between tone and highlight at the top of each band
    if r in (0, 5, 10) and bayer(x, y) < 0.5:
        tone = 0
    if r in (3, 8, 13) and bayer(x, y) < 0.5:
        tone = 2
    # pebbles
    hsh = h32("p", x // 3, r // 3, variant)
    if hsh % 7 == 0 and x % 3 == 1 and r % 3 == 1 and tone == 1:
        tone = 2
    col = rmp[min(tone, len(rmp) - 1)]
    if cave:
        col = lerp_c(col, (34, 18, 48, 255), 0.55)
    return col


BLADES = [2, 0, 3, 1, 0, 2, 3, 0, 1, 3, 0, 2, 1, 0, 3, 1]
FRINGE = [3, 2, 4, 1, 3, 4, 2, 0, 3, 4, 2, 3, 1, 4, 3, 2]


def render_block(w, h, depth_fn, origin=(0, 0), cave_fn=None):
    """depth_fn(x, y) -> (depth, u) ; depth<0 = above surface by -depth px, None = empty."""
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ground = [[False] * w for _ in range(h)]
    depth = [[None] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r = depth_fn(x, y)
            if r is None:
                continue
            d, u = r
            depth[y][x] = (d, u)
            if d >= 0:
                ground[y][x] = True
    pix = img.load()
    ox, oy = origin
    for y in range(h):
        for x in range(w):
            r = depth[y][x]
            if r is None:
                continue
            d, u = r
            ui = int(math.floor(u)) % 16
            if d < 0:
                if -d <= BLADES[ui]:
                    pix[x, y] = TURF[1] if -d < BLADES[ui] else TURF[0]
                continue
            if d < 1:
                col = TURF[0]
            elif d < 3:
                col = TURF[1]
            elif d < 4:
                col = TURF[2]
            elif d < 4 + FRINGE[ui]:
                col = TURF[2] if d < 3 + FRINGE[ui] else TURF[3]
            else:
                col = strata(x + ox, y + oy, cave=bool(cave_fn and cave_fn(x, y)))
                if d < 6 + FRINGE[ui]:
                    col = lerp_c(col, R1[3], 0.45)
            pix[x, y] = col
    # outline + side shading on non-grass borders
    def empty(xx, yy):
        if not (0 <= xx < w and 0 <= yy < h):
            return False  # block border continues into the neighbouring tile
        return not ground[yy][xx]
    edge = set()
    for y in range(h):
        for x in range(w):
            if not ground[y][x]:
                continue
            d = depth[y][x][0]
            if d < 4:
                continue
            if any(empty(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                edge.add((x, y))
    for (x, y) in edge:
        pix[x, y] = OUTLINE
    for (x, y) in edge:
        for dx, dy in ((1, 0), (-1, 0), (0, -1), (0, 1), (2, 0), (-2, 0), (0, -2)):
            xx, yy = x + dx, y + dy
            if 0 <= xx < w and 0 <= yy < h and ground[yy][xx] and (xx, yy) not in edge and depth[yy][xx][0] >= 6:
                c = pix[xx, yy]
                pix[xx, yy] = lerp_c(c, R1[3], 0.5)
    return img, ground


# --------------------------------------------------------------------------
# Atlas with de-duplication + Tiled properties
# --------------------------------------------------------------------------
class Atlas:
    def __init__(self):
        self.tiles = []        # list of Image
        self.props = []        # list of dict
        self.index = {}
        self.prefabs = {}
        self.anims = {}

    def add_tile(self, img, props, dedupe=True):
        key = img.tobytes() + repr(sorted(props.items())).encode()
        if dedupe and key in self.index:
            return self.index[key]
        if img.getbbox() is None:
            return -1
        tid = len(self.tiles)
        self.tiles.append(img)
        self.props.append(props)
        self.index[key] = tid
        return tid

    def add_block(self, name, img, prop_fn, dedupe=True):
        w, h = img.size
        grid = []
        for ty in range(h // T):
            row = []
            for tx in range(w // T):
                tile = img.crop((tx * T, ty * T, tx * T + T, ty * T + T))
                row.append(self.add_tile(tile, prop_fn(tx, ty, tile), dedupe))
            grid.append(row)
        self.prefabs[name] = grid
        return grid

    def save(self, png, js, name, extra):
        rows = math.ceil(len(self.tiles) / COLS)
        sheet = Image.new("RGBA", (COLS * T, rows * T), (0, 0, 0, 0))
        for i, t in enumerate(self.tiles):
            sheet.alpha_composite(t, ((i % COLS) * T, (i // COLS) * T))
        os.makedirs(os.path.dirname(png), exist_ok=True)
        sheet.save(png, optimize=True)
        tiles = []
        for i, p in enumerate(self.props):
            entry = {"id": i, "properties": [
                {"name": k, "type": "string" if isinstance(v, str) else ("bool" if isinstance(v, bool) else
                                                                        ("int" if isinstance(v, int) else "float")),
                 "value": v} for k, v in sorted(p.items())]}
            if i in self.anims:
                entry["animation"] = [{"tileid": f, "duration": d} for f, d in self.anims[i]]
            tiles.append(entry)
        data = {
            "type": "tileset", "version": "1.10", "tiledversion": "1.10.2", "name": name,
            "image": os.path.relpath(png, os.path.dirname(js)).replace(os.sep, "/"),
            "imagewidth": sheet.width, "imageheight": sheet.height,
            "tilewidth": T, "tileheight": T, "tilecount": len(self.tiles), "columns": COLS,
            "margin": 0, "spacing": 0, "tiles": tiles,
            "prefabs": {k: v for k, v in self.prefabs.items()},
        }
        data.update(extra)
        write_json(js, data)
        return sheet


def heights_from_ground(ground, tx, ty):
    """Solid height per column (from the bottom), ignoring grass blades."""
    hs = []
    for x in range(T):
        col = [ground[ty * T + y][tx * T + x] for y in range(T)]
        if not any(col):
            hs.append(0)
        else:
            top = col.index(True)
            hs.append(T - top)
    return hs


def classify(hs, base=None):
    if all(v == 0 for v in hs):
        return {"type": "decor", "collides": False}
    if all(v == 16 for v in hs):
        return {"type": "solid", "collides": True}
    if all(v == hs[0] for v in hs):
        return {"type": "solid", "collides": True, "heights": ",".join(map(str, hs)), "top": 16 - hs[0]}
    ang = math.degrees(math.atan2(hs[-1] - hs[0], 15))
    return {"type": "slope", "collides": True, "heights": ",".join(map(str, hs)), "angle": round(ang, 1)}


def terrain_props(ground, extra=None):
    def fn(tx, ty, tile):
        p = classify(heights_from_ground(ground, tx, ty))
        if extra:
            p.update(extra)
        return p
    return fn


# --------------------------------------------------------------------------
# Pieces
# --------------------------------------------------------------------------
def piece_surface(w_tiles, h_tiles, surf, left_open=False, right_open=False, bottom=None, origin=(0, 0)):
    """Ground below surf(x) (y px). left/right_open => mass ends with a cliff edge."""
    W, H = w_tiles * T, h_tiles * T

    def dfn(x, y):
        s = surf(x)
        if s is None:
            return None
        if bottom is not None and y > bottom(x):
            return None
        return (y - s, x + origin[0])
    img, ground = render_block(W, H, dfn, origin)
    return img, ground


def build_atlas():
    A = Atlas()
    # --- fills -----------------------------------------------------------
    for v in range(3):
        img = Image.new("RGBA", (T, T))
        for y in range(T):
            for x in range(T):
                img.putpixel((x, y), strata(x, y, variant=v))
        if v == 1:  # fossil spiral shell
            d = ImageDraw.Draw(img)
            for i in range(14):
                a = i * 0.7
                r = 0.4 * i
                img.putpixel((int(8 + math.cos(a) * r * 0.9), int(8 + math.sin(a) * r * 0.9)), R3[3])
        if v == 2:  # crack
            for i, (x, y) in enumerate([(3, 2), (4, 3), (4, 4), (5, 5), (6, 5), (6, 6), (7, 7), (7, 8), (9, 9), (10, 9)]):
                img.putpixel((x, y), R1[3])
        A.prefabs[f"fill_{v}"] = [[A.add_tile(img, {"type": "solid", "collides": True}, dedupe=False)]]
    # secret passage: looks like fill (tiny hint crack) but is passable
    sec = A.tiles[A.prefabs["fill_0"][0][0]].copy()
    for x, y in [(11, 3), (12, 4), (12, 5)]:
        sec.putpixel((x, y), R1[2])
    A.prefabs["secret_passage"] = [[A.add_tile(sec, {"type": "secret", "collides": False, "secret": True}, dedupe=False)]]

    # --- flat ground with grass, plus both cliff ends -------------------
    img, g = piece_surface(3, 3, lambda x: SURF)
    A.add_block("flat", img, terrain_props(g))
    img, g = piece_surface(3, 3, lambda x: SURF if x >= 3 else None)
    A.add_block("edge_left", img, terrain_props(g))
    img, g = piece_surface(3, 3, lambda x: SURF if x < 45 else None)
    A.add_block("edge_right", img, terrain_props(g))
    # floating chunk with underside (bottom edge + corners)
    img, g = piece_surface(4, 2, lambda x: SURF if 2 <= x < 62 else None, bottom=lambda x: 26 + (2 if 10 < x < 54 else 0) + ((x // 5) % 2))
    A.add_block("floating_island", img, terrain_props(g))

    # --- slopes (approximations: 1:4 ~14deg, 1:2 ~27deg, 1:1 = 45deg) ----
    for name, run in (("slope14", 4), ("slope27", 2), ("slope45", 1)):
        rise_tiles = 1
        n = run  # tiles of horizontal run for one tile of rise
        W = (n + 2) * T
        hgt = 3
        def up(x, n=n):
            if x < T:
                return SURF + T
            if x >= T + n * T:
                return SURF
            return SURF + T - (x - T + 1) * T / (n * T)
        img, g = piece_surface(n + 2, hgt, lambda x, up=up: round(up(x)))
        A.add_block(f"{name}_up", img, terrain_props(g))
        img, g = piece_surface(n + 2, hgt, lambda x, up=up, W=W: round(up(W - 1 - x)))
        A.add_block(f"{name}_down", img, terrain_props(g))

    # --- smooth curve / launch ramp (quarter pipe lip) -------------------
    def ramp(x):
        R = 48.0
        if x < 16:
            return SURF + 48
        xx = x - 16
        if xx >= 40:
            return None
        return SURF + 48 - (R - math.sqrt(max(0, R * R - xx * xx)))
    img, g = piece_surface(4, 4, lambda x: (round(ramp(x)) if ramp(x) is not None else None))
    A.add_block("launch_ramp", img, terrain_props(g, {"ramp": True}))

    # --- 360 loop (12x12 tiles), grass on the inner face -----------------
    Rin, Rout, C, CY = 80, 92, 96, 11 * T + SURF - 80
    def loop_d(x, y):
        if y >= CY + Rin:  # merge the bottom of the loop with flat ground
            return (y - (CY + Rin), x)
        dx, dy = x + 0.5 - C, y + 0.5 - CY
        r = math.hypot(dx, dy)
        if r > Rout or r < Rin - 4:
            return None
        u = (math.atan2(dy, dx) + math.pi) * Rin
        return (r - Rin, u)
    img, g = render_block(192, 192, loop_d)
    def loop_props(tx, ty, tile):
        q = ("top" if ty < 6 else "bottom") + ("_left" if tx < 6 else "_right")
        hs = heights_from_ground(g, tx, ty)
        p = {"type": "loop", "collides": True, "loopQuadrant": q, "loopRadius": Rin, "loopCenterTileX": 6,
             "loopCenterTileY": 6, "loopCenterPx": [C, CY]}
        if all(v == 0 for v in hs):
            p = {"type": "decor", "collides": False}
        return p
    A.add_block("loop_360", img, loop_props, dedupe=False)
    # half-pipe (= lower half of a loop, used as a U-turn / half loop)
    A.prefabs["half_loop"] = A.prefabs["loop_360"][6:]

    # --- tunnel: rock arch whose tube floor lines up with ground level ------
    TOP, FLOOR = 19, 3 * T + SURF
    def tun_d(x, y):
        if TOP <= y < FLOOR:
            return None
        if y < TOP and not (3 <= x < 93):
            return None
        s = SURF + (0 if 10 <= x < 86 else (abs(x - 48) - 38) // 2)
        if y < TOP and y < s - 3:
            return None
        return (y - s, x) if y < TOP else (y - FLOOR, x)
    img, g = render_block(96, 64, tun_d)
    tube = Image.new("RGBA", img.size, (0, 0, 0, 0))
    for y in range(TOP, FLOOR):
        for x in range(96):
            tube.putpixel((x, y), OUTLINE if y == TOP else strata(x, y, cave=True))
    tube.alpha_composite(img)
    img = tube
    def tun_props(tx, ty, tile):
        p = classify(heights_from_ground(g, tx, ty))
        if ty in (1, 2):
            p = {"type": "decor", "collides": False, "tunnel": True}
        return p
    A.add_block("tunnel", img, tun_props, dedupe=True)

    # --- cliff face / climbable wall ------------------------------------
    cl = Image.new("RGBA", (T, 2 * T))
    for y in range(2 * T):
        for x in range(T):
            c = strata(x, y, variant=0)
            if x < 2:
                c = OUTLINE if x == 0 else lerp_c(c, R1[3], 0.6)
            cl.putpixel((x, y), c)
    A.add_block("cliff_face", cl, lambda tx, ty, t: {"type": "solid", "collides": True, "cliff": True})
    clw = Image.new("RGBA", (T, T))
    for y in range(T):
        for x in range(T):
            c = strata(x, y, variant=0)
            if x == 0:
                c = OUTLINE
            elif x in (3, 4, 11, 12) and y % 4 != 3:
                c = TURF[2] if (x + y) % 3 else TURF[1]   # vines
            if y % 8 == 7 and 1 < x < 15:
                c = R1[3]                                    # hand-hold ledges
            if y % 8 == 6 and 1 < x < 15:
                c = R3[0]
            clw.putpixel((x, y), c)
    A.add_block("climb_wall", clw, lambda tx, ty, t: {"type": "climbable", "collides": True, "climbable": True})

    # --- breakable rock wall (2x2) & boulder (2x2) -------------------------
    for name, cracked in (("breakable_wall", True), ("boulder", False)):
        im = Image.new("RGBA", (2 * T, 2 * T), (0, 0, 0, 0))
        if cracked:
            pts = [(1, 2), (30, 1), (31, 30), (0, 31)]
            m = part(im, pts, R1, shade_px=3)
            for seg in [((6, 4), (12, 12), (9, 20), (14, 28)), ((20, 3), (17, 11), (24, 17), (22, 27)), ((3, 16), (11, 14))]:
                for a, b in zip(seg, seg[1:]):
                    ImageDraw.Draw(im).line([a, b], fill=OUTLINE)
            for x, y in ((8, 7), (25, 22), (5, 25)):
                overlay(im, ellipse_poly(x, y, 2, 1.5), R1[0], clip=m)
            props = {"type": "breakable", "collides": True, "breakable": True, "breakBy": "knuckle,dash"}
        else:
            m = part(im, ellipse_poly(16, 17.5, 15, 13.5, n=48), R2, shade_px=3)
            overlay(im, ellipse_poly(21, 10, 5, 3, -20), R2[0], clip=m)
            overlay(im, ellipse_poly(10, 22, 4, 2.5, 10), R2[3], clip=m)
            props = {"type": "solid", "collides": True, "boulder": True}
        A.add_block(name, im, lambda tx, ty, t, props=props: dict(props))

    # --- one-way floating platform (3 tiles) --------------------------------
    im = Image.new("RGBA", (3 * T, T), (0, 0, 0, 0))
    m = part(im, [(1, 4), (46, 4), (44, 11), (36, 14), (12, 14), (3, 11)], R2, shade_px=2)
    for x in range(1, 47):
        for y in range(1, 7):
            if y >= 4 - (BLADES[x % 16] > 1) and (y < 7):
                if 1 <= x <= 46 and y <= 6:
                    im.putpixel((x, y), TURF[1] if y > 3 else TURF[0])
    for x in range(2, 46):
        im.putpixel((x, 4), TURF[0])
    A.add_block("platform", im, lambda tx, ty, t: {"type": "oneway", "collides": True, "oneway": True, "top": 4})

    # --- wooden bridge plank + post ---------------------------------------
    br = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    wood = PAL["rock1"]
    part(br, [(0, 5), (15, 5), (15, 10), (0, 10)], [hexc for hexc in [(222, 150, 90, 255), (170, 96, 52, 255), (110, 56, 32, 255)]], shade_px=1)
    for x in (0, 8):
        br.putpixel((x, 7), OUTLINE)
        br.putpixel((x, 8), OUTLINE)
    ImageDraw.Draw(br).line([(0, 2), (15, 2)], fill=(238, 220, 170, 255))
    ImageDraw.Draw(br).line([(0, 3), (15, 3)], fill=(150, 120, 80, 255))
    A.add_block("bridge", br, lambda tx, ty, t: {"type": "oneway", "collides": True, "oneway": True, "top": 5,
                                                   "bridge": True})
    post = Image.new("RGBA", (T, 2 * T), (0, 0, 0, 0))
    part(post, [(6, 2), (10, 2), (10, 31), (6, 31)], [(222, 150, 90, 255), (170, 96, 52, 255), (110, 56, 32, 255)])
    part(post, ellipse_poly(8, 3, 3.5, 2.5), [(255, 200, 140, 255), (200, 120, 70, 255), (120, 60, 30, 255)])
    A.add_block("bridge_post", post, lambda tx, ty, t: {"type": "decor", "collides": False})

    # --- spikes (hazard tile) ------------------------------------------------
    sp = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    for i in range(4):
        part(sp, [(i * 4, 15), (i * 4 + 2, 3), (i * 4 + 3.9, 15)], PAL["metal"], shade_px=1)
    A.add_block("spikes", sp, lambda tx, ty, t: {"type": "hazard", "collides": True, "hazard": True})

    # --- decoration: coral tree, sunbloom, flowers, bushes --------------------
    tree = Image.new("RGBA", (3 * T, 5 * T), (0, 0, 0, 0))
    trunk = PAL["rock1"]
    for i in range(10):
        y0 = 78 - i * 6
        xo = 24 + math.sin(i * 0.6) * 3
        part(tree, ellipse_poly(xo, y0, 3.2, 3.6), [(255, 210, 160, 255), (196, 120, 70, 255), (120, 66, 40, 255)], shade_px=1)
    fr = [PAL["turf"], PAL["pink"], PAL["turf"], PAL["pink"], PAL["turf"]]
    for k, ang in enumerate((-150, -110, -70, -30, 10)):
        a = math.radians(ang)
        pts = []
        for j in range(9):
            t = j / 8
            x = 24 + math.cos(a) * 21 * t
            y = 22 + math.sin(a) * 14 * t + 10 * t * t
            pts.append((x, y))
        top = [(x, y - 3.2 * (1 - abs(0.5 - j / 8) * 1.4)) for j, (x, y) in enumerate(pts)]
        bot = [(x, y + 2.4 * (1 - abs(0.5 - j / 8) * 1.4)) for j, (x, y) in enumerate(pts)]
        part(tree, top + bot[::-1], fr[k], shade_px=1)
    part(tree, ellipse_poly(24, 21, 4, 3.5), PAL["orange"], shade_px=1)
    A.add_block("coral_tree", tree, lambda tx, ty, t: {"type": "decor", "collides": False})

    def sunbloom(frame):
        im = Image.new("RGBA", (T, 2 * T), (0, 0, 0, 0))
        part(im, [(7, 12), (9, 12), (9, 31), (7, 31)], TURF, shade_px=1)
        part(im, ellipse_poly(11, 22, 3.5, 1.6, -30), TURF, shade_px=1)
        rot = frame * 22.5
        for k in range(8):
            a = math.radians(rot + k * 45)
            part(im, ellipse_poly(8 + math.cos(a) * 4.2, 8 + math.sin(a) * 4.2, 2.6, 1.5, math.degrees(a)), PAL["pink"], shade_px=1)
        part(im, ellipse_poly(8, 8, 3.2, 3.2), PAL["gold"], shade_px=1)
        px(im, 7, 7, OUTLINE); px(im, 10, 7, OUTLINE)
        return im
    ids = []
    for f in range(2):
        g = A.add_block(f"sunbloom_f{f}", sunbloom(f), lambda tx, ty, t: {"type": "decor", "collides": False})
        ids.append(g)
    for r in range(2):
        A.anims[ids[0][r][0]] = [(ids[0][r][0], 400), (ids[1][r][0], 400)]
    A.prefabs["sunbloom"] = ids[0]
    for v, col in enumerate((PAL["pink"], PAL["yellow"], PAL["purple"])):
        im = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        for k, (x, h) in enumerate(((4, 7), (9, 10), (13, 6))):
            ImageDraw.Draw(im).line([(x, 15), (x, 15 - h)], fill=TURF[2])
            part(im, ellipse_poly(x, 15 - h, 1.8, 1.8), col, shade_px=1)
        A.add_block(f"flowers_{v}", im, lambda tx, ty, t: {"type": "decor", "collides": False})
    bush = Image.new("RGBA", (2 * T, T), (0, 0, 0, 0))
    for (x, y, r) in ((8, 10, 6), (16, 8, 7.5), (24, 10, 6)):
        part(bush, ellipse_poly(x, y, r, r - 1), TURF, shade_px=2)
    for (x, y) in ((10, 7), (20, 6), (25, 9)):
        overlay(bush, ellipse_poly(x, y, 1, 1), PAL["pink"][1])
    A.add_block("bush", bush, lambda tx, ty, t: {"type": "decor", "collides": False})

    # --- waterfall + water (animated, 4 frames) -----------------------------
    WATER = [(220, 255, 255, 255), (110, 210, 250, 255), (50, 140, 230, 255), (30, 80, 180, 255)]
    wf_ids, ws_ids, wb_ids = [], [], []
    for f in range(4):
        wf = Image.new("RGBA", (T, T))
        ws = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        wb = Image.new("RGBA", (T, T))
        for y in range(T):
            for x in range(T):
                stripe = (x * 5 + (y + f * 4) // 2 * 0 + ((y - f * 4) % 16 > 9) * 2) % 7
                c = WATER[1] if stripe < 3 else WATER[2]
                if (x in (2, 9, 13) and (y + f * 4) % 8 < 5):
                    c = WATER[0]
                wf.putpixel((x, y), c[:3] + (235,))
                deep = 2 if y > 3 else 1
                c2 = WATER[deep]
                if y == 2 and (x + f * 4) % 8 < 5:
                    c2 = WATER[0]
                if y < 2:
                    c2 = (0, 0, 0, 0) if (x + f * 2) % 8 < 6 or y == 0 else WATER[0]
                ws.putpixel((x, y), c2 if c2[3] == 0 else c2[:3] + (200,))
                c3 = WATER[2] if bayer(x + f, y) > 0.2 else WATER[3]
                if (x * 3 + y * 7 + f * 5) % 31 == 0:
                    c3 = WATER[1]
                wb.putpixel((x, y), c3[:3] + (190,))
        wf_ids.append(A.add_tile(wf, {"type": "decor", "collides": False, "water": "fall"}, dedupe=False))
        ws_ids.append(A.add_tile(ws, {"type": "water", "collides": False, "water": "surface"}, dedupe=False))
        wb_ids.append(A.add_tile(wb, {"type": "water", "collides": False, "water": "body"}, dedupe=False))
    for ids_ in (wf_ids, ws_ids, wb_ids):
        A.anims[ids_[0]] = [(i, 120) for i in ids_]
    A.prefabs["waterfall"] = [[wf_ids[0]]]
    A.prefabs["water_surface"] = [[ws_ids[0]]]
    A.prefabs["water_body"] = [[wb_ids[0]]]

    # --- slippery wet rock (moss) ----------------------------------------------
    img, g = piece_surface(1, 1, lambda x: SURF)
    wet = img.copy()
    for x in range(T):
        for y in range(SURF, SURF + 3):
            wet.putpixel((x, y), (150, 230, 255, 255) if (x + y) % 3 else (230, 255, 255, 255))
    A.add_block("slick_ground", wet, lambda tx, ty, t: {"type": "solid", "collides": True, "slippery": True,
                                                        "heights": ",".join(["13"] * 16), "top": SURF})
    return A


PHYSICS_DOC = {
    "physics": {
        "solid": "Full collision. Optional 'heights' (16 comma-separated solid heights measured from the tile bottom) and 'top' for partial tiles.",
        "slope": "Collide using 'heights' per pixel column; 'angle' in degrees (negative = uphill to the right in screen space, i.e. ground rises).",
        "loop": "Part of loop_360 prefab. Use the loop centre (tile 6,6 of prefab) + loopRadius for custom path-following; 'loopQuadrant' tells which arc.",
        "climbable": "Solid; Knuckles-type climbers may grab and climb vertically.",
        "breakable": "Solid until hit by a breakBy ability (knuckle punch, dash, spin dash). Replace with debris effect.",
        "hazard": "Damages the player on contact (spikes).",
        "oneway": "Platform traversable from below; collide only on top surface at 'top' px.",
        "slippery": "Low friction: reduce ground deceleration (~0.25x).",
        "secret": "Looks like fill but has no collision: hidden passage.",
        "water": "Non solid. Underwater physics + drown timer when the player is fully inside a 'body' tile.",
        "decor": "No collision.",
    },
    "slopeAngles": {"slope14": "1:4 run/rise ~14 deg (requested 15)", "slope27": "1:2 ~27 deg (requested 30)",
                    "slope45": "1:1 = 45 deg"},
    "animatedTiles": "Tiles with an 'animation' list follow the Tiled format; Phaser does not animate tiles natively, see demo/js/tileanim.js.",
}


def build():
    A = build_atlas()
    sheet = A.save(asset_path("tilesets", "coral-cliffs", "coral_cliffs_tileset.png"),
                   asset_path("metadata", "coral_cliffs_tileset.json"), "coral_cliffs", PHYSICS_DOC)
    return sheet, A


if __name__ == "__main__":
    from common import preview, ROOT
    sheet, A = build()
    print(len(A.tiles), "tiles", sheet.size)
    preview(sheet, os.path.join(ROOT, "tools", "previews", "coral_tiles.png"), scale=3, grid=(16, 16))
