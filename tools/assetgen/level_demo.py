"""Builds the Coral Cliffs Act 1 test map (Tiled JSON) from tileset prefabs."""
import json
import os

from PIL import Image

from common import ROOT, asset_path, write_json

T = 16
W, H = 200, 17       # tiles (17*16 = 272 >= 270 internal height)
G = 12               # top row of the base ground


def load():
    with open(asset_path("metadata", "coral_cliffs_tileset.json")) as f:
        return json.load(f)


def build():
    ts = load()
    pf = ts["prefabs"]
    layers = {k: [[-1] * W for _ in range(H)] for k in ("back", "ground", "front")}

    def put(layer, prefab, tx, ty):
        for y, row in enumerate(pf[prefab]):
            for x, tid in enumerate(row):
                if tid >= 0 and 0 <= tx + x < W and 0 <= ty + y < H:
                    layers[layer][ty + y][tx + x] = tid

    def fill_below(tx0, tx1, top):
        for x in range(tx0, tx1):
            for y in range(top, H):
                v = (x * 7 + y * 3) % 23
                layers["ground"][y][x] = pf["fill_1" if v == 0 else ("fill_2" if v == 5 else "fill_0")][0][0]

    def edge(prefab, tx, top, bottom=H):
        put("ground", prefab, tx, top)
        row = pf[prefab][2]
        for y in range(top + 3, bottom):
            for i, tid in enumerate(row):
                layers["ground"][y][tx + i] = tid

    def flat(tx0, tx1, top):
        for x in range(tx0, tx1):
            for y, row in enumerate(pf["flat"]):
                layers["ground"][top + y][x] = row[1]
        fill_below(tx0, tx1, top + 3)

    x = 0
    flat(0, 22, G)
    put("back", "coral_tree", 3, G - 5)
    put("back", "coral_tree", 15, G - 5)
    put("back", "sunbloom", 9, G - 2)
    put("back", "bush", 12, G - 1)
    put("back", "flowers_0", 7, G - 1)
    put("back", "flowers_1", 19, G - 1)
    # gentle 14deg rise then 27deg then 45deg
    put("ground", "slope14_up", 21, G - 1); fill_below(21, 27, G + 2)
    flat(27, 32, G - 1)
    put("ground", "slope27_up", 31, G - 2); fill_below(31, 35, G + 1)
    flat(35, 40, G - 2)
    put("ground", "slope45_up", 39, G - 3); fill_below(39, 42, G)
    flat(42, 52, G - 3)
    put("back", "sunbloom", 45, G - 5)
    put("back", "flowers_2", 48, G - 4)
    # downhill back to base level
    put("ground", "slope45_down", 51, G - 3); fill_below(51, 54, G)
    put("ground", "slope27_down", 53, G - 2); fill_below(53, 57, G + 1)
    put("ground", "slope14_down", 56, G - 1); fill_below(56, 62, G + 2)
    flat(62, 110, G)
    # loop!
    put("ground", "loop_360", 70, G - 11)
    fill_below(70, 82, G + 1)
    put("back", "coral_tree", 88, G - 5)
    put("back", "bush", 92, G - 1)
    # tunnel through a hill
    put("ground", "tunnel", 94, G - 3)
    # floating island + platforms above
    put("ground", "floating_island", 101, G - 7)
    put("ground", "platform", 106, G - 4)
    # cliff edge, water gap with bridge
    edge("edge_right", 107, G)
    for bx in range(110, 122):
        layers["ground"][G][bx] = pf["bridge"][0][0]
        layers["front"][H - 4][bx] = pf["water_surface"][0][0]
        for y in range(H - 3, H):
            layers["front"][y][bx] = pf["water_body"][0][0]
    put("back", "bridge_post", 110, G - 1)
    put("back", "bridge_post", 121, G - 1)
    for y in range(G + 1, H - 4):
        layers["back"][y][115] = pf["waterfall"][0][0]
        layers["back"][y][116] = pf["waterfall"][0][0]
    edge("edge_left", 122, G)
    flat(125, 200, G)
    # climb wall + breakable + secret passage
    flat(136, 147, G - 6)
    for y in range(G - 3, G):
        layers["ground"][y][136] = pf["climb_wall"][0][0]
    for y in range(G - 6, G - 3):
        layers["ground"][y][136] = pf["climb_wall"][0][0] if y > G - 6 else layers["ground"][y][136]
    for y in range(G - 5, G - 3):
        layers["ground"][y][136] = pf["climb_wall"][0][0]
    edge("edge_right", 146, G - 6, G)
    flat(148, 152, G)
    fill_below(146, 148, G)
    put("ground", "breakable_wall", 152, G - 2)
    layers["ground"][G + 2][140] = pf["secret_passage"][0][0]
    put("ground", "boulder", 160, G - 2)
    put("ground", "spikes", 166, G - 1)
    put("ground", "spikes", 167, G - 1)
    put("ground", "launch_ramp", 175, G - 3); fill_below(175, 179, G + 1)
    put("ground", "slick_ground", 182, G)
    put("back", "coral_tree", 190, G - 5)

    objects = [
        {"type": "player_start", "x": 48, "y": G * T},
        {"type": "checkpoint", "x": 100 * T, "y": G * T},
        {"type": "goal", "x": 196 * T, "y": G * T},
        {"type": "spring_yellow", "x": 133 * T, "y": G * T},
    ]
    for i in range(6):
        objects.append({"type": "ring", "x": (8 + i * 2) * T, "y": (G - 2) * T})
    for i in range(5):
        objects.append({"type": "ring", "x": (43 + i * 2) * T, "y": (G - 6) * T})
    for i in range(5):
        objects.append({"type": "ring", "x": (125 + i * 2) * T, "y": (G - 2) * T})
    objects += [{"type": "enemy_snapclaw", "x": 30 * T, "y": (G - 1) * T},
                {"type": "enemy_buzzrotor", "x": 64 * T, "y": (G - 5) * T},
                {"type": "enemy_rollbug", "x": 128 * T, "y": G * T},
                {"type": "item_box", "x": 58 * T, "y": G * T, "item": "shield"},
                {"type": "item_box", "x": 145 * T, "y": (G - 6) * T, "item": "life"}]

    def tlayer(name, data, idx):
        flat_ = [(v + 1) if v >= 0 else 0 for row in data for v in row]
        return {"id": idx, "name": name, "type": "tilelayer", "width": W, "height": H, "x": 0, "y": 0,
                "opacity": 1, "visible": True, "data": flat_}

    tileset = dict(ts)
    tileset.pop("type", None); tileset.pop("version", None); tileset.pop("tiledversion", None)
    tileset.pop("physics", None); tileset.pop("prefabs", None)
    tileset["firstgid"] = 1
    tileset["image"] = "../../assets/tilesets/coral-cliffs/coral_cliffs_tileset.png"
    m = {
        "type": "map", "version": "1.10", "tiledversion": "1.10.2", "orientation": "orthogonal",
        "renderorder": "right-down", "width": W, "height": H, "tilewidth": T, "tileheight": T,
        "infinite": False, "nextlayerid": 5, "nextobjectid": len(objects) + 1,
        "layers": [tlayer("back", layers["back"], 1), tlayer("ground", layers["ground"], 2),
                   {"id": 3, "name": "objects", "type": "objectgroup", "visible": True, "opacity": 1, "x": 0, "y": 0,
                    "objects": [{"id": i + 1, "name": o["type"], "type": o["type"], "x": o["x"], "y": o["y"],
                                 "width": 0, "height": 0, "point": True, "rotation": 0, "visible": True,
                                 "properties": [{"name": k, "type": "string", "value": str(v)} for k, v in o.items()
                                                if k not in ("type", "x", "y")]}
                                for i, o in enumerate(objects)]},
                   tlayer("front", layers["front"], 4)],
        "tilesets": [tileset],
    }
    write_json(os.path.join(ROOT, "demo", "maps", "coral_cliffs_act1.json"), m)
    return layers


