"""Coral Cliffs parallax: 5 horizontally seamless layers, 960x270."""
import math
import os

from PIL import Image

from common import (OUTLINE, PAL, asset_path, bayer, ellipse_poly, lerp_c, part, poly_mask, write_json, hexc, RNG)

W, H = 960, 270
CW = 3 * W  # render 3 periods, keep the middle one => perfect wrap


def wrap_draw(fn):
    """Call fn(offset) for -W, 0, +W so shapes crossing the edge wrap around."""
    for o in (0, W, 2 * W):
        fn(o)


def gradient(img, stops, y0=0, y1=H):
    pix = img.load()
    for y in range(y0, y1):
        t = (y - y0) / max(1, (y1 - y0 - 1)) * (len(stops) - 1)
        i = min(int(t), len(stops) - 2)
        f = t - i
        for x in range(CW):
            pix[x, y] = stops[i] if f < bayer(x, y) else stops[i + 1]


def periodic(x, terms):
    return sum(a * math.sin(2 * math.pi * (k * x / W) + ph) for k, a, ph in terms)


def layer1():
    img = Image.new("RGBA", (CW, H))
    stops = [hexc("#2848c8"), hexc("#3468e0"), hexc("#4a90f0"), hexc("#6cb8f8"), hexc("#98dcff"), hexc("#d0f4ff")]
    gradient(img, stops, 0, 190)
    gradient(img, [hexc("#d0f4ff"), hexc("#fff4d8")], 190, H)
    # high thin cloud streaks
    pix = img.load()
    for band, (y, k) in enumerate(((40, 3), (70, 5), (105, 4))):
        for x in range(CW):
            th = 2 + 2 * math.sin(2 * math.pi * k * x / W + band)
            for dy in range(int(th)):
                if bayer(x, y + dy) < 0.55:
                    pix[x, y + dy] = lerp_c(pix[x, y + dy], (255, 255, 255, 255), 0.5)
    return img.crop((W, 0, 2 * W, H))


def cloud(img, cx, cy, s, col):
    for dx, dy, r in ((-1.6, 0.3, 0.7), (-0.6, -0.4, 1.0), (0.6, -0.2, 0.85), (1.5, 0.35, 0.6), (0, 0.4, 0.9)):
        part(img, ellipse_poly(cx + dx * s, cy + dy * s, r * s * 1.2, r * s * 0.8), col, shade_px=2, light=(0, -1),
             outline_on=False)


def layer2():
    img = Image.new("RGBA", (CW, H), (0, 0, 0, 0))
    far = [hexc("#e8f6ff"), hexc("#b8cff0"), hexc("#98acdc")]
    # distant lavender mesas sitting on the horizon (y=190)
    pts = [(0, H)]
    for x in range(0, CW + 1, 2):
        h = 28 + periodic(x, ((2, 10, 0.3), (5, 6, 1.1), (9, 3, 2.0)))
        h = round(h / 6) * 6  # stepped = mesa tops
        pts.append((x, 190 - h))
    pts.append((CW, H))
    part(img, pts, far, shade_px=0, highlight=True, outline_on=False)
    # sea band
    sea = Image.new("RGBA", (CW, H), (0, 0, 0, 0))
    pix = sea.load()
    for y in range(190, H):
        for x in range(CW):
            t = (y - 190) / 80
            c = lerp_c(hexc("#4ab0e8"), hexc("#1c62c0"), min(1, t))
            if (y % 6 == 0) and ((x + y * 7) % 23) < 9:
                c = hexc("#d8f8ff")
            pix[x, y] = c
    img.alpha_composite(sea)
    clouds = [hexc("#ffffff"), hexc("#f4f8ff"), hexc("#c8d8f4")]
    for (cx, cy, s) in ((80, 60, 14), (330, 95, 10), (560, 50, 16), (790, 110, 11), (930, 70, 9)):
        wrap_draw(lambda o, cx=cx, cy=cy, s=s: cloud(img, cx + o, cy, s, clouds))
    return img.crop((W, 0, 2 * W, H))


