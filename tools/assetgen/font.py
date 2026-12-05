"""Original bitmap font 'Rollo Retro' -> PNG + BMFont XML (Phaser load.bitmapFont).

Glyphs are designed on a 5x7 grid (+2 descender rows, +3 accent rows above
the cap height). They are rendered with a 2-tone vertical gradient and a 1px
dark outline. Two colourways: white (UI text) and gold (HUD).
"""
import os

from PIL import Image

from common import OUTLINE, asset_path, hexc, write_json

# rows: 7 main rows (cap height), then optional 2 descender rows. '/' separates rows.
G = {
    "A": ".###./#...#/#...#/#####/#...#/#...#/#...#", "B": "####./#...#/#...#/####./#...#/#...#/####.",
    "C": ".###./#...#/#..../#..../#..../#...#/.###.", "D": "####./#...#/#...#/#...#/#...#/#...#/####.",
    "E": "#####/#..../#..../####./#..../#..../#####", "F": "#####/#..../#..../####./#..../#..../#....",
    "G": ".###./#...#/#..../#.###/#...#/#...#/.####", "H": "#...#/#...#/#...#/#####/#...#/#...#/#...#",
    "I": "###/.#./.#./.#./.#./.#./###", "J": "..###/...#./...#./...#./#..#./#..#./.##..",
    "K": "#...#/#..#./#.#../##.../#.#../#..#./#...#", "L": "#..../#..../#..../#..../#..../#..../#####",
    "M": "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#", "N": "#...#/##..#/#.#.#/#..##/#...#/#...#/#...#",
    "O": ".###./#...#/#...#/#...#/#...#/#...#/.###.", "P": "####./#...#/#...#/####./#..../#..../#....",
    "Q": ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#", "R": "####./#...#/#...#/####./#.#../#..#./#...#",
    "S": ".####/#..../#..../.###./....#/....#/####.", "T": "#####/..#../..#../..#../..#../..#../..#..",
    "U": "#...#/#...#/#...#/#...#/#...#/#...#/.###.", "V": "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
    "W": "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#", "X": "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
    "Y": "#...#/#...#/.#.#./..#../..#../..#../..#..", "Z": "#####/....#/...#./..#../.#.../#..../#####",
    "a": "...../...../.###./....#/.####/#...#/.####", "b": "#..../#..../####./#...#/#...#/#...#/####.",
    "c": "...../...../.###./#..../#..../#..../.###.", "d": "....#/....#/.####/#...#/#...#/#...#/.####",
    "e": "...../...../.###./#...#/#####/#..../.###.", "f": "..##/.#../####/.#../.#../.#../.#..",
    "g": "...../...../.####/#...#/#...#/.####/....#/....#/.###.", "h": "#..../#..../####./#...#/#...#/#...#/#...#",
    "i": ".#./.../##./.#./.#./.#./###", "j": "..#/.../.##/..#/..#/..#/..#/#.#/.#.",
    "k": "#.../#.../#..#/#.#./##../#.#./#..#", "l": "##./.#./.#./.#./.#./.#./###",
    "m": "...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#", "n": "...../...../####./#...#/#...#/#...#/#...#",
    "o": "...../...../.###./#...#/#...#/#...#/.###.", "p": "...../...../####./#...#/#...#/####./#..../#..../#....",
    "q": "...../...../.####/#...#/#...#/.####/....#/....#/....#", "r": "..../..../#.##/##../#.../#.../#...",
    "s": "...../...../.####/#..../.###./....#/####.", "t": ".#../.#../####/.#../.#../.#../..##",
    "u": "...../...../#...#/#...#/#...#/#...#/.####", "v": "...../...../#...#/#...#/#...#/.#.#./..#..",
    "w": "...../...../#...#/#...#/#.#.#/#.#.#/.#.#.", "x": "...../...../#...#/.#.#./..#../.#.#./#...#",
    "y": "...../...../#...#/#...#/#...#/.####/....#/....#/.###.", "z": "...../...../#####/...#./..#../.#.../#####",
    "0": ".###./#...#/#..##/#.#.#/##..#/#...#/.###.", "1": "..#../.##../..#../..#../..#../..#../.###.",
    "2": ".###./#...#/....#/..##./.#.../#..../#####", "3": "####./....#/....#/.###./....#/....#/####.",
    "4": "...#./..##./.#.#./#..#./#####/...#./...#.", "5": "#####/#..../####./....#/....#/#...#/.###.",
    "6": ".###./#..../#..../####./#...#/#...#/.###.", "7": "#####/....#/...#./..#../.#.../.#.../.#...",
    "8": ".###./#...#/#...#/.###./#...#/#...#/.###.", "9": ".###./#...#/#...#/.####/....#/....#/.###.",
    " ": "../../../../../../..", ".": "./././././.#/#".replace("./././././.#/#", "./././././#/#"),
    ",": "./././././#/#/#", ":": "./#/#/./#/#/.", ";": "./#/#/./#/#/#",
    "!": "#/#/#/#/#/./#", "?": ".###./#...#/....#/..##./..#../...../..#..", "'": "#/#/./././././",
    '"': "#.#/#.#/.../.../.../.../...", "-": "..../..../..../####/..../..../....",
    "+": "...../..#../..#../#####/..#../..#../.....", "=": "..../..../####/..../####/..../....",
    "(": ".#/#./#./#./#./#./.#", ")": "#./.#/.#/.#/.#/.#/#.", "/": "....#/...#./...#./..#../.#.../.#.../#....",
    "%": "##..#/##..#/...#./..#../.#.../#..##/#..##", "&": ".##../#..#./#.#../.#.../#.#.#/#..#./.##.#",
    "*": "...../#.#.#/.###./#####/.###./#.#.#/.....", "#": ".#.#./#####/.#.#./.#.#./.#.#./#####/.#.#.",
    "@": ".###./#...#/#.###/#.#.#/#.###/#..../.###.", "_": "...../...../...../...../...../...../#####",
    "<": "...#/..#./.#../#.../.#../..#./...#", ">": "#.../.#../..#./...#/..#./.#../#...",
    "[": "##/#./#./#./#./#./##", "]": "##/.#/.#/.#/.#/.#/##", "«": "...../..#.#/.#.#./#.#../.#.#./..#.#/.....",
    "»": "...../#.#../.#.#./..#.#/.#.#./#.#../.....", "×": "...../#...#/.#.#./..#../.#.#./#...#/.....",
    "©": ".###./#...#/#.#.#/#.#.#/#.#.#/#...#/.###.", "°": ".#./#.#/.#./.../.../.../...",
    "…": "...../...../...../...../...../...../#.#.#",
}