def render_preview(layers, x0=0, x1=W):
    sheet = Image.open(asset_path("tilesets", "coral-cliffs", "coral_cliffs_tileset.png"))
    cols = sheet.width // T
    img = Image.new("RGBA", ((x1 - x0) * T, H * T), (120, 200, 255, 255))
    bg = os.path.join(ROOT, "assets", "backgrounds", "coral-cliffs")
    if os.path.isdir(bg):
        for i in range(1, 6):
            p = os.path.join(bg, f"coral_cliffs_bg_layer{i}.png")
            if os.path.exists(p):
                L = Image.open(p).convert("RGBA")
                for ox in range(0, img.width, L.width):
                    img.alpha_composite(L, (ox, img.height - L.height)) if i < 5 else None
    for name in ("back", "ground", "front"):
        for y in range(H):
            for x in range(x0, x1):
                tid = layers[name][y][x]
                if tid >= 0:
                    t = sheet.crop(((tid % cols) * T, (tid // cols) * T, (tid % cols) * T + T, (tid // cols) * T + T))
                    img.alpha_composite(t, ((x - x0) * T, y * T))
    return img


if __name__ == "__main__":
    layers = build()
    img = render_preview(layers)
    os.makedirs(os.path.join(ROOT, "tools", "previews"), exist_ok=True)
    for k in range(0, W, 50):
        img.crop((k * T, 0, (k + 50) * T, H * T)).resize((50 * T * 2, H * T * 2), Image.NEAREST).save(
            os.path.join(ROOT, "tools", "previews", f"map_{k:03d}.png"))
