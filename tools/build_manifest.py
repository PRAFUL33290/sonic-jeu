#!/usr/bin/env python3
"""Measure real sprite rectangles from the asset pack and write src/data/manifest.json.

Frame indices are the connected components of each sheet, filtered, then ordered
row by row (top to bottom) and left to right. Animation ranges below were checked
against a numbered contact sheet of those same indices.
"""
import collections
import json
import os

from PIL import Image
from assetgen.dark_tails import CELL_H as DARK_CELL_H, CELL_W as DARK_CELL_W, COLUMNS as DARK_COLUMNS, FRAME_COUNT as DARK_FRAME_COUNT
from assetgen.super_knuckles import BASE_FRAMES as KNUCKLES_BASE_FRAMES, FRAME_COUNT as KNUCKLES_FRAME_COUNT, PLAYABLE_FRAMES as KNUCKLES_POSES

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PACK = os.path.join(ROOT, "reference", "sonic-pack-ia")
OUT = os.path.join(ROOT, "src", "data", "manifest.json")

SHEETS = {
    "sonic": "characters/sonic/sonic_spritesheet.png",
    "tails": "characters/tails/tails_spritesheet.png",
    "darkTails": "characters/tails/dark_tails.png",
    "knuckles": "characters/knuckles/knuckles_spritesheet.png",
    "superKnuckles": "characters/knuckles/super_knuckles.png",
    "super": "characters/super-sonic/super_sonic_spritesheet.png",
    # Ball frames cut from the user's sheet by tools/assetgen/sonic_spin.py (32 px cells).
    "sonicSpin": "characters/sonic/sonic_spin.png",
    # Preparation / curl-up / exit poses from the same sheet (48x40 cells).
    "sonicSpinPose": "characters/sonic/sonic_spin_poses.png",
    # Sonic's spin balls recoloured for Tails and Knuckles (same script, 32 px cells).
    # Teleport frames cut by tools/assetgen/sonic_teleport.py (48 px cells: 0-7 Sonic, 8-15 Super).
    "sonicTp": "characters/sonic/sonic_teleport.png",
    # Teleport effects (rings, columns, sparkles) cut by tools/assetgen/teleport_fx.py (40 px cells).
    "tpFx": "characters/sonic/teleport_fx.png",
    "tpLightning": "characters/sonic/teleport_lightning.png",
    "superLightning": "characters/sonic/super_lightning.png",
    # Super Sonic from the user's sheet, cut by tools/assetgen/super_sonic.py (48 px cells).
    "superV2": "characters/super-sonic/super_sonic_v2.png",
    "tailsSpin": "characters/tails/tails_spin.png",
    "knucklesSpin": "characters/knuckles/knuckles_spin.png",
    "aura": "characters/super-sonic/super_sonic_aura.png",
    "badniks": "enemies/badniks_spritesheet.png",
    "animals": "enemies/animals_spritesheet.png",
    "objects": "objects/interactive_objects.png",
    "powerups": "powerups/powerups_spritesheet.png",
    "boss": "bosses/boss1_egg_mobile_ball.png",
    "ghz": "tilesets/green-hill/green_hill_tileset.png",
    "fx": "effects/visual_effects.png",
    "hud": "hud/hud_elements.png",
    "emeralds": "emeralds/chaos_emeralds.png",
    "bg": "backgrounds/green_hill_parallax.png",
    "title": "screens/title_screen.png",
    "gameover": "screens/game_over.png",
}


