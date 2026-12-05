#!/usr/bin/env python3
"""Extract the supplied Dark Tails artwork into a foot-aligned gameplay atlas."""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "Planche d’animation de Dark Tails.png"
OUTPUT = ROOT / "reference/sonic-pack-ia/characters/tails/dark_tails.png"
CELL_W, CELL_H = 112, 64
COLUMNS = 12
SCALE = 0.40

# Each row gives its crop height and the left edge, body anchor, and right edge of each pose.
ROWS = (
    (185, 323, [(267, 334, 383), (425, 513, 585), (624, 706, 788),
                (826, 915, 998), (1033, 1114, 1191)]),
    (460, 548, [(43, 101, 142), (152, 209, 249), (262, 321, 359),
                (370, 426, 467), (469, 528, 563), (565, 620, 654)]),
    (461, 547, [(710, 778, 818), (821, 897, 934), (943, 1012, 1053),
                (1056, 1143, 1183), (1186, 1290, 1338), (1338, 1450, 1504)]),
    (608, 698, [(44, 97, 153), (158, 213, 264), (277, 337, 390),
                (406, 465, 516), (533, 591, 650)]),
    (614, 694, [(703, 823, 869), (869, 972, 1021), (1021, 1119, 1171),
                (1171, 1281, 1327), (1327, 1445, 1500)]),
    (753, 846, [(52, 110, 146), (174, 232, 279), (292, 363, 488),
                (499, 545, 584), (591, 649, 709)]),
    (742, 850, [(781, 837, 874), (899, 975, 1046), (1058, 1128, 1198),
                (1210, 1283, 1353), (1372, 1435, 1490)]),
    (908, 996, [(54, 80, 101), (97, 169, 241), (242, 295, 351),
                (356, 414, 473), (472, 517, 567), (567, 606, 650), (652, 710, 770)]),
    (881, 971, [(881, 920, 965), (1029, 1069, 1111),
                (1158, 1222, 1280), (1322, 1392, 1450)]),
)
FRAME_COUNT = sum(len(crops) for _, _, crops in ROWS) + 37
# The bottoms of the painted feet vary slightly within some panels.
BASELINES = {**dict.fromkeys(range(5), 322), **dict.fromkeys(range(5, 11), 546),
             **dict.fromkeys(range(11, 17), 545), **dict.fromkeys(range(17, 22), 697),
             **dict.fromkeys(range(22, 27), 693), **dict.fromkeys(range(27, 32), 846)}
TOPS = {17: 619, 18: 619, 27: 765, 28: 765, 32: 768, 33: 773, 37: 920,
        38: 916, 44: 910, 45: 907}


def cut(source, left, top, right, bottom):
    crop = source.crop((left, top, right, bottom)).convert("RGBA")
    pixels = []
    for r, g, b, _ in crop.getdata():
        # Remove the navy panel and keep the brighter red and violet glows.
        if b > r + 9 and b > g + 11 and g < 23:
            alpha = max(0, min(255, (b - 55) * 8))
        elif g < 12 and r < 12 and b < 24:
            alpha = 0
        else:
            alpha = 255
        pixels.append((r, g, b, alpha))
    crop.putdata(pixels)
    return crop


def place(crop, anchor, baseline):
    size = tuple(round(length * SCALE) for length in crop.size)
    sprite = crop.resize(size, Image.Resampling.LANCZOS)
    sprite.putalpha(sprite.getchannel("A").point(lambda a: 0 if a < 44 else a))
    cell = Image.new("RGBA", (CELL_W, CELL_H))
    cell.alpha_composite(sprite, (CELL_W // 2 - round(anchor * SCALE), CELL_H - round(baseline * SCALE)))
    return cell


def restore_silhouette(crop):
    # The shaded interior of the figure is as dark as the surrounding panel.
    mask = Image.new("L", (crop.width + 2, crop.height + 2))
    mask.paste(crop.getchannel("A").point(lambda a: 255 if a > 90 else 0), (1, 1))
    ImageDraw.floodfill(mask, (0, 0), 128)
    mask = mask.crop((1, 1, crop.width + 1, crop.height + 1)).point(lambda v: 255 if v == 0 else 0)
    crop.paste((10, 1, 26, 255), mask=mask)


def evolved(cell):
    # The evolution portrait supplies the lavender and pale fur palette for the full-body poses.
    pixels = []
    for r, g, b, a in cell.getdata():
        if a and r > g * 1.35 and r > b * 1.25:
            pixels.append((min(255, 68 + r * 3 // 4), min(255, 24 + g * 3 // 4),
                           min(255, 108 + r * 3 // 4), a))
        elif a and 13 < max(r, g, b) < 170 and max(r, g, b) - min(r, g, b) <= 23:
            pixels.append((min(255, r + 94), min(255, g + 64), min(255, b + 116), a))
        else:
            pixels.append((r, g, b, a))
    result = cell.copy()
    result.putdata(pixels)
    return result


def main():
    source = Image.open(SOURCE).convert("RGB")
    cells = []
    for row_top, bottom, crops in ROWS:
        for left, anchor, right in crops:
            index = len(cells)
            top = TOPS.get(index, row_top)
            crop = cut(source, left, top, right, bottom)
            if index == 34:
                crop.paste((0, 0, 0, 0), (0, 0, 48, 25))
            if index in (3, 35):
                restore_silhouette(crop)
            baseline = BASELINES.get(index, bottom) - top
            cells.append(place(crop, anchor - left, baseline))
    # Reuse the supplied normal pose for the start of both transformations.
    cells.extend(cell if index == 0 else evolved(cell) for index, cell in enumerate(cells[:37]))
    atlas = Image.new("RGBA", (COLUMNS * CELL_W, ((len(cells) + COLUMNS - 1) // COLUMNS) * CELL_H))
    for index, cell in enumerate(cells):
        atlas.alpha_composite(cell, (index % COLUMNS * CELL_W, index // COLUMNS * CELL_H))
    atlas.save(OUTPUT)
    print(f"{OUTPUT.relative_to(ROOT)}. {len(cells)} frames.")


if __name__ == "__main__":
    main()