ACC = {  # accent marks (placed above the glyph; rows top->bottom)
    "acute": ["..#", ".#."], "grave": ["#..", ".#."], "circ": [".#.", "#.#"], "trema": ["#.#", "..."],
}
COMPOSE = {
    "à": ("a", "grave"), "â": ("a", "circ"), "ä": ("a", "trema"), "é": ("e", "acute"), "è": ("e", "grave"),
    "ê": ("e", "circ"), "ë": ("e", "trema"), "î": ("ı", "circ"), "ï": ("ı", "trema"), "ô": ("o", "circ"),
    "ö": ("o", "trema"), "ù": ("u", "grave"), "û": ("u", "circ"), "ü": ("u", "trema"), "ÿ": ("y", "trema"),
    "À": ("A", "grave"), "Â": ("A", "circ"), "Ä": ("A", "trema"), "É": ("E", "acute"), "È": ("E", "grave"),
    "Ê": ("E", "circ"), "Ë": ("E", "trema"), "Î": ("I", "circ"), "Ï": ("I", "trema"), "Ô": ("O", "circ"),
    "Ö": ("O", "trema"), "Ù": ("U", "grave"), "Û": ("U", "circ"), "Ü": ("U", "trema"), "Ÿ": ("Y", "trema"),
}
G["ı"] = "../../##/.#/.#/.#/###"
G["ç"] = "...../...../.###./#..../#..../#..../.###./..#../.#..."
G["Ç"] = ".###./#...#/#..../#..../#..../#...#/.###./..#../.#..."
G["œ"] = "...../...../.#.#./#.#.#/#.###/#.#../.#.##"
G["Œ"] = ".####/#.#../#.#../#.###/#.#../#.#../.####"
G["æ"] = "...../...../.#.#./...#./.####/#.#../.####"
G["Æ"] = ".####/#.#../#.#../#####/#.#../#.#../#.###"
G["€"] = "..###/.#.../####./.#.../####./.#.../..###"

ACC_ROWS, CAP, DESC = 3, 7, 2
CELL_H = 1 + ACC_ROWS + CAP + DESC + 1   # outline margin top/bottom = 14
LINE_H = CELL_H
COLOURWAYS = {
    "white": [hexc("#ffffff"), hexc("#dfe8ff"), hexc("#a8b8e8")],
    "gold": [hexc("#fff8b0"), hexc("#ffd21c"), hexc("#f08a00")],
}


def glyph_rows(ch):
    """Return list of rows (strings) aligned with row 0 = top of accent area."""
    if ch in COMPOSE:
        base, acc = COMPOSE[ch]
        rows = glyph_rows(base)
        w = len(rows[ACC_ROWS])
        mark = ACC[acc]
        lower = base.islower() or base == "ı"
        top = ACC_ROWS + 2 - len(mark) + 1 if lower else ACC_ROWS - len(mark)
        if not lower:
            top = 1
        off = (w - 3) // 2
        rows = [list(r) for r in rows]
        for i, mr in enumerate(mark):
            for j, v in enumerate(mr):
                if v == "#" and 0 <= off + j < w:
                    rows[top + i][off + j] = "#"
        return ["".join(r) for r in rows]
    src = G[ch].split("/")
    w = len(src[0])
    rows = ["." * w] * ACC_ROWS + src + ["." * w] * (CAP + DESC - len(src))
    return rows