def components(im, min_n=40, min_w=12, min_h=12):
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    out = []
    for y in range(h):
        row = y * w
        for x in range(w):
            if seen[row + x]:
                continue
            if px[x, y][3] <= 30:
                seen[row + x] = 1
                continue
            q = collections.deque([(x, y)])
            seen[row + x] = 1
            x0 = x1 = x
            y0 = y1 = y
            n = 0
            while q:
                cx, cy = q.popleft()
                n += 1
                if cx < x0:
                    x0 = cx
                if cx > x1:
                    x1 = cx
                if cy < y0:
                    y0 = cy
                if cy > y1:
                    y1 = cy
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = cx + dx, cy + dy
                    if nx < 0 or ny < 0 or nx >= w or ny >= h:
                        continue
                    ni = ny * w + nx
                    if seen[ni]:
                        continue
                    if px[nx, ny][3] <= 30:
                        seen[ni] = 1
                        continue
                    seen[ni] = 1
                    q.append((nx, ny))
            bw, bh = x1 - x0 + 1, y1 - y0 + 1
            if n >= min_n and bw >= min_w and bh >= min_h:
                out.append((x0, y0, bw, bh))
    return out


def order_rows(boxes, ytol=12):
    boxes = sorted(boxes, key=lambda b: (b[1], b[0]))
    rows = []
    for b in boxes:
        cy = b[1] + b[3] / 2
        placed = False
        for r in rows:
            if abs(cy - r[0]) < ytol:
                r[1].append(b)
                r[0] = sum(x[1] + x[3] / 2 for x in r[1]) / len(r[1])
                placed = True
                break
        if not placed:
            rows.append([cy, [b]])
    ordered = []
    for _, items in rows:
        items.sort(key=lambda b: b[0])
        ordered.extend(items)
    return ordered


def columns_for(im, box):
    x, y, w, h = box
    px = im.load()
    tops = []
    bots = []
    for lx in range(w):
        top = None
        bot = None
        for ly in range(h):
            if px[x + lx, y + ly][3] > 40:
                if top is None:
                    top = ly
                bot = ly
        tops.append(-1 if top is None else top)
        bots.append(-1 if bot is None else bot)
    return tops, bots


def anim(frames, fps, loop=True, origin="feet"):
    return {"frames": frames, "fps": fps, "loop": loop, "origin": origin}


def seq(a, b):
    return list(range(a, b + 1))


TELEPORT_LIGHTNING = {
    "departure": anim(seq(0, 2), 24, False, "center"),
    "trail": anim(seq(3, 5), 24, False, "center"),
    "arrival": anim(seq(6, 8), 19, False, "center"),
}

