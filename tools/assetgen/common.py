"""Shared pixel-art toolkit for the ROLLO RUSH asset generator.

Everything is drawn at 1:1 pixel scale with aliased primitives, then each
"part" receives automatic 3-tone shading (highlight top-right, shade
bottom-left) and a 1px dark outline, which gives the chunky 16-bit look.
"""
import json
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSETS = os.path.join(ROOT, "assets")

OUTLINE = (26, 16, 48, 255)


def hexc(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def ramp(*hexes):
    """Palette ramp ordered [highlight, base, shade, (deep shade)]."""
    return [hexc(h) for h in hexes]


def darker(r, f=0.72):
    return [(int(c[0] * f), int(c[1] * f), int(c[2] * f * 1.05) if c[2] * f * 1.05 < 255 else 255, c[3]) for c in r]


# --------------------------------------------------------------------------
# Master palette (shared by every sheet so the pack stays coherent)
# --------------------------------------------------------------------------
PAL = {
    "outline": OUTLINE,
    "white": ramp("#ffffff", "#e8eef8", "#a8b4d0"),
    "skin": ramp("#ffe4b8", "#f2b06c", "#c27440", "#8a4a28"),
    "shell": ramp("#7ef0dc", "#1cb4a2", "#0e6e72", "#0a4650"),
    "scarf": ramp("#ff9a78", "#ec3a2a", "#9c1a2a"),
    "shoe": ramp("#fff48a", "#f8c81c", "#b47a0a"),
    "sole": ramp("#9aa2b8", "#5a6078", "#343850"),
    "eye": ramp("#ffffff", "#f4f4ff", "#b0b8d8"),
    "pupil": ramp("#3a4cc8", "#1c2470", "#0c1040"),
    "pink": ramp("#ffc0d0", "#f07898", "#b04068"),
    "gold": ramp("#fffbd0", "#ffd21c", "#d88a00", "#8a5000"),
    "metal": ramp("#ffffff", "#b8c4dc", "#6c7894", "#3c4460"),
    "red": ramp("#ff8a7a", "#e8282c", "#981030"),
    "blue": ramp("#8ad0ff", "#2a7cf0", "#1838a0"),
    "green": ramp("#b8ff7a", "#38c838", "#167a30"),
    "purple": ramp("#e0a8ff", "#9a48e8", "#56208c"),
    "orange": ramp("#ffd08a", "#ff8a1c", "#b04a0c"),
    "yellow": ramp("#ffffb0", "#ffe23c", "#c89a10"),
    "cyan": ramp("#c8ffff", "#38e0f0", "#1080a8"),
    "dark": ramp("#6a7090", "#3a3e58", "#1e2034"),
    "turf": ramp("#9cffb0", "#2ad08a", "#108a6a", "#0a5450"),
    "rock1": ramp("#ffc89a", "#e0783c", "#a8461e", "#6e2614"),
    "rock2": ramp("#ffe2a8", "#f2b04c", "#c0782a", "#86481a"),
    "rock3": ramp("#fff4d8", "#f6dca0", "#d0a868", "#9a7040"),
}


# --------------------------------------------------------------------------
# Geometry helpers
# --------------------------------------------------------------------------
def vec(angle_deg, length=1.0):
    """Angle 0 = pointing down, +90 = pointing right (forward)."""
    a = math.radians(angle_deg)
    return (math.sin(a) * length, math.cos(a) * length)


def add(p, q, k=1.0):
    return (p[0] + q[0] * k, p[1] + q[1] * k)


def ellipse_poly(cx, cy, rx, ry, rot=0.0, n=28):
    pts = []
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = math.cos(t) * rx, math.sin(t) * ry
        pts.append((cx + x * c - y * s, cy + x * s + y * c))
    return pts


def capsule_poly(p, q, r, n=10):
    """Thick line with round caps from p to q, radius r."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    ang = math.atan2(dy, dx)
    pts = []
    for i in range(n + 1):
        t = ang + math.pi / 2 + math.pi * i / n
        pts.append((q[0] + math.cos(t) * r * -1, q[1] + math.sin(t) * r * -1))
    for i in range(n + 1):
        t = ang - math.pi / 2 + math.pi * i / n
        pts.append((p[0] + math.cos(t) * r * -1, p[1] + math.sin(t) * r * -1))
    return pts


# --------------------------------------------------------------------------
# Mask helpers
# --------------------------------------------------------------------------
def new_mask(w, h):
    return Image.new("L", (w, h), 0)


def poly_mask(w, h, pts):
    m = new_mask(w, h)
    if len(pts) >= 3:
        ImageDraw.Draw(m).polygon([(round(x - 0.5), round(y - 0.5)) for x, y in pts], fill=255)
    return m


def shift(m, dx, dy):
    w, h = m.size
    out = new_mask(w, h)
    out.paste(m, (dx, dy))
    return out


def dilate4(m):
    out = m
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        out = ImageChops.lighter(out, shift(m, dx, dy))
    return out


def m_and(a, b):
    return ImageChops.multiply(a, b)


def m_not(a):
    return ImageChops.invert(a)


def m_or(a, b):
    return ImageChops.lighter(a, b)


# --------------------------------------------------------------------------
# Part rendering: shaded + outlined stamps
# --------------------------------------------------------------------------
def shaded_layer(mask, rmp, light=(1, -1), shade_px=2, highlight=True, flat=False):
    """Fill a mask with a 3-tone ramp, light coming from `light` direction."""
    w, h = mask.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    base = Image.new("RGBA", (w, h), rmp[1])
    layer.paste(base, (0, 0), mask)
    if flat:
        return layer
    lx, ly = light
    # shade: pixels whose neighbour away from the light is outside the shape
    inner = mask
    for k in range(1, shade_px + 1):
        inner = m_and(inner, shift(mask, lx * k, ly * k))
    shade = m_and(mask, m_not(inner))
    layer.paste(Image.new("RGBA", (w, h), rmp[2]), (0, 0), shade)
    if highlight:
        lit_inner = m_and(mask, shift(mask, -lx, -ly))
        hi = m_and(m_and(mask, m_not(lit_inner)), m_not(shade))
        layer.paste(Image.new("RGBA", (w, h), rmp[0]), (0, 0), hi)
    return layer


def stamp(canvas, layer, outline=OUTLINE, outline_on=True):
    """Composite a part onto the canvas with a 1px 4-neighbour outline."""
    a = layer.getchannel("A").point(lambda v: 255 if v > 0 else 0)
    if outline_on and outline is not None:
        ring = m_and(dilate4(a), m_not(a))
        canvas.paste(Image.new("RGBA", canvas.size, outline), (0, 0), ring)
    canvas.alpha_composite(layer)


def part(canvas, pts, rmp, **kw):
    outline_on = kw.pop("outline_on", True)
    outline = kw.pop("outline", OUTLINE)
    m = poly_mask(canvas.width, canvas.height, pts)
    stamp(canvas, shaded_layer(m, rmp, **kw), outline=outline, outline_on=outline_on)
    return m


def part_mask(canvas, m, rmp, **kw):
    outline_on = kw.pop("outline_on", True)
    outline = kw.pop("outline", OUTLINE)
    stamp(canvas, shaded_layer(m, rmp, **kw), outline=outline, outline_on=outline_on)


def overlay(canvas, pts, color, clip=None):
    """Flat colour drawn without outline, optionally clipped to a mask."""
    m = poly_mask(canvas.width, canvas.height, pts)
    if clip is not None:
        m = m_and(m, clip)
    canvas.paste(Image.new("RGBA", canvas.size, color), (0, 0), m)
    return m


def px(canvas, x, y, color):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < canvas.width and 0 <= y < canvas.height:
        canvas.putpixel((x, y), color)


def line(canvas, p, q, color, width=1):
    ImageDraw.Draw(canvas).line([tuple(map(round, p)), tuple(map(round, q))], fill=color, width=width)


def outline_all(canvas, color=OUTLINE):
    """Add a 1px outline around the whole silhouette (used for effects/icons)."""
    a = canvas.getchannel("A").point(lambda v: 255 if v > 0 else 0)
    ring = m_and(dilate4(a), m_not(a))
    out = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    out.paste(Image.new("RGBA", canvas.size, color), (0, 0), ring)
    out.alpha_composite(canvas)
    return out


def bayer(x, y):
    """4x4 ordered-dither threshold in [0,1)."""
    m = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
    return (m[y % 4][x % 4] + 0.5) / 16.0


def lerp_c(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(4))


# --------------------------------------------------------------------------
# Sheet packing + metadata
# --------------------------------------------------------------------------
class Sheet:
    """Regular grid spritesheet: one animation per row (rows may wrap)."""

    def __init__(self, cell_w, cell_h, columns, packed=False):
        self.cw, self.ch, self.cols = cell_w, cell_h, columns
        self.packed = packed  # True: animations follow each other without row breaks
        self.rows = []  # list of (name, frames[list of Image], meta)

    def add(self, name, frames, fps=10, loop=True, hitbox=None, anchor=None, extra=None):
        self.rows.append((name, frames, dict(fps=fps, loop=loop, hitbox=hitbox, anchor=anchor, extra=extra or {})))

    def build(self):
        layout = []
        r = 0
        idx = 0
        for name, frames, meta in self.rows:
            if self.packed:
                start = idx
                idx += len(frames)
                r = math.ceil(idx / self.cols)
            else:
                start = r * self.cols
                r += math.ceil(len(frames) / self.cols)
            layout.append((name, frames, meta, start))
        img = Image.new("RGBA", (self.cw * self.cols, self.ch * r), (0, 0, 0, 0))
        for name, frames, meta, start in layout:
            for i, f in enumerate(frames):
                idx = start + i
                assert f.size == (self.cw, self.ch), (name, f.size)
                img.alpha_composite(f, ((idx % self.cols) * self.cw, (idx // self.cols) * self.ch))
        return img, layout

    def save(self, png_path, json_path, prefix, default_anchor, sheet_key=None, extra_meta=None):
        img, layout = self.build()
        os.makedirs(os.path.dirname(png_path), exist_ok=True)
        os.makedirs(os.path.dirname(json_path), exist_ok=True)
        img.save(png_path, optimize=True)
        key = sheet_key or prefix
        anims = []
        for name, frames, meta, start in layout:
            anc = meta["anchor"] or default_anchor
            a = {
                "key": f"{prefix}_{name}",
                "name": name,
                "frameWidth": self.cw,
                "frameHeight": self.ch,
                "start": start,
                "end": start + len(frames) - 1,
                "frames": len(frames),
                "frameRate": meta["fps"],
                "loop": meta["loop"],
                "repeat": -1 if meta["loop"] else 0,
                "anchor": {"x": round(anc[0], 4), "y": round(anc[1], 4)},
            }
            if meta["hitbox"]:
                x, y, w, h = meta["hitbox"]
                a["hitbox"] = {"x": x, "y": y, "width": w, "height": h}
            a.update(meta["extra"])
            anims.append(a)
        data = {
            "textureKey": key,
            "image": os.path.relpath(png_path, os.path.dirname(json_path)).replace(os.sep, "/"),
            "imageSize": {"width": img.width, "height": img.height},
            "frameWidth": self.cw,
            "frameHeight": self.ch,
            "columns": self.cols,
            "rows": img.height // self.ch,
            "margin": 0,
            "spacing": 0,
            "defaultAnchor": {"x": round(default_anchor[0], 4), "y": round(default_anchor[1], 4)},
            "animations": anims,
        }
        if extra_meta:
            data.update(extra_meta)
        write_json(json_path, data)
        return img


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def asset_path(*parts):
    return os.path.join(ASSETS, *parts)


def preview(img, path, scale=3, bg=(70, 90, 140), grid=None):
    """Debug contact sheet (not part of the pack): upscaled, on a solid bg."""
    w, h = img.size
    out = Image.new("RGBA", (w, h), bg + (255,))
    if grid:
        d = ImageDraw.Draw(out)
        gw, gh = grid
        for x in range(0, w, gw):
            for y in range(0, h, gh):
                if ((x // gw) + (y // gh)) % 2:
                    d.rectangle([x, y, x + gw - 1, y + gh - 1], fill=tuple(int(c * 0.88) for c in bg) + (255,))
    out.alpha_composite(img)
    out = out.resize((w * scale, h * scale), Image.NEAREST)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out.save(path)


RNG = random.Random(1990)
