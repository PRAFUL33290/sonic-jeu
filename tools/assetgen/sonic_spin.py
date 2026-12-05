#!/usr/bin/env python3
"""Cut Sonic's ball frames out of "Planche d'animation pixel art de Sonic.png".

The sheet's bottom panel has two rows of 8 balls on a flat navy background:
SPIN (rolling / jump) and SPIN DASH (charge, the glow grows frame by frame).
Each ball is keyed out of the background, scaled to the game's sprite size and
packed into a 16-cell strip: reference/sonic-pack-ia/characters/sonic/sonic_spin.png
(cells 0-7 = spin, 8-15 = spin dash). Run before tools/build_manifest.py.
"""
import collections
import os

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "Planche d’animation pixel art de Sonic.png")
OUT = os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "sonic", "sonic_spin.png")

ROW_Y = 788  # centre line of both sprite rows on the 1536x1024 sheet
SPIN_X = [82, 167, 252, 337, 422, 507, 592, 677]
DASH_X = [828, 915, 1002, 1090, 1177, 1266, 1355, 1445]
BALL_PX = 22  # width of the plain ball in the game (the old roll frames are 20-23 px)
CELL = 32


def is_bg(p):
    r, g, b = p[:3]
    # Flat navy, its lighter gradient lower down, and the soft shadow under each pose.
    if r < 40 and g < 50 and 80 < b < 150 and abs(r - 0) + abs(g - 12) + abs(b - 116) < 60:
        return True
    return r < 20 and g < 35 and 55 < b < 150


def cut(im, cx, cy, half=46, halfh=None):
    halfh = halfh or half
    box = im.crop((cx - half, cy - halfh, cx + half, cy + halfh)).convert("RGBA")
    w, h = box.size
    px = box.load()
    # Flood the background from the crop's border; everything it cannot reach is the sprite.
    seen = [[False] * w for _ in range(h)]
    q = collections.deque((x, y) for x in range(w) for y in (0, h - 1))
    q.extend((x, y) for y in range(h) for x in (0, w - 1))
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y][x] or not is_bg(px[x, y]):
            continue
        seen[y][x] = True
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    for y in range(h):
        for x in range(w):
            if seen[y][x]:
                px[x, y] = (0, 0, 0, 0)
    # Keep the biggest blob (drops the frame numbers, arrows, stray dots and loose speed lines).
    keep = set()
    done = set()
    for sy in range(h):
        for sx in range(w):
            if (sx, sy) in done or px[sx, sy][3] == 0:
                continue
            blob = set()
            q = collections.deque([(sx, sy)])
            while q:
                x, y = q.popleft()
                if (x, y) in blob or not (0 <= x < w and 0 <= y < h) or px[x, y][3] == 0:
                    continue
                blob.add((x, y))
                q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
            done |= blob
            if len(blob) > len(keep):
                keep = blob
    for y in range(h):
        for x in range(w):
            if (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)
    return box.crop(box.getbbox())


# Poses (top panel and spin-dash panel), centre of each drawing on the sheet.
# Order in the pose strip: 0 preparation, 1 curling up, 2 rolling, 3 exit,
# 4 spin-dash stance, 5 charge 1, 6 charge 2.
POSES = [(425, 290), (665, 290), (905, 290), (1385, 290), (200, 560), (480, 560), (760, 560)]
POSE_OUT = os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "sonic", "sonic_spin_poses.png")
POSE_H = 31  # Sonic's standing height in the game
POSE_CELL = (48, 40)


def hard(img):
    a = img.getchannel("A").point(lambda v: 255 if v > 110 else 0)
    img.putalpha(a)
    return img


def poses(im):
    cells = [cut(im, x, y, half=95, halfh=72) for x, y in POSES]
    # Same scale for every pose: the standing preparation pose is as tall as Sonic in the game.
    scale = POSE_H / cells[0].height
    cw, ch = POSE_CELL
    strip = Image.new("RGBA", (cw * len(cells), ch), (0, 0, 0, 0))
    for i, f in enumerate(cells):
        w = max(1, round(f.width * scale))
        h = max(1, round(f.height * scale))
        small = hard(f.resize((w, h), Image.LANCZOS))
        if w > cw or h > ch:
            small = small.crop((max(0, w - cw), max(0, h - ch), w, h))
            w, h = small.size
        # Feet on the cell's bottom edge; the body (right part, speed lines trail left) near the centre.
        x = min(cw - w, max(0, cw // 2 + 9 - w + w // 3 if w > 30 else (cw - w) // 2))
        strip.alpha_composite(small, (i * cw + x, ch - h))
    strip.save(POSE_OUT)
    print("wrote", POSE_OUT, strip.size)


# Tails and Knuckles have no ball drawing: Sonic's 8 spin balls, recoloured (hue only, the
# white highlights and dark outline stay). Hue in degrees, saturation multiplier.
RECOLOR = {
    "tails": (42, 1.0, os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "tails", "tails_spin.png")),
    "knuckles": (356, 1.05, os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "knuckles", "knuckles_spin.png")),
}


def recolor(strip, hue, sat):
    import colorsys
    out = strip.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, l, s_ = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if s_ < 0.25:  # outline and highlights keep their colour
                continue
            nr, ng, nb = colorsys.hls_to_rgb(hue / 360, min(0.85, l * (1.15 if hue < 90 else 1.0)), min(1, s_ * sat))
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return out


def main():
    im = Image.open(SRC).convert("RGB")
    poses(im)
    frames = [cut(im, x, ROW_Y) for x in SPIN_X] + [cut(im, x, ROW_Y) for x in DASH_X]
    scale = BALL_PX / frames[0].width
    strip = Image.new("RGBA", (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        w = max(1, round(f.width * scale))
        h = max(1, round(f.height * scale))
        small = f.resize((w, h), Image.LANCZOS)
        # Hard alpha edge, like the rest of the pixel art.
        a = small.getchannel("A").point(lambda v: 255 if v > 110 else 0)
        small.putalpha(a)
        strip.alpha_composite(small, (i * CELL + (CELL - w) // 2, CELL - h - (CELL - h) // 2))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    strip.save(OUT)
    print("wrote", OUT, strip.size, "ball", frames[0].size, "->", BALL_PX)
    spin = strip.crop((0, 0, CELL * 8, CELL))
    for name, (hue, sat, path) in RECOLOR.items():
        recolor(spin, hue, sat).save(path)
        print("wrote", path)


if __name__ == "__main__":
    main()
