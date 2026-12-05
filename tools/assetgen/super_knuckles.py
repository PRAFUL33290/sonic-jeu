#!/usr/bin/env python3
"""Extract the supplied Super Knuckles sheet and its two alternate palettes."""
import colorsys

from PIL import Image

if __package__:
    from .dark_tails import CELL_H, CELL_W, COLUMNS, ROOT, place
else:
    from dark_tails import CELL_H, CELL_W, COLUMNS, ROOT, place

SOURCE = ROOT / "Planche d’animation de Super Knuckles.png"
OUTPUT = ROOT / "reference/sonic-pack-ia/characters/knuckles/super_knuckles.png"

# Bounds are hand registered to the painted feet and exclude the panel labels and arrows.
ROWS = (
    (181, 325, [(271, 332, 380), (432, 519, 591), (629, 727, 807),
                (840, 926, 1007), (1045, 1126, 1218)]),
    (456, 558, [(31, 89, 141), (157, 206, 260), (278, 327, 378),
                (396, 448, 501), (518, 570, 623)]),
    (453, 555, [(669, 745, 793), (808, 867, 917), (926, 993, 1046),
                (1046, 1105, 1159), (1159, 1237, 1280), (1280, 1352, 1392),
                (1392, 1463, 1512)]),
    (615, 707, [(30, 90, 133), (153, 212, 254), (266, 326, 368),
                (376, 439, 480), (494, 553, 596)]),
    (611, 708, [(681, 722, 753), (770, 805, 841), (855, 893, 931), (942, 987, 1017)]),
    (617, 703, [(1093, 1159, 1219), (1219, 1307, 1362), (1362, 1415, 1510)]),
    (749, 841, [(27, 81, 123), (123, 174, 228), (228, 272, 322),
                (322, 365, 413), (413, 454, 500), (500, 548, 591)]),
    (741, 843, [(622, 702, 745), (746, 794, 842), (845, 901, 946), (951, 1005, 1054)]),
    (743, 845, [(1104, 1200, 1301), (1302, 1403, 1510)]),
    (901, 995, [(44, 117, 199), (215, 278, 338), (342, 408, 469),
                (475, 544, 609), (613, 674, 739)]),
    (878, 957, [(848, 894, 941), (1013, 1062, 1129), (1169, 1231, 1287), (1340, 1415, 1479)]),
)
TOPS = {10: 461, 11: 456, 12: 459, 13: 459, 17: 622, 22: 620, 23: 620, 26: 625,
        29: 765, 30: 765, 35: 767, 36: 766, 39: 768, 41: 906, 42: 906, 43: 906,
        46: 898, 47: 884}
PLAYABLE_FRAMES = 46
BASE_FRAMES = sum(len(crops) for _, _, crops in ROWS)
FRAME_COUNT = BASE_FRAMES + 2 * PLAYABLE_FRAMES


def chroma_key(source):
    result = source.convert("RGBA")
    pixels = []
    for r, g, b, _ in result.getdata():
        if g < 15 and b < 14 and r > 2 * max(g, b):
            alpha = max(0, min(255, (r - 95) * 9))
        elif max(r, g, b) < 18:
            alpha = 0
        else:
            alpha = 255
        pixels.append((r, g, b, alpha))
    result.putdata(pixels)
    return result


def recolor(cell, hue):
    pixels = []
    for r, g, b, alpha in cell.getdata():
        if alpha and r > 65 and r > g * 1.5 and r > b * 1.25:
            old_hue, saturation, value = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if old_hue < 0.045 or old_hue > 0.92:
                r, g, b = (round(x * 255) for x in colorsys.hsv_to_rgb(hue, saturation, value))
        pixels.append((r, g, b, alpha))
    result = cell.copy()
    result.putdata(pixels)
    return result


def main():
    source = Image.open(SOURCE)
    cells = []
    for row_top, bottom, crops in ROWS:
        for left, anchor, right in crops:
            index = len(cells)
            top = TOPS.get(index, row_top)
            sprite = chroma_key(source.crop((left, top, right, bottom)))
            if index == 40:
                sprite.paste((0, 0, 0, 0), (0, 0, 48, 21))
            cells.append(place(sprite, anchor - left, bottom - top))
    for hue in (0.57, 0.12):
        cells.extend(recolor(cell, hue) for cell in cells[:PLAYABLE_FRAMES])
    atlas = Image.new("RGBA", (COLUMNS * CELL_W, ((len(cells) + COLUMNS - 1) // COLUMNS) * CELL_H))
    for index, cell in enumerate(cells):
        atlas.alpha_composite(cell, (index % COLUMNS * CELL_W, index // COLUMNS * CELL_H))
    atlas.save(OUTPUT)
    print(f"{OUTPUT.relative_to(ROOT)}. {len(cells)} frames.")


if __name__ == "__main__":
    main()