ANIMS = {
    "tpLightning": TELEPORT_LIGHTNING,
    "superLightning": {
        **TELEPORT_LIGHTNING,
        "transform": anim(seq(9, 14), 9, False, "center"),
        "arc": anim(seq(0, 2), 30, False, "center"),
    },
    "tpFx": {"ringB": {"frames": [0, 1, 2, 3], "fps": 16, "loop": False, "origin": "center"}, "colB": {"frames": [4, 5, 6], "fps": 16, "loop": False, "origin": "center"}, "sparkB": {"frames": [7, 8, 9], "fps": 14, "loop": False, "origin": "center"}, "ringG": {"frames": [10, 11, 12, 13], "fps": 16, "loop": False, "origin": "center"}, "colG": {"frames": [14, 15, 16], "fps": 16, "loop": False, "origin": "center"}, "sparkG": {"frames": [17, 18, 19], "fps": 14, "loop": False, "origin": "center"}},
    # "as": "sonic" replaces Sonic's own roll / jump / spindash with the new ball frames.
    "sonicSpinPose": {"spinIn": {"frames": [0, 1, 2], "fps": 24, "loop": False, "origin": "feet", "as": "sonic"}, "spinOut": {"frames": [3], "fps": 10, "loop": False, "origin": "feet", "as": "sonic"}, "dashIn": {"frames": [4, 5, 6], "fps": 16, "loop": False, "origin": "feet", "as": "sonic"}},
    "superV2": {"idle": {"frames": [0, 1, 2, 3], "fps": 6, "loop": True, "origin": "feet", "as": "super"}, "walk": {"frames": [4, 5, 6, 7], "fps": 10, "loop": True, "origin": "feet", "as": "super"}, "run": {"frames": [8, 9, 10, 11], "fps": 16, "loop": True, "origin": "feet", "as": "super"}, "sprint": {"frames": [12, 13, 14, 15], "fps": 22, "loop": True, "origin": "feet", "as": "super"}, "rise": {"frames": [16, 17, 18, 19], "fps": 10, "loop": False, "origin": "feet", "as": "super"}, "air": {"frames": [20, 21, 22], "fps": 8, "loop": True, "origin": "feet", "as": "super"}, "spindash": {"frames": [23, 24, 25, 26], "fps": 14, "loop": True, "origin": "feet", "as": "super"}, "homing": {"frames": [27, 28, 29, 30], "fps": 14, "loop": False, "origin": "feet", "as": "super"}, "roll": {"frames": [31, 32, 33, 34, 35, 36, 37], "fps": 22, "loop": True, "origin": "center", "as": "super"}},
    "sonicTp": {"tpOut": {"frames": [1, 2, 3, 4], "fps": 36, "loop": False, "origin": "feet", "as": "sonic"}, "tpIn": {"frames": [5, 6, 7], "fps": 27, "loop": False, "origin": "feet", "as": "sonic"}, "superTpOut": {"frames": [9, 10, 11, 12], "fps": 36, "loop": False, "origin": "feet", "as": "super", "name": "tpOut"}, "superTpIn": {"frames": [13, 14, 15], "fps": 27, "loop": False, "origin": "feet", "as": "super", "name": "tpIn"}},
    "tailsSpin": {"roll": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 22, "loop": True, "origin": "center", "as": "tails"}, "jump": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 18, "loop": True, "origin": "center", "as": "tails"}},
    "knucklesSpin": {"roll": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 22, "loop": True, "origin": "center", "as": "knuckles"}, "jump": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 18, "loop": True, "origin": "center", "as": "knuckles"}},
    "sonicSpin": {"roll": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 22, "loop": True, "origin": "center", "as": "sonic"}, "jump": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 18, "loop": True, "origin": "center", "as": "sonic"}, "spindash": {"frames": [8, 9, 10, 11, 12, 13, 14, 15], "fps": 16, "loop": True, "origin": "feet", "as": "sonic"}},
    "sonic": {
        "idle": anim(seq(0, 5), 8),
        "walk": anim(seq(6, 12), 12),
        "run": anim(seq(13, 20), 16),
        "sprint": anim(seq(21, 27), 22),
        "push": anim(seq(28, 32), 10),
        "brake": anim(seq(33, 37), 14, False),
        "crouch": anim(seq(38, 42), 12, False),
        "roll": anim(seq(43, 54), 22, True, "center"),
        "spindash": anim(seq(55, 60), 16, True, "feet"),
        "hurt": anim(seq(72, 78), 12, False),
        "jump": anim(seq(43, 50), 18, True, "center"),
        "land": anim(seq(79, 83), 14, False),
        "death": anim(seq(84, 89), 8, False),
        "victory": anim(seq(90, 96), 10),
        "balance": anim(seq(97, 100), 8),
        "look": anim(seq(101, 104), 6, False),
    },
    "tails": {
        "idle": anim(seq(0, 3), 8),
        "walk": anim(seq(4, 7), 12),
        "run": anim(seq(8, 10), 16),
        "sprint": anim(seq(11, 14), 20),
        "brake": anim(seq(15, 18), 12, False),
        "jump": anim(seq(19, 22), 12, False, "center"),
        "roll": anim(seq(23, 24), 18, True, "center"),
        "land": anim(seq(25, 27), 12, False),
        "flyStart": anim(seq(28, 29), 12, False, "center"),
        "fly": anim(seq(30, 33), 14, True, "center"),
        "flyMove": anim(seq(34, 36), 16, True, "center"),
        "flyUp": anim(seq(37, 39), 14, True, "center"),
        "flyDown": anim([40, 41], 12, True, "center"),
        "flyTired": anim(seq(42, 45), 8, True, "center"),
        "flyLand": anim(seq(46, 48), 10, False),
        "swim": anim(seq(49, 51), 10, True, "center"),
        "hurt": anim(seq(55, 58), 10, False),
        "death": anim(seq(59, 61), 8, False),
        "victory": anim(seq(62, 65), 10),
        # Before / after the ball: run (preparation) -> curled roll, then the landing pose.
        "spinIn": anim([8, 23], 16, False),
        "spinOut": anim([25], 10, False),
    },
    "knuckles": {
        "idle": anim(seq(0, 3), 8),
        "walk": anim(seq(4, 8), 12),
        "run": anim(seq(9, 12), 16),
        "brake": anim(seq(13, 16), 12, False),
        "jump": anim(seq(17, 19), 12, False, "center"),
        "roll": anim(seq(20, 22), 18, True, "center"),
        "land": anim(seq(23, 25), 12, False),
        "glide": anim(seq(27, 30), 14, True, "center"),
        "glideDown": anim(seq(31, 32), 12, True, "center"),
        "climb": anim(seq(33, 36), 10, True, "center"),
        "punch": anim(seq(37, 41), 18, False),
        "hurt": anim([43], 10, False),
        "victory": anim(seq(44, 46), 8),
        "death": anim([47], 6, False),
        "spinIn": anim([9, 20], 16, False),
        "spinOut": anim([23], 10, False),
    },
    "super": {
        "idle": anim(seq(2, 7), 10),
        # End on the same sprite and pose that the playable Super idle starts with.
        "transform": anim(
            [("sonic", i) for i in (0, 1, 2)] + [("superV2", i) for i in (0, 1, 2, 1, 0)],
            12, False,
        ),
        "run": anim(seq(11, 15), 18),
        "jump": anim(seq(16, 19), 14, True, "center"),
        "dash": anim(seq(20, 23), 16, True, "center"),
        "victory": anim(seq(27, 30), 10),
    },
}