def mesa_layer(base_y, segs, rmps, outline=True, seed=0):
    img = Image.new("RGBA", (CW, H), (0, 0, 0, 0))
    pix = img.load()
    for (x0, x1, top) in segs:
        for o in (0, W, 2 * W):
            for x in range(max(0, x0 + o), min(CW, x1 + o)):
                xl = x - (x0 + o)
                xr = (x1 + o) - 1 - x
                # slanted sides
                side = min(xl, xr)
                t = top + max(0, 10 - side) * 2
                for y in range(int(t), H):
                    r = (y - top) % 14
                    rm = rmps[(y - top) // 14 % len(rmps)]
                    tone = 1 if r < 10 else 2
                    if r == 0 and bayer(x, y) < 0.6:
                        tone = 0
                    if side < 3:
                        tone = 2
                    c = rm[tone]
                    if outline and (y == int(t) or side == 0):
                        c = lerp_c(c, OUTLINE, 0.6)
                    pix[x, y] = c
                # grass cap
                if side > 3:
                    for y in range(int(t) - 2, int(t) + 2 + (x * 7 % 3)):
                        if 0 <= y < H:
                            pix[x, y] = rmps[0][0] if y < t else lerp_c(PAL["turf"][1], rmps[0][1], 0.35)
    return img


def mesa_full(base_y, segs, rmps, outline=True):
    return mesa_layer(base_y, segs, rmps, outline)


def layer3():
    rm = [[lerp_c(c, hexc("#b0c8f0"), 0.45) for c in r] for r in (PAL["rock1"], PAL["rock2"], PAL["rock3"])]
    segs = [(0, 120, 120), (150, 300, 95), (330, 400, 140), (440, 620, 110), (650, 760, 130), (790, 930, 100)]
    img = mesa_full(190, segs, rm, outline=False)
    # sea foam at the base
    pix = img.load()
    for x in range(CW):
        for y in range(206, 212):
            if pix[x, y][3] and (x + y * 3) % 7 < 3:
                pix[x, y] = (230, 250, 255, 255)
    return img.crop((W, 0, 2 * W, H))


def layer4():
    img = Image.new("RGBA", (CW, H), (0, 0, 0, 0))
    rm = [[lerp_c(c, hexc("#a0e0d0"), 0.2) for c in r] for r in (PAL["rock1"], PAL["rock2"], PAL["rock3"])]
    segs = [(40, 210, 160), (300, 420, 175), (520, 720, 150), (800, 900, 180)]
    img.alpha_composite(mesa_full(200, segs, rm))
    # waterfalls pouring from two cliffs (4 animation frames could be done via shader; static here)
    pix = img.load()
    for (wx, top) in ((110, 160), (600, 150)):
        for x in range(wx, wx + 18):
            for y in range(top + 4, H):
                k = (x * 5 + y // 2) % 9
                pix[x, y] = hexc("#e8fcff") if k < 2 else (hexc("#8ad8ff") if k < 6 else hexc("#4aa8f0"))
        for i in range(6):
            cx = wx + 9 + (i - 2.5) * 6
            part(img, ellipse_poly(cx, H - 18 + (i % 2) * 3, 7, 5), [hexc("#ffffff"), hexc("#e0f8ff"), hexc("#a8dcf8")],
                 outline_on=False, shade_px=1)
    # coral tree silhouettes
    def tree(o, x0, h):
        x0 += o
        for i in range(int(h / 6)):
            part(img, ellipse_poly(x0 + math.sin(i * 0.7) * 2, H - 30 - i * 6, 2.5, 3.2),
                 [hexc("#d89070"), hexc("#9a5a48"), hexc("#6a3a3a")], outline_on=False, shade_px=1)
        top = H - 30 - h
        for k, ang in enumerate((-150, -110, -70, -30, 10)):
            a = math.radians(ang)
            pts = [(x0 + math.cos(a) * 16 * t, top + math.sin(a) * 10 * t + 8 * t * t) for t in [j / 6 for j in range(7)]]
            topl = [(x, y - 2.5) for x, y in pts]
            bot = [(x, y + 2) for x, y in pts]
            part(img, topl + bot[::-1], [hexc("#8af0c8"), hexc("#2ab090"), hexc("#147060")] if k % 2 == 0 else
                 [hexc("#ffc0d8"), hexc("#e070a0"), hexc("#a04070")], outline_on=False, shade_px=1)
    for (x0, h) in ((260, 60), (470, 48), (760, 66), (940, 52)):
        wrap_draw(lambda o, x0=x0, h=h: tree(o, x0, h))
    # green hill band at the bottom
    pts = [(0, H)]
    for x in range(0, CW + 1, 2):
        pts.append((x, H - 28 - periodic(x, ((3, 4, 0.5), (7, 2, 1.3)))))
    pts.append((CW, H))
    part(img, pts, [hexc("#7af0b0"), hexc("#28b880"), hexc("#147a5e")], outline_on=False, shade_px=2)
    return img.crop((W, 0, 2 * W, H))


def layer5():
    img = Image.new("RGBA", (CW, H), (0, 0, 0, 0))
    turf = [hexc("#5ae0a0"), hexc("#18a070"), hexc("#0c6450")]
    # foreground fern clumps and flowers hugging the bottom edge
    def clump(o, cx, s):
        cx += o
        for k in range(7):
            ang = -160 + k * 23
            a = math.radians(ang)
            L = s * (0.8 + 0.4 * ((k * 37) % 5) / 5)
            pts = [(cx + math.cos(a) * L * t, H + 4 + math.sin(a) * L * t * 0.9 + L * 0.35 * t * t) for t in [j / 6 for j in range(7)]]
            topl = [(x, y - 3 * (1 - abs(0.5 - j / 6))) for j, (x, y) in enumerate(pts)]
            bot = [(x, y + 3 * (1 - abs(0.5 - j / 6))) for j, (x, y) in enumerate(pts)]
            part(img, topl + bot[::-1], turf, shade_px=2)
    for (cx, s) in ((60, 40), (250, 30), (420, 46), (610, 34), (830, 42)):
        wrap_draw(lambda o, cx=cx, s=s: clump(o, cx, s))
    for (cx, col) in ((150, PAL["pink"]), (340, PAL["yellow"]), (700, PAL["pink"]), (900, PAL["purple"])):
        def fl(o, cx=cx, col=col):
            part(img, [(cx + o - 1, H), (cx + o + 1, H), (cx + o + 1, H - 22), (cx + o - 1, H - 22)], turf, shade_px=1)
            for k in range(6):
                a = math.radians(k * 60)
                part(img, ellipse_poly(cx + o + math.cos(a) * 4, H - 24 + math.sin(a) * 4, 3, 2, k * 60), col, shade_px=1)
            part(img, ellipse_poly(cx + o, H - 24, 2.5, 2.5), PAL["gold"], shade_px=1)
        wrap_draw(fl)
    return img.crop((W, 0, 2 * W, H))


LAYERS = [
    (1, layer1, 0.0, "Sky gradient + cloud streaks (opaque)"),
    (2, layer2, 0.1, "Far lavender mesas, sea horizon, clouds"),
    (3, layer3, 0.25, "Main strata mesas"),
    (4, layer4, 0.5, "Mid cliffs, waterfalls, coral trees, green hills"),
    (5, layer5, 1.25, "Foreground ferns & flowers (draw above gameplay)"),
]


def build():
    out = []
    for i, fn, factor, desc in LAYERS:
        img = fn()
        p = asset_path("backgrounds", "coral-cliffs", f"coral_cliffs_bg_layer{i}.png")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        img.save(p, optimize=True)
        # seam check: first and last columns must be continuous
        out.append({"layer": i, "image": f"../backgrounds/coral-cliffs/coral_cliffs_bg_layer{i}.png", "width": W,
                    "height": H, "scrollFactorX": factor, "scrollFactorY": round(factor * 0.2, 3),
                    "depth": -100 + i * 10 if i < 5 else 100, "repeatX": True, "description": desc,
                    "transparent": i > 1})
    write_json(asset_path("metadata", "coral_cliffs_backgrounds.json"),
               {"zone": "coral_cliffs", "layers": out,
                "usage": "Use this.add.tileSprite(0,0,480,270,key).setOrigin(0).setScrollFactor(0) and set tilePositionX = camera.scrollX * scrollFactorX each frame."})


if __name__ == "__main__":
    build()
    from common import ROOT
    comp = Image.new("RGBA", (CW, H))
    for i in range(1, 6):
        comp.alpha_composite(Image.open(asset_path("backgrounds", "coral-cliffs", f"coral_cliffs_bg_layer{i}.png")))
    wide = Image.new("RGBA", (W + 480, H))
    wide.alpha_composite(comp, (0, 0)); wide.alpha_composite(comp.crop((0, 0, 480, H)), (W, 0))
    wide.resize((wide.width * 1, H * 1)).save(os.path.join(ROOT, "tools", "previews", "bg.png"))
