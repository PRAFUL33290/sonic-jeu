#!/usr/bin/env python3
"""Extract Sonic's blue and gold lightning animations from the supplied sheets."""

import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = ROOT / "reference/sonic-pack-ia/characters/sonic"
CELL = 64

# Sheet number, crop on the 550 px wide contact sheet, target size, opacity.
FRAMES = [
    (1, (0, 64, 73, 125), (47, 40), 1),
    (3, (96, 2, 136, 67), (38, 48), 1),
    (4, (131, 199, 175, 241), (30, 30), 0.72),
    (1, (318, 328, 396, 358), (60, 15), 1),
    (2, (106, 221, 202, 247), (60, 13), 0.86),
    (1, (244, 294, 328, 328), (58, 11), 0.56),
    (2, (268, 258, 342, 302), (53, 43), 1),
    (4, (0, 276, 74, 353), (52, 44), 1),
    (4, (377, 303, 454, 348), (47, 30), 0.67),
]

# Gold sheet: departure, trail, arrival, then the six transformation frames.
# Bounds refer to the 800 px wide contact sheet.
GOLD_FRAMES = [
    (0, (0, 0, 106, 99), (49, 44), 1),
    (0, (349, 99, 442, 183), (44, 48), 1),
    (0, (340, 183, 426, 278), (33, 34), 0.73),
    (0, (0, 489, 213, 525), (60, 15), 1),
    (0, (422, 482, 646, 520), (60, 16), 0.9),
    (0, (211, 483, 416, 523), (58, 12), 0.58),
    (0, (551, 264, 678, 337), (54, 42), 1),
    (0, (639, 344, 797, 406), (56, 43), 0.9),
    (0, (9, 182, 111, 279), (45, 38), 0.62),
    (0, (120, 182, 221, 281), (40, 40), 0.8),
    (0, (227, 182, 326, 278), (48, 48), 0.95),
    (0, (340, 183, 426, 278), (51, 57), 1),
    (0, (654, 172, 789, 246), (61, 53), 1),
    (0, (656, 416, 794, 526), (60, 61), 0.98),
    (0, (9, 182, 111, 279), (57, 56), 0.55),
]


def extract(source, sheet, box, size, opacity, contact_width):
    scale = source.width / contact_width
    crop = source.crop(tuple(round(position * scale) for position in box)).convert("RGBA")
    pixels = crop.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b, a = pixels[x, y]
            if source.mode == "RGB":
                peak = max(r, g, b)
                cutoff = 37 if sheet == 0 else 28
                if peak <= cutoff:
                    pixels[x, y] = (0, 0, 0, 0)
                    continue
                a = min(255, round((peak - cutoff) * 1.2))
                r, g, b = (round(channel * 255 / peak) for channel in (r, g, b))
            elif sheet == 3:
                a *= max(0, min(1, (b - 90) / 55))
            elif a <= 28:
                a = 0
            pixels[x, y] = (r, g, b, round(a * opacity))

    return crop.resize(size, Image.Resampling.LANCZOS)


def write_strip(sources, frames, contact_width, filename):
    strip = Image.new("RGBA", (CELL * len(frames), CELL))
    for index, (sheet, box, size, opacity) in enumerate(frames):
        frame = extract(sources[sheet], sheet, box, size, opacity, contact_width)
        strip.alpha_composite(frame, (index * CELL + (CELL - frame.width) // 2, (CELL - frame.height) // 2))
    strip.save(OUTPUT_DIR / filename, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheets", nargs=4, type=Path, help="Blue PNG sheets in order from 1 to 4")
    parser.add_argument("--gold", type=Path, default=ROOT / "Planche d’éclairs dorés lumineux.png")
    args = parser.parse_args()
    blue = {number: Image.open(path) for number, path in enumerate(args.sheets, start=1)}
    write_strip(blue, FRAMES, 550, "teleport_lightning.png")
    write_strip({0: Image.open(args.gold)}, GOLD_FRAMES, 800, "super_lightning.png")


if __name__ == "__main__":
    main()