DARK_MOVES = {
    "transform": anim(seq(0, 4), 9, False),
    "idle": anim(seq(5, 10), 8),
    "walk": anim(seq(11, 16), 11),
    "run": anim(seq(11, 16), 18),
    "sprint": anim(seq(22, 26), 21),
    "fly": anim(seq(17, 21), 19),
    "attack": anim(seq(27, 30), 15),
    "jump": anim([13, 14], 14),
    "roll": anim([15, 16], 19),
    "tpIn": anim([35, 36], 23, False),
    "hurt": anim([30], 10, False),
    "death": anim([30], 10, False),
    "victory": anim([4, 5, 6, 7], 6),
}
ANIMS["darkTails"] = {
    **DARK_MOVES,
    **{
        f"evolved_{name}": {
            **move, "as": "superDarkTails", "name": name,
            "frames": [frame + 48 for frame in ([1, 2, 3, 4] if name == "transform" else move["frames"])],
        }
        for name, move in DARK_MOVES.items()
    },
    "warpOut": anim(seq(32, 34), 26, False),
    "evolvedWarpOut": anim(seq(80, 82), 26, False),
    "aura": anim([38], 8),
    "auraSurge": anim([42, 38], 10),
    "auraSpark": anim([37, 41], 12, False),
    "auraPillar": anim([39], 9, False),
    "auraRing": anim([40], 9, False),
    "auraEmblem": anim([43], 4, False),
    "orb": anim([31], 9, False),
}

KNUCKLES_MOVES = {
    "transform": anim(seq(0, 4), 9, False),
    "idle": anim(seq(5, 9), 8),
    "walk": anim(seq(10, 13), 11),
    "run": anim(seq(10, 16), 18),
    "sprint": anim(seq(13, 16), 22),
    "jump": anim(seq(17, 18), 13),
    "glide": anim(seq(18, 21), 14),
    "climb": anim(seq(22, 25), 10),
    "punch": anim(seq(26, 28), 10, False),
    "spinCharge": anim(seq(29, 34), 15),
    "roll": anim(seq(31, 34), 22),
    "dive": anim(seq(35, 37), 16, False),
    "quakePose": anim([29], 8, False),
    "hurt": anim([17], 10, False),
    "death": anim([29], 10, False),
    "victory": anim([4, 5, 6, 7, 8, 9], 7),
    "impact": anim([38], 6, False),
    "shockwave": anim(seq(39, 40), 8, False),
    "aura": anim([41], 8),
    "auraSurge": anim([41, 43], 10),
    "auraSpark": anim([42], 6, False),
    "auraRing": anim([43], 8, False),
    "auraTrail": anim([44], 7, False),
    "auraEmblem": anim([45], 4, False),
}
ANIMS["superKnuckles"] = {
    **KNUCKLES_MOVES,
    **{
        f"{variant}_{name}": {
            **move, "as": variant, "name": name,
            "frames": [offset + frame for frame in ([1, 2, 3, 4] if name == "transform" else move["frames"])],
        }
        for variant, offset in (("electricKnuckles", KNUCKLES_BASE_FRAMES),
                                ("hyperKnuckles", KNUCKLES_BASE_FRAMES + KNUCKLES_POSES))
        for name, move in KNUCKLES_MOVES.items()
    },
}

