#!/usr/bin/env python3
"""Cut Sonic's teleport (instant transmission) frames out of "Planche pixel-art de téléportation Sonic.png".

Two rows of 8 frames (blue Sonic, then Super Sonic): position, activation, charge, flash,
disappearance, transport (energy column), reappearance, end. Every frame is cut with the same
box around the feet line, so the frames stay aligned, keyed out of the navy background
(sparkles and rings kept), scaled to Sonic's in-game height and packed into a 16-cell strip:
reference/sonic-pack-ia/characters/sonic/sonic_teleport.png (0-7 Sonic, 8-15 Super Sonic).
Run before tools/build_manifest.py.
"""
import collections
import os

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "Planche pixel-art de téléportation Sonic.png")
OUT = os.path.join(ROOT, "reference", "sonic-pack-ia", "characters", "sonic", "sonic_teleport.png")

ROWS = [
    # Baseline, then the registration point and crop for each drawing.
    (314, [(334, 288, 379, 208), (496, 430, 556, 202), (659, 597, 715, 206),
           (812, 751, 865, 198), (964, 904, 1025, 187), (1124, 1067, 1185, 181),
           (1283, 1219, 1348, 197), (1442, 1384, 1497, 206)]),
    (577, [(331, 280, 378, 452), (495, 425, 555, 448), (657, 594, 717, 448),
           (811, 753, 868, 447), (964, 905, 1026, 436), (1122, 1068, 1186, 429),
           (1283, 1218, 1348, 446), (1442, 1384, 1499, 448)]),
]
HALF_W = 68
SONIC_H = 31
CELL = (48, 48)


def is_bg(p):
    r, g, b = p[:3]
    return r < 30 and g < 60 and 70 < b < 175 and b - g > 55


def drop_edge_blobs(box):
    """Removes lines and specks cut by the crop's border (panel lines, arrows), and stray dots."""
    w, h = box.size
    px = box.load()
    seen = bytearray(w * h)
    for sy in range(h):
        for sx in range(w):
            if seen[sy * w + sx] or not px[sx, sy][3]:
                continue
            blob, edge = [], False
            q = collections.deque([(sx, sy)])
            seen[sy * w + sx] = 1
            while q:
                x, y = q.popleft()
                blob.append((x, y))
                edge = edge or x in (0, w - 1) or y in (0, h - 1)
                for nx in (x - 1, x, x + 1):
                    for ny in (y - 1, y, y + 1):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3]:
                            seen[ny * w + nx] = 1
                            q.append((nx, ny))
            xs = [x for x, _ in blob]
            ys = [y for _, y in blob]
            thin = max(ys) - min(ys) <= 4 or max(xs) - min(xs) <= 4
            if (edge and (thin or len(blob) < 80)) or len(blob) < 4:
                for x, y in blob:
                    px[x, y] = (0, 0, 0, 0)


def cut(im, left, right, top, bottom, gold=False):
    box = im.crop((left, top, right, bottom)).convert("RGBA")
    w, h = box.size
    px = box.load()
    # Flood the background in from the border; enclosed pixels (Sonic's own dark blues) stay.
    seen = bytearray(w * h)
    q = collections.deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y * w + x] or not is_bg(px[x, y]):
            continue
        seen[y * w + x] = 1
        px[x, y] = (0, 0, 0, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    # Any other navy pixel left (inside the glow) is background too, unless it is part of Sonic.
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and is_bg((r, g, b)) and b < 130 and g < 35:
                px[x, y] = (0, 0, 0, 0)
            # Super Sonic's gold glow fades into navy: drop that dark blue fringe (his own outline is warm).
            elif a and gold and b > r and (r + g + b) < 260:
                px[x, y] = (0, 0, 0, 0)
    drop_edge_blobs(box)
    return box


def main():
    im = Image.open(SRC).convert("RGB")
    cw, ch = CELL
    strip = Image.new("RGBA", (cw * 16, ch), (0, 0, 0, 0))
    for row, (baseline, crops) in enumerate(ROWS):
        frames = [cut(im, left, right, top, baseline, gold=(row == 1))
                  for _, left, right, top in crops]
        bbox = frames[0].getbbox()
        scale = SONIC_H / (bbox[3] - bbox[1])
        for i, (frame, (cx, left, _, _)) in enumerate(zip(frames, crops)):
            registered = Image.new("RGBA", (HALF_W * 2, frame.height))
            registered.alpha_composite(frame, (HALF_W + left - cx, 0))
            w = round(registered.width * scale)
            h = round(registered.height * scale)
            small = registered.resize((w, h), Image.LANCZOS)
            small.putalpha(small.getchannel("A").point(lambda alpha: 255 if alpha > 100 else 0))
            cell = Image.new("RGBA", CELL)
            cell.alpha_composite(small, ((cw - w) // 2, ch - h))
            strip.alpha_composite(cell, ((row * 8 + i) * cw, 0))
    strip.save(OUT)
    print("wrote", OUT, strip.size)


if __name__ == "__main__":
    main()