def render_glyph(ch, cw):
    rows = glyph_rows(ch)
    w = len(rows[0])
    img = Image.new("RGBA", (w + 2, CELL_H), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, v in enumerate(r):
            if v == "#":
                t = (y - ACC_ROWS) / CAP
                col = cw[0] if t < 0.3 else (cw[1] if t < 0.7 else cw[2])
                img.putpixel((x + 1, y + 1), col)
    # outline (8-neighbour for a chunky arcade look)
    a = img.getchannel("A")
    out = img.copy()
    W_, H_ = img.size
    for y in range(H_):
        for x in range(W_):
            if a.getpixel((x, y)):
                continue
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < W_ and 0 <= yy < H_ and a.getpixel((xx, yy)):
                        out.putpixel((x, y), OUTLINE)
                        break
                else:
                    continue
                break
    return out


CHARS = (" !\"#%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]_abcdefghijklmnopqrstuvwxyz"
         "«»×©°…àâäéèêëîïôöùûüÿçœæÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇŒÆ€")


def build_font(name, cw, path_png, path_xml):
    cols = 16
    cell_w = 9
    rows = (len(CHARS) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell_w, rows * CELL_H), (0, 0, 0, 0))
    entries = []
    for i, ch in enumerate(CHARS):
        g = render_glyph(ch, cw)
        x, y = (i % cols) * cell_w, (i // cols) * CELL_H
        sheet.alpha_composite(g, (x, y))
        adv = g.width - 1  # outlines of neighbours overlap by 1px
        if ch == " ":
            adv = 4
        entries.append((ord(ch), x, y, g.width, CELL_H, adv))
    os.makedirs(os.path.dirname(path_png), exist_ok=True)
    sheet.save(path_png, optimize=True)
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', "<font>",
             f'  <info face="{name}" size="{CELL_H}" bold="0" italic="0" charset="" unicode="1" stretchH="100" smooth="0" aa="1" padding="0,0,0,0" spacing="0,0"/>',
             f'  <common lineHeight="{LINE_H}" base="{1 + ACC_ROWS + CAP}" scaleW="{sheet.width}" scaleH="{sheet.height}" pages="1" packed="0"/>',
             f'  <pages><page id="0" file="{os.path.basename(path_png)}"/></pages>',
             f'  <chars count="{len(entries)}">']
    for (cid, x, y, w, h, adv) in entries:
        lines.append(f'    <char id="{cid}" x="{x}" y="{y}" width="{w}" height="{h}" xoffset="0" yoffset="0" xadvance="{adv}" page="0" chnl="15"/>')
    lines += ["  </chars>", "</font>", ""]
    with open(path_xml, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    return sheet


def text_image(s, colourway="white"):
    """Render a string with the font (used by HUD/UI generators)."""
    cw = COLOURWAYS[colourway]
    glyphs = [render_glyph(ch, cw) for ch in s]
    w = sum(g.width - 1 for g in glyphs) + 1
    img = Image.new("RGBA", (max(1, w), CELL_H), (0, 0, 0, 0))
    x = 0
    for ch, g in zip(s, glyphs):
        if ch != " ":
            img.alpha_composite(g, (x, 0))
        x += (g.width - 1) if ch != " " else 4
    return img


def build():
    out = []
    for name, cw in COLOURWAYS.items():
        png = asset_path("fonts", f"bitmap_font_{name}.png")
        out.append(build_font(f"rollo_retro_{name}", cw, png, asset_path("fonts", f"bitmap_font_{name}.xml")))
    # canonical file name requested by the brief
    out[0].save(asset_path("fonts", "bitmap_font.png"))
    xml = open(asset_path("fonts", "bitmap_font_white.xml"), encoding="utf-8").read().replace(
        'file="bitmap_font_white.png"', 'file="bitmap_font.png"')
    open(asset_path("fonts", "bitmap_font.xml"), "w", encoding="utf-8").write(xml)
    write_json(asset_path("metadata", "bitmap_font.json"), {
        "fonts": [{"key": "font_white", "png": "../fonts/bitmap_font_white.png", "xml": "../fonts/bitmap_font_white.xml"},
                  {"key": "font_gold", "png": "../fonts/bitmap_font_gold.png", "xml": "../fonts/bitmap_font_gold.xml"}],
        "lineHeight": LINE_H, "charset": CHARS,
        "usage": "this.load.bitmapFont('font_white', png, xml); this.add.bitmapText(x, y, 'font_white', 'Texte accentué !')"})
    return out


if __name__ == "__main__":
    from common import preview, ROOT
    build()
    demo = Image.new("RGBA", (420, 80), (0, 0, 0, 0))
    for i, s in enumerate(["ROLLO RUSH - Retro Adventure", "Élan, cœur, ça glisse ! Où ? « Prêt » 0123456789",
                           "abcdefghijklmnopqrstuvwxyz ÀÂÇÉÈÊËÎÏÔÙÛÜŸ", "SCORE 004250  TIME 1:23  GEARS 042"]):
        demo.alpha_composite(text_image(s, "gold" if i in (0, 3) else "white"), (4, 4 + i * 18))
    preview(demo, os.path.join(ROOT, "tools", "previews", "font.png"), scale=3)