def ghz_kind(im, box):
    """Classify a Green Hill tile from its pixels. Loop art stays non-solid."""
    x, y, w, h = box
    px = im.load()
    opaque = green = purple = blue = gray = brown = 0
    tops = []
    for lx in range(w):
        top = None
        for ly in range(h):
            r, g, b, a = px[x + lx, y + ly]
            if a <= 40:
                continue
            opaque += 1
            if top is None:
                top = ly
            if b > g + 6 and r > 80 and b > 100 and b + 25 > r and g + 8 < b and g < r + 30:
                purple += 1
            elif b > r + 35 and b > g + 25 and b > 100:
                blue += 1
            elif g > r + 12 and g > b + 8:
                green += 1
            elif r > 80 and r >= g >= b and r - b > 25:
                brown += 1
            elif abs(r - g) < 16 and abs(g - b) < 16 and r > 60:
                gray += 1
        tops.append(top)
    if opaque < 20:
        return "decor"
    op_ratio = opaque / float(w * h)
    # Hollow center: loop ring and pipe mouths, not dirt slopes.
    holes = tot = 0
    for ly in range(int(h * 0.32), max(int(h * 0.32) + 1, int(h * 0.68))):
        for lx in range(int(w * 0.32), max(int(w * 0.32) + 1, int(w * 0.68))):
            tot += 1
            if px[x + lx, y + ly][3] <= 40:
                holes += 1
    hollow = tot > 0 and holes / tot > 0.5
    if hollow and max(w, h) >= 30 and op_ratio < 0.75:
        return "decor"
    if purple > opaque * 0.35:
        return "climb"
    if blue > opaque * 0.28:
        return "decor"
    # Palms and thin plants.
    if h > w * 1.45 and w <= 30:
        return "decor"
    if green > opaque * 0.45 and brown < opaque * 0.15 and h < 24:
        return "decor"
    if gray > opaque * 0.45 and green < opaque * 0.15 and brown < opaque * 0.2:
        return "metal"
    # Sparse wooden bridges.
    if h <= 22 and w >= 30 and op_ratio < 0.6 and green < opaque * 0.12:
        return "oneway"
    return "solid"


def bg_bands(im):
    w, h = im.size
    px = im.load()
    opaque_row = []
    for y in range(h):
        opaque_row.append(any(px[x, y][3] > 20 for x in range(0, w, 2)))
    bands = []
    y = 0
    while y < h:
        if not opaque_row[y]:
            y += 1
            continue
        y0 = y
        while y < h and opaque_row[y]:
            y += 1
        if y - y0 > 8:
            bands.append({"x": 0, "y": y0, "w": w, "h": y - y0})
    return bands


