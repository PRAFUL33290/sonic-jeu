#!/usr/bin/env python3
"""Cut Super Sonic's animations out of "Planche d’animation de Super Sonic.png".

Each panel of the sheet is keyed out of the navy background, split into its N frames at the
emptiest columns, scaled to Sonic's in-game height and packed into 48 px cells:
reference/sonic-pack-ia/characters/super-sonic/super_sonic_v2.png. The frame index of each
animation is printed (and copied into tools/build_manifest.py). Run before build_manifest.py.
"""
import collections
import os

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "Planche d’animation de Super Sonic.png")
OUT = os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "super-sonic", "super_sonic_v2.png")

# name: (x0, y0, x1, y1, frame count, how frames sit in the cell)
#   "feet": standing / running, one shared ground line per panel
#   "own":  in the air, each frame on its own bottom
#   "ball": centred a little above the cell's middle, like the blue balls
PANELS = {
    "idle": (300, 185, 632, 278, 4, "feet"),
    "walk": (688, 185, 1052, 278, 4, "feet"),
    "run": (1120, 185, 1520, 278, 4, "feet"),
    "sprint": (290, 352, 752, 445, 4, "feet"),
    "jump": (762, 318, 1162, 448, 4, "own"),  # the "SAUT" tab is blanked, see MASKS
    "air": (1180, 338, 1520, 448, 3, "own"),
    "spindash": (1112, 518, 1520, 612, 4, "ball"),
    "homing": (295, 698, 722, 792, 4, "feet"),
    "roll": (190, 868, 812, 952, 7, "ball"),
}
# Areas blanked before cutting (panel title tabs that overlap a panel's box).
MASKS = {"jump": [(762, 318, 890, 352)], "air": [(1180, 338, 1340, 346)]}
SONIC_H = 31
CELL = 48
BALL_CY = 28


def is_bg(p):
    r, g, b = p[:3]
    return r < 40 and g < 70 and 60 < b < 190 and b - g > 50 and b - r > 50


def key_out(box):
    w, h = box.size
    px = box.load()
    seen = bytearray(w * h)
    q = collections.deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y * w + x] or not is_bg(px[x, y]):
            continue
        seen[y * w + x] = 1
        px[x, y] = (0, 0, 0, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    # Navy fringe left inside the glow (the art is gold, so blue-dominant dark pixels are background).
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and b > r and b > g and (r + g + b) < 300:
                px[x, y] = (0, 0, 0, 0)
    # Specks.
    seen = bytearray(w * h)
    for sy in range(h):
        for sx in range(w):
            if seen[sy * w + sx] or not px[sx, sy][3]:
                continue
            blob = []
            q = collections.deque([(sx, sy)])
            seen[sy * w + sx] = 1
            while q:
                x, y = q.popleft()
                blob.append((x, y))
                for nx in (x - 1, x, x + 1):
                    for ny in (y - 1, y, y + 1):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3]:
                            seen[ny * w + nx] = 1
                            q.append((nx, ny))
            xs = [x for x, _ in blob]
            ys = [y for _, y in blob]
            line = max(ys) - min(ys) <= 3 and max(xs) - min(xs) > 12  # panel border / tab underline
            if len(blob) < 6 or line:
                for x, y in blob:
                    px[x, y] = (0, 0, 0, 0)
    gold(box)
    return box


def gold(box):
    """The sheet has a few frames with green-blue quills (half-transformed): turn those gold too."""
    import colorsys
    px = box.load()
    for y in range(box.height):
        for x in range(box.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, l, s_ = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if s_ > 0.2 and 0.2 < h < 0.72 and l < 0.92:
                nr, ng, nb = colorsys.hls_to_rgb(0.14, min(0.8, l * 1.15 + 0.08), max(s_, 0.75))
                px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)


def split(box, n):
    """N frames, cut at the emptiest column near each expected boundary."""
    w, h = box.size
    a = box.getchannel("A").load()
    cols = [sum(1 for y in range(h) if a[x, y]) for x in range(w)]
    cuts = [0]
    for k in range(1, n):
        c = round(k * w / n)
        span = round(w / n * 0.3)
        best = min(range(max(1, c - span), min(w - 1, c + span)), key=lambda x: (cols[x], abs(x - c)))
        cuts.append(best)
    cuts.append(w)
    return [box.crop((cuts[i], 0, cuts[i + 1], h)) for i in range(n)]


def centroid_x(img):
    a = img.getchannel("A").load()
    xs = [x for y in range(img.height) for x in range(img.width) if a[x, y]]
    return sum(xs) / len(xs) if xs else img.width / 2


def main():
    im = Image.open(SRC).convert("RGB")
    cells = []
    index = {}
    scale = None
    for name, (x0, y0, x1, y1, n, mode) in PANELS.items():
        src = im.crop((x0, y0, x1, y1)).convert("RGBA")
        for mx0, my0, mx1, my1 in MASKS.get(name, []):
            src.paste((0, 12, 110, 255), (mx0 - x0, my0 - y0, mx1 - x0, my1 - y0))
        frames = split(key_out(src), n)
        if scale is None:
            bb = frames[0].getbbox()
            scale = SONIC_H / (bb[3] - bb[1])
        feet = max(f.getbbox()[3] for f in frames)
        index[name] = list(range(len(cells), len(cells) + n))
        for f in frames:
            bb = f.getbbox()
            cx = centroid_x(f) - bb[0]
            f = f.crop(bb)
            w, h = max(1, round(f.width * scale)), max(1, round(f.height * scale))
            small = f.resize((w, h), Image.LANCZOS)
            small.putalpha(small.getchannel("A").point(lambda v: 255 if v > 100 else 0))
            x = round(CELL / 2 - cx * scale)
            if mode == "feet":
                y = CELL - round((feet - bb[1]) * scale)
            elif mode == "own":
                y = CELL - h
            else:
                y = BALL_CY - h // 2
            layer = Image.new("RGBA", (CELL * 3, CELL * 3), (0, 0, 0, 0))
            layer.alpha_composite(small, (CELL + x, CELL + y))
            cell = layer.crop((CELL, CELL, CELL * 2, CELL * 2))
            cells.append(cell)
    strip = Image.new("RGBA", (CELL * len(cells), CELL), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        strip.alpha_composite(c, (i * CELL, 0))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    strip.save(OUT)
    print("wrote", OUT, strip.size, "scale", round(scale, 3))
    for name, ids in index.items():
        print(f"  {name}: {ids}")


if __name__ == "__main__":
    main()
