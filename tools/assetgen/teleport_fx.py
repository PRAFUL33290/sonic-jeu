#!/usr/bin/env python3
"""Cut the teleport effects out of "Planche pixel-art de téléportation Sonic.png".

Bottom panels of the sheet, blue (Sonic) then gold (Super Sonic): 4 ground rings that grow,
3 light columns, 3 sparkles. Each one is keyed out of the navy background, scaled and centred
in a 40 px cell of reference/sonic-pack-ia/characters/sonic/teleport_fx.png:
  0-3 blue rings, 4-6 blue columns, 7-9 blue sparkles, 10-19 the same in gold.
Rings sit with their middle at y=30 of the cell, columns stand on the cell's bottom edge,
sparkles are centred. Run before tools/build_manifest.py.
"""
import collections
import os

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "Planche pixel-art de téléportation Sonic.png")
OUT = os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "sonic", "teleport_fx.png")

CELL = 40
# Per kind: scale and top of the crop (rings start lower, under the panel's edge line).
KIND = {"ring": (0.38, 728), "column": (0.45, 702), "spark": (0.35, 702)}
BOTTOM = 788  # the frame numbers start just below
# (centre x, half width, placement)
ITEMS = [
    (70, 36, "ring"), (142, 36, "ring"), (215, 36, "ring"), (290, 38, "ring"),
    (363, 26, "column"), (420, 26, "column"), (475, 26, "column"),
    (560, 38, "spark"), (630, 36, "spark"), (712, 42, "spark"),
    (830, 36, "ring"), (898, 36, "ring"), (968, 36, "ring"), (1045, 38, "ring"),
    (1130, 26, "column"), (1185, 26, "column"), (1245, 28, "column"),
    (1320, 38, "spark"), (1385, 36, "spark"), (1465, 42, "spark"),
]


def is_bg(p):
    r, g, b = p[:3]
    return r < 40 and g < 60 and 70 < b < 170 and b - g > 45


def cut(im, cx, half, top, gold):
    box = im.crop((cx - half, top, cx + half, BOTTOM)).convert("RGBA")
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
    # Enclosed navy (inside a ring) is background too.
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            # Gold effects fade into navy: drop that dark blue fringe.
            if a and (is_bg((r, g, b)) or (gold and b > r and r + g + b < 260)):
                px[x, y] = (0, 0, 0, 0)
    return box.crop(box.getbbox())


def main():
    im = Image.open(SRC).convert("RGB")
    strip = Image.new("RGBA", (CELL * len(ITEMS), CELL), (0, 0, 0, 0))
    for i, (cx, half, kind) in enumerate(ITEMS):
        scale, top = KIND[kind]
        f = cut(im, cx, half, top, gold=i >= 10)
        w, h = max(1, round(f.width * scale)), max(1, round(f.height * scale))
        small = f.resize((w, h), Image.LANCZOS)
        small.putalpha(small.getchannel("A").point(lambda v: 255 if v > 90 else 0))
        x = (CELL - w) // 2
        y = 30 - h // 2 if kind == "ring" else CELL - h if kind == "column" else (CELL - h) // 2
        strip.alpha_composite(small, (i * CELL + x, max(0, y)))
    strip.save(OUT)
    print("wrote", OUT, strip.size)


if __name__ == "__main__":
    main()