def main():
    manifest = {"sheets": {}, "anims": ANIMS, "notes": []}
    for key, rel in SHEETS.items():
        path = os.path.join(PACK, rel)
        im = Image.open(path).convert("RGBA")
        entry = {"file": rel, "width": im.size[0], "height": im.size[1]}
        if key in ("title", "gameover"):
            entry["frames"] = [{"x": 0, "y": 0, "w": im.size[0], "h": im.size[1]}]
        elif key in ("sonicSpin", "tailsSpin", "knucklesSpin"):
            entry["frames"] = [{"x": i * 32, "y": 0, "w": 32, "h": 32} for i in range(im.size[0] // 32)]
        elif key == "tpFx":
            entry["frames"] = [{"x": i * 40, "y": 0, "w": 40, "h": 40} for i in range(im.size[0] // 40)]
        elif key in ("tpLightning", "superLightning"):
            entry["frames"] = [{"x": i * 64, "y": 0, "w": 64, "h": 64} for i in range(im.size[0] // 64)]
        elif key in ("sonicTp", "superV2"):
            entry["frames"] = [{"x": i * 48, "y": 0, "w": 48, "h": 48} for i in range(im.size[0] // 48)]
        elif key in ("darkTails", "superKnuckles"):
            frame_count = DARK_FRAME_COUNT if key == "darkTails" else KNUCKLES_FRAME_COUNT
            entry["frames"] = [
                {"x": i % DARK_COLUMNS * DARK_CELL_W, "y": i // DARK_COLUMNS * DARK_CELL_H,
                 "w": DARK_CELL_W, "h": DARK_CELL_H}
                for i in range(frame_count)
            ]
        elif key == "sonicSpinPose":
            entry["frames"] = [{"x": i * 48, "y": 0, "w": 48, "h": 40} for i in range(im.size[0] // 48)]
        elif key == "bg":
            entry["frames"] = bg_bands(im)
            entry["bands"] = entry["frames"]
        else:
            # min 14px matches the contact sheet used to name animations.
            # Finer dust (labels, sparks) is ignored so indices stay stable.
            boxes = order_rows(components(im, min_n=40, min_w=14, min_h=14))
            frames = [{"x": b[0], "y": b[1], "w": b[2], "h": b[3]} for b in boxes]
            entry["frames"] = frames
            if key == "ghz":
                cols = []
                for i, b in enumerate(boxes):
                    kind = ghz_kind(im, b)
                    tops, bots = columns_for(im, b)
                    cols.append({"kind": kind, "top": tops, "bot": bots})
                entry["collision"] = cols
        manifest["sheets"][key] = entry
        print(f"{key:10s} {len(entry['frames']):3d} frames")

    manifest["knucklesRockFrame"] = 42

    manifest["gaps"] = [
        "Sonic n'a pas d'animation HOMING_ATTACK dédiée : la boule (roll) est réutilisée.",
        "Sonic n'a pas de frame SUPER sur sa feuille : super_sonic_spritesheet est utilisé.",
        "La transformation Super enchaîne les sprites jouables de Sonic puis de Super Sonic.",
        "Tails n'a pas de frame CARRY branchée (le porté d'un autre personnage n'est pas un pouvoir du cahier).",
        "Knuckles : CLIMB_UP et CLIMB_DOWN partagent les 4 frames d'escalade (33-36). Pas de cycle distinct.",
        "Knuckles : pas de frame WALL_GRAB séparée du grimpeur ; climb sert pour l'accroche.",
        "Knuckles defeat : le sprite au sol est fusionné avec les débris ou très large ; repli documenté ci-dessus.",
        "Pas de panneau de fin d'acte dessiné : le totem étoile (objects 26-28) sert de panneau d'arrivée.",
        "Boss 2 à 6 : seule la feuille Egg Mobile (boss 1) existe. Les autres mondes ne sont pas livrés.",
        "Fonds : une seule image Green Hill en bandes. Pas de parallax pour les zones 2 à 6.",
        "Aucun fichier audio dans le pack : les sons sont synthétisés (Web Audio).",
        "Les métadonnées JSON d'origine décrivent une grille 64×64 qui ne correspond pas aux pixels. Les rectangles du manifeste sont mesurés.",
        "Bouclier classique : l'icône violette (powerups 6) est le visuel le plus proche, le pack ne nomme pas les moniteurs.",
    ]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(manifest, f, separators=(",", ":"))
    print("wrote", OUT, "bytes", os.path.getsize(OUT))


if __name__ == "__main__":
    main()
