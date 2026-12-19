#!/usr/bin/env python3
"""Lay out Green Hill Act 1, Act 2 and the special stage from measured tiles."""
import json
import os

try:
    from PIL import Image, ImageDraw
except ImportError:
    Image = None
    ImageDraw = None

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MAN = json.load(open(os.path.join(ROOT, "src", "data", "manifest.json")))
FRAMES = MAN["sheets"]["ghz"]["frames"]
COLS = MAN["sheets"]["ghz"]["collision"]
PACK = os.path.join(ROOT, "reference", "sonic-pack-ia", MAN["sheets"]["ghz"]["file"])
TILE_IMG = Image.open(PACK).convert("RGBA") if Image else None

FLAT = 22
FLAT2 = 45
UP = [8, 18]             # gentle rise; the steep tiles stall Tails and Knuckles
UP_STEEP = [15, 16, 14]
DOWN = [27, 64, 48]      # descend to the right
DOWN_STEEP = [38, 36, 52]
CLIMB = 30
METAL = 29
PALM = 83
BUSH = 86
ROCK = 122
BRIDGE = 72


def left_top(i):
    for t in COLS[i]["top"]:
        if t >= 0:
            return t
    return 0


def right_top(i):
    last = 0
    for t in COLS[i]["top"]:
        if t >= 0:
            last = t
    return last


class Level:
    def __init__(self, name, act, width, height, ground):
        self.data = {
            "name": name,
            "act": act,
            "width": width,
            "height": height,
            "spawn": {"x": 70, "y": ground},
            "tiles": [],
            "rings": [],
            "monitors": [],
            "enemies": [],
            "springs": [],
            "spikes": [],
            "checkpoints": [],
            "waters": [],
            "bubbles": [],
            "loops": [],
            "boosters": [],
            "bumpers": [],
            "platforms": [],
            "breakables": [],
            "secrets": [],
            "goal": None,
            "giantRings": [],
            "boss": None,
        }
        self.ground = ground

    def blit(self, i, x, surface_left):
        t0 = left_top(i)
        y = surface_left - t0
        self.data["tiles"].append({"i": i, "x": int(round(x)), "y": int(round(y))})
        overlap = 2 if i in (FLAT, FLAT2, BRIDGE) else 1
        return FRAMES[i]["w"] - overlap, y + right_top(i)

    def flat(self, x, x1, surface, tile=FLAT):
        while x < x1 - 8:
            w, surface = self.blit(tile, x, surface)
            x += w
        return x, surface

    def slopes(self, ids, x, surface, count):
        for n in range(count):
            w, surface = self.blit(ids[n % len(ids)], x, surface)
            x += w
        return x, surface

    def cut_floor(self, x0, x1, surface, tol=10):
        kept = []
        for t in self.data["tiles"]:
            if t.get("scale"):
                kept.append(t)
                continue
            f = FRAMES[t["i"]]
            overlaps = t["x"] < x1 and t["x"] + f["w"] > x0
            if overlaps and abs(t["y"] - surface) <= tol:
                continue
            kept.append(t)
        self.data["tiles"] = kept

    def decor(self, i, x, surface):
        f = FRAMES[i]
        self.data["tiles"].append({
            "i": i,
            "x": int(x),
            "y": int(surface - f["h"] + 4),
        })

    def ring(self, x, y, rid):
        self.data["rings"].append({"id": rid, "x": int(x), "y": int(y)})

    def arc(self, x, surface, n, rid, h=52):
        for k in range(n):
            self.ring(x + k * 22, surface - h - (8 if k in (n // 2,) else 0), f"{rid}-{k}")

    def line(self, x, y, n, rid, gap=20):
        """Straight row of rings, to pull the player along a run."""
        for k in range(n):
            self.ring(x + k * gap, y, f"{rid}-{k}")

    def enemy(self, eid, kind, x, y, left, right, tier="normal"):
        self.data["enemies"].append({"id": eid, "type": kind, "x": int(x), "y": int(y), "left": int(left), "right": int(right), "tier": tier})

    def pit(self, gap0, gap1, ground, pid, spikes=True, depth=110):
        """Closed pit under a gap: floor, metal walls on both sides, a red spring out by the right wall."""
        floor = ground + depth
        self.flat(gap0, gap1, floor, FLAT2)
        for wx in (gap0 - FRAMES[METAL]["w"], gap1):
            wy = floor
            while wy > ground:
                self.blit(METAL, wx, wy)
                wy -= 22
        if spikes:
            for k, dx in enumerate(range(60, gap1 - gap0 - 70, 70)):
                self.data["spikes"].append({"id": f"{pid}-spk{k}", "x": gap0 + dx, "y": floor})
        self.data["springs"].append({"id": f"{pid}-out", "x": gap1 - 22, "y": floor, "dir": "up", "power": "red"})

    def bridge(self, x, ground, span, pid, spikes=True):
        """Bridge over a pit. The pit floor has spikes (or not) and a red spring back up."""
        gap0, gap1 = x, x + span
        self.pit(gap0, gap1, ground, pid, spikes)
        if not spikes:
            self.line(gap0 + 30, ground + 84, max(3, span // 40), f"{pid}-pit", 26)
        bx = gap0
        while bx < gap1:
            w, _ = self.blit(BRIDGE, bx, ground)
            bx += w
        return gap1

    def loop(self, x, ground, lid, secret=None):
        """Booster run-up into a loop, with a catch basin under it. Returns x after the loop."""
        self.data["boosters"].append({"id": f"{lid}-boost", "x": x - 90, "y": ground, "dir": 1, "speed": 420})
        r = 54
        cx = x + r - 14
        self.data["loops"].append({
            "id": lid, "cx": cx, "groundY": ground, "r": r, "minSpeed": 250, "fallSpeed": 135,
        })
        ring_h = FRAMES[0]["h"] * 2
        ring_w = FRAMES[0]["w"] * 2
        self.data["tiles"].append({
            "i": 0, "x": int(cx - ring_w / 2), "y": int((ground - r) - ring_h / 2), "scale": 2,
        })
        self.flat(cx - r - 30, cx + r + 80, ground + 120, FLAT2)
        self.data["springs"].append({"id": f"{lid}-basin", "x": cx + 24, "y": ground + 120, "dir": "up", "power": "red"})
        if secret:
            self.data["secrets"].append({"id": secret, "x": cx - 20, "y": ground + 80, "w": 40, "h": 40})
        self.ring(cx, ground + 80, f"{lid}-basin-r")
        return cx + r - 4

    def sky_steps(self, x, ground, pid, heights=(70, 110, 150), gap=130):
        """Optional high route: a staircase of platforms with rings on each step."""
        for k, h in enumerate(heights):
            px = x + k * gap
            self.data["platforms"].append({"id": f"{pid}-{k}", "x": px, "y": ground - h, "w": 74, "h": 16, "kind": "still"})
            self.line(px + 10, ground - h - 24, 3, f"{pid}-r{k}", 20)
        return x + len(heights) * gap

    def climb_wall(self, x, ground, pid, rows=5, clearance=80):
        """Knuckles-only bonus: a violet column hanging above the path, with a ledge and a monitor on top.

        The column starts `clearance` px above the ground, so everyone else runs under it.
        Knuckles reaches it by gliding into it.
        """
        wy = ground - clearance
        for _ in range(rows):
            self.blit(CLIMB, x, wy)
            wy -= 22
        top = ground - clearance - (rows - 1) * 22 - 22
        self.data["platforms"].append({"id": f"{pid}-ledge", "x": x - 70, "y": top, "w": 74, "h": 16, "kind": "still"})
        self.data["monitors"].append({"id": f"{pid}-mon", "x": x - 34, "y": top, "type": "rings10"})
        self.line(x - 64, top - 24, 3, f"{pid}-r", 20)


    # ---------- pieces for the harder acts (4 to 6) ----------

    def spike_row(self, x, surface, n, pid, gap=26):
        """Spikes on the running path: jump over them."""
        for k in range(n):
            self.data["spikes"].append({"id": f"{pid}-{k}", "x": int(x + k * gap), "y": int(surface)})

    def platform_pit(self, x, ground, span, pid, kinds, spikes=True, rings=True, chopper=False):
        """Closed spike pit crossed on platforms. `kinds` lists one platform kind per hop."""
        gap0, gap1 = x, x + span
        self.pit(gap0, gap1, ground, pid, spikes)
        step = span / (len(kinds) + 1)
        for k, kind in enumerate(kinds):
            px = gap0 + step * (k + 1) - 37
            p = {"id": f"{pid}-p{k}", "x": int(px), "y": int(ground - 12 - (k % 2) * 22), "w": 74, "h": 16, "kind": kind}
            if kind == "move":
                p.update({"axis": "y" if k % 2 else "x", "amp": 26, "period": 2.4 + 0.3 * (k % 3)})
            self.data["platforms"].append(p)
            if rings:
                self.line(px + 14, p["y"] - 24, 3, f"{pid}-r{k}", 20)
        if chopper:
            for k in range(len(kinds)):
                cx = gap0 + step * (k + 1.5)
                if cx < gap1 - 30:
                    self.enemy(f"{pid}-chop{k}", "chopper", cx, ground + 60, cx - 10, cx + 10)
        return gap1

    def water_pit(self, x, ground, span, pid, depth=150):
        """A flooded pit: swim across (watch the air!), bubbles to breathe, a red spring out."""
        gap0, gap1 = x, x + span
        self.pit(gap0, gap1, ground, pid, spikes=False, depth=depth)
        self.data["waters"].append({"x": int(gap0), "y": int(ground + 16), "w": int(span), "h": int(depth - 16)})
        for k, dx in enumerate(range(90, span - 60, 180)):
            self.data["bubbles"].append({"id": f"{pid}-bub{k}", "x": int(gap0 + dx), "y": int(ground + depth - 6)})
        for k, dx in enumerate(range(70, span - 40, 140)):
            self.enemy(f"{pid}-chop{k}", "chopper", gap0 + dx, ground + 70, gap0 + dx - 10, gap0 + dx + 10)
        self.line(gap0 + 40, ground + depth - 40, max(3, span // 50), f"{pid}-r", 40)
        # Stepping stones for those who keep dry.
        for k, dx in enumerate(range(60, span - 60, 150)):
            self.data["platforms"].append({"id": f"{pid}-p{k}", "x": int(gap0 + dx), "y": int(ground - 8), "w": 64, "h": 16, "kind": "fragile" if k % 2 else "move", "axis": "y", "amp": 18, "period": 2.6})
        return gap1

    def hill(self, x, s, up, top_len, down):
        """Up, a flat top, down. Returns where the top starts and its surface, then the end."""
        x, s = self.slopes(UP, x, s, up)
        top, top_surface = x, s
        x, s = self.flat(x, x + top_len, s)
        x, s = self.slopes(DOWN, x, s, down)
        return top, top_surface, x, s

    def gauntlet(self, x, s, length, pid, kinds, tier="normal"):
        """A flat stretch patrolled by several robots in a row."""
        x0 = x
        x, s = self.flat(x, x + length, s)
        n = len(kinds)
        seg = length / n
        for k, kind in enumerate(kinds):
            ex = x0 + seg * (k + 0.5)
            ey = s - 70 if kind == "buzz" else s
            self.enemy(f"{pid}-{k}", kind, ex, ey, ex - seg * 0.4, ex + seg * 0.4, tier)
        return x, s

def build_act1():
    """Act 1 — Facile : collines douces, beaucoup d'anneaux, quelques Motobugs, aucun piège punitif."""
    L = Level("Green Hill", 1, 3600, 560, 380)
    S = 380
    x = 0
    # Intro launchpad + early rolling hills.
    x, s = L.flat(0, 220, S)
    L.decor(PALM, 70, S)
    L.decor(BUSH, 150, S)
    L.arc(110, S, 4, "a1r0", 46)
    # First gentle hill.
    x, s = L.slopes(UP, x, s, 4)
    hill1_x = x
    x, s = L.flat(x, x + 220, s)
    L.decor(PALM, hill1_x + 40, s)
    L.data["monitors"].append({"id": "a1m-rings", "x": hill1_x + 110, "y": s, "type": "rings10"})
    L.arc(hill1_x + 60, s, 5, "a1r1", 54)
    # Sunny meadow valley with 1 slow Motobug.
    x, s = L.slopes(DOWN, x, s, 3)
    val_x = x
    x, s = L.flat(x, x + 260, s)
    L.decor(BUSH, val_x + 50, s)
    L.decor(PALM, val_x + 180, s)
    L.data["enemies"].append({"id": "a1e-moto1", "type": "motobug", "x": val_x + 140, "y": s, "left": val_x + 40, "right": val_x + 230, "tier": "normal"})
    # Second hill with high bonus platform (great for Tails / Knuckles / Team Launch!).
    x, s = L.slopes(UP, x, s, 5)
    ridge_x = x
    x, s = L.flat(x, x + 280, s)
    L.decor(PALM, ridge_x + 180, s)
    L.arc(ridge_x + 40, s, 5, "a1r2", 46)
    L.data["platforms"].append({"id": "a1p-intro", "x": ridge_x + 80, "y": s - 74, "w": 84, "h": 16, "kind": "still"})
    L.data["monitors"].append({"id": "a1m-shield", "x": ridge_x + 120, "y": s - 74, "type": "shield"})
    L.arc(ridge_x + 88, s - 74, 3, "a1r-hi", 34)
    L.data["monitors"].append({"id": "a1m-speed", "x": x - 70, "y": s, "type": "speed"})
    # Descent into a fun booster + loop!
    x, s = L.slopes(DOWN, x, s, 6)
    x, s = L.flat(x, x + 220, s)
    L.data["checkpoints"].append({"id": "a1c1", "x": x - 160, "y": s, "tier": "all"})
    L.data["boosters"].append({"id": "a1boost", "x": x - 90, "y": s, "dir": 1, "speed": 420})
    r = 54
    ground = s
    cx = x + r - 14
    L.data["loops"].append({
        "id": "a1-loop", "cx": cx, "groundY": ground, "r": r, "minSpeed": 250, "fallSpeed": 135,
    })
    ring_h = FRAMES[0]["h"] * 2
    ring_w = FRAMES[0]["w"] * 2
    L.data["tiles"].append({
        "i": 0, "x": int(cx - ring_w / 2), "y": int((ground - r) - ring_h / 2), "scale": 2,
    })
    L.flat(cx - r - 30, cx + r + 80, ground + 120, FLAT2)
    L.data["springs"].append({"id": "a1s-basin", "x": cx + 24, "y": ground + 120, "dir": "up", "power": "red"})
    L.data["secrets"].append({"id": "ghz1-loop", "x": cx - 20, "y": ground + 80, "w": 40, "h": 40})
    L.ring(cx, ground + 80, "a1r-basin")
    # Exit stretch with spring jump & playful Motobugs.
    x = cx + r - 4
    x, s = L.flat(x, x + 280, ground)
    L.data["springs"].append({"id": "a1s1", "x": x - 180, "y": ground, "dir": "up", "power": "yellow"})
    L.arc(x - 160, ground, 5, "a1r3", 96)
    L.data["enemies"].append({"id": "a1e-moto2", "type": "motobug", "x": x - 60, "y": ground, "left": x - 140, "right": x + 60, "tier": "normal"})
    # Meadow run: long ring line, bridge over a safe ring pit (no spikes in Act 1).
    x, s = L.flat(x, x + 320, s)
    L.line(x - 300, s - 30, 10, "a1r-run", 26)
    L.decor(BUSH, x - 240, s)
    L.decor(PALM, x - 120, s)
    x = L.bridge(x, s, 200, "a1b1", spikes=False)
    x, s = L.flat(x, x + 260, s)
    # Keep robots well clear of checkpoints: a respawn must not land on a patrol.
    L.data["checkpoints"].append({"id": "a1c2", "x": x - 240, "y": s, "tier": "all"})
    L.enemy("a1e-moto4", "motobug", x - 60, s, x - 110, x - 10)
    # Rolling hills with an optional sky staircase.
    x, s = L.slopes(UP, x, s, 4)
    h3 = x
    x, s = L.flat(x, x + 460, s)
    L.sky_steps(h3 + 30, s, "a1sky")
    L.data["monitors"].append({"id": "a1m-shield2", "x": h3 + 300, "y": s - 150, "type": "shield"})
    L.arc(h3 + 60, s, 5, "a1r4", 48)
    L.decor(PALM, h3 + 400, s)
    x, s = L.slopes(DOWN, x, s, 4)
    # Second booster + loop.
    x, s = L.flat(x, x + 240, s)
    L.line(x - 220, s - 20, 6, "a1r-boost2", 24)
    x = L.loop(x, s, "a1-loop2")
    x, s = L.flat(x, x + 300, s)
    L.enemy("a1e-moto5", "motobug", x - 120, s, x - 220, x - 30)
    L.data["springs"].append({"id": "a1s2", "x": x - 260, "y": s, "dir": "up", "power": "yellow"})
    L.arc(x - 240, s, 5, "a1r5", 100)
    # Final rolling hill into the Act 1 goal.
    x, s = L.slopes(UP, x, s, 4)
    x, s = L.flat(x, x + 240, s)
    L.decor(PALM, x - 180, s)
    L.arc(x - 200, s, 6, "a1r-end", 50)
    L.data["monitors"].append({"id": "a1m-rings2", "x": x - 100, "y": s, "type": "rings10"})
    x, s = L.slopes(DOWN, x, s, 4)
    x, s = L.flat(x, x + 300, s)
    L.data["enemies"].append({"id": "a1e-moto3", "type": "motobug", "x": x - 200, "y": s, "left": x - 260, "right": x - 120, "tier": "normal"})
    L.data["goal"] = {"x": x - 60, "y": s}
    L.decor(ROCK, x - 20, s)
    L.data["width"] = int(x + 80)
    L.data["spawn"]["y"] = 380
    return L.data


def build_act2():
    """Act 2 — Intermédiaire : collines plus hautes, plateformes mobiles, crabes, abeilles et passage secret."""
    L = Level("Green Hill", 2, 4600, 560, 380)
    S = 380
    x, s = L.flat(0, 220, S)
    L.decor(PALM, 90, S)
    L.arc(120, S, 4, "a2r0", 48)
    # Rising hills with Motobug + Crab.
    x, s = L.slopes(UP, x, s, 5)
    h1x = x
    x, s = L.flat(x, x + 260, s)
    L.decor(PALM, h1x + 60, s)
    L.data["monitors"].append({"id": "a2m-rings", "x": h1x + 50, "y": s, "type": "rings10"})
    L.data["enemies"].append({"id": "a2e-moto1", "type": "motobug", "x": h1x + 170, "y": s, "left": h1x + 90, "right": h1x + 240, "tier": "normal"})
    x, s = L.slopes(DOWN, x, s, 4)
    # Bridge over lower spike route.
    ground = s
    x, s = L.flat(x, x + 100, ground)
    gap0 = x
    gap1 = gap0 + 220
    L.pit(gap0, gap1, ground, "a2b1", spikes=False)
    L.data["spikes"].append({"id": "a2spk1", "x": gap0 + 80, "y": ground + 110})
    L.data["spikes"].append({"id": "a2spk2", "x": gap0 + 150, "y": ground + 110})
    bx = gap0
    while bx < gap1:
        w, _ = L.blit(BRIDGE, bx, ground)
        bx += w
    L.data["enemies"].append({"id": "a2e-buzz1", "type": "buzz", "x": gap0 + 90, "y": ground - 68, "left": gap0, "right": gap1, "tier": "normal"})
    x = gap1
    x, s = L.flat(x, x + 160, ground)
    L.data["checkpoints"].append({"id": "a2c1", "x": x - 80, "y": ground, "tier": "all"})
    # Sky platforms + Knuckles breakable rock section!
    air_x0 = x
    x, s = L.flat(x, x + 680, ground)
    L.data["platforms"].append({"id": "a2p-1", "x": air_x0 + 40, "y": ground - 110, "w": 74, "h": 16, "kind": "still"})
    L.data["platforms"].append({"id": "a2p-2", "x": air_x0 + 190, "y": ground - 150, "w": 74, "h": 16, "kind": "fragile"})
    L.data["platforms"].append({"id": "a2p-3", "x": air_x0 + 350, "y": ground - 135, "w": 88, "h": 16, "kind": "move", "axis": "x", "amp": 48, "period": 3.0})
    L.data["monitors"].append({"id": "a2m-shield", "x": air_x0 + 215, "y": ground - 150, "type": "shield"})
    L.arc(air_x0 + 50, ground - 110, 4, "a2r-air1", 36)
    L.data["secrets"].append({"id": "ghz1-sky", "x": air_x0 + 190, "y": ground - 170, "w": 80, "h": 30})
    L.data["springs"].append({"id": "a2s-red", "x": air_x0 + 18, "y": ground, "dir": "up", "power": "red"})
    L.data["enemies"].append({"id": "a2e-crab1", "type": "crab", "x": air_x0 + 280, "y": ground, "left": air_x0 + 160, "right": air_x0 + 480, "tier": "normal"})
    L.data["monitors"].append({"id": "a2m-speed", "x": air_x0 + 540, "y": ground, "type": "speed"})
    # Second spike bridge, guarded by a Buzz Bomber.
    x = L.bridge(x, ground, 280, "a2b2")
    L.enemy("a2e-buzz3", "buzz", x - 160, ground - 70, x - 280, x - 20)
    L.line(x - 260, ground - 28, 10, "a2r-br2", 24)
    x, s = L.flat(x, x + 200, ground)
    L.data["checkpoints"].append({"id": "a2c2", "x": x - 120, "y": s, "tier": "all"})
    # Knuckles bonus wall, then rolling hills with Motobugs.
    x, s = L.flat(x, x + 260, s)
    L.climb_wall(x - 60, s, "a2wall")
    x, s = L.slopes(UP, x, s, 4)
    h4 = x
    x, s = L.flat(x, x + 300, s)
    L.enemy("a2e-moto2", "motobug", h4 + 120, s, h4 + 40, h4 + 260)
    L.arc(h4 + 30, s, 6, "a2r3", 50)
    x, s = L.slopes(DOWN, x, s, 4)
    # Moving platforms over a spike pit (the bridge is gone here).
    x, s = L.flat(x, x + 120, s)
    pit0 = x
    pit1 = pit0 + 360
    L.pit(pit0, pit1, s, "a2pit")
    L.data["platforms"].append({"id": "a2p-4", "x": pit0 + 40, "y": s - 10, "w": 74, "h": 16, "kind": "move", "axis": "y", "amp": 30, "period": 2.4})
    L.data["platforms"].append({"id": "a2p-5", "x": pit0 + 150, "y": s - 30, "w": 74, "h": 16, "kind": "fragile"})
    L.data["platforms"].append({"id": "a2p-6", "x": pit0 + 260, "y": s - 10, "w": 74, "h": 16, "kind": "move", "axis": "x", "amp": 30, "period": 2.8})
    L.line(pit0 + 50, s - 50, 14, "a2r-pit", 22)
    x = pit1
    x, s = L.flat(x, x + 240, s)
    L.data["bumpers"].append({"id": "a2bump2", "x": x - 160, "y": s - 52})
    L.data["bumpers"].append({"id": "a2bump3", "x": x - 90, "y": s - 80})
    L.enemy("a2e-crab3", "crab", x - 60, s, x - 140, x - 10)
    L.data["monitors"].append({"id": "a2m-rings2", "x": x - 200, "y": s, "type": "rings10"})
    # Final hills + bumper + Buzz Bomber into Act 2 goal.
    x, s = L.slopes(UP, x, s, 5)
    x, s = L.flat(x, x + 260, s)
    L.data["enemies"].append({"id": "a2e-crab2", "type": "crab", "x": x - 140, "y": s, "left": x - 220, "right": x - 40, "tier": "normal"})
    L.arc(x - 200, s, 5, "a2r2", 52)
    x, s = L.slopes(DOWN, x, s, 5)
    x, s = L.flat(x, x + 340, s)
    L.data["bumpers"].append({"id": "a2bump", "x": x - 240, "y": s - 48})
    L.data["enemies"].append({"id": "a2e-buzz2", "type": "buzz", "x": x - 160, "y": s - 78, "left": x - 260, "right": x - 80, "tier": "normal"})
    L.data["goal"] = {"x": x - 50, "y": s}
    L.decor(PALM, x - 110, s)
    L.data["width"] = int(x + 80)
    L.data["spawn"]["y"] = 380
    return L.data


def build_act3():
    """Act 3 — Final : parcours intense avec relief, ennemis variés et Dr. Eggman à la fin !"""
    L = Level("Green Hill", 3, 3600, 520, 360)
    S = 360
    x, s = L.flat(0, 240, S)
    L.decor(PALM, 100, S)
    L.arc(130, S, 4, "a3r0", 48)
    # First hill.
    x, s = L.slopes(UP, x, s, 4)
    h1x = x
    x, s = L.flat(x, x + 280, s)
    L.decor(PALM, h1x + 80, s)
    L.data["monitors"].append({"id": "a3m-rings", "x": h1x + 60, "y": s, "type": "rings10"})
    L.data["enemies"].append({"id": "a3e1", "type": "motobug", "x": h1x + 170, "y": s, "left": h1x + 90, "right": h1x + 250, "tier": "normal"})
    x, s = L.slopes(DOWN, x, s, 4)
    # Valley + second higher hill with Crab & Fire Shield.
    x, s = L.flat(x, x + 180, s)
    L.arc(x - 140, s, 5, "a3r1", 56)
    x, s = L.slopes(UP, x, s, 5)
    h2x = x
    x, s = L.flat(x, x + 300, s)
    L.decor(PALM, h2x + 140, s)
    L.data["enemies"].append({"id": "a3e2", "type": "crab", "x": h2x + 100, "y": s, "left": h2x + 30, "right": h2x + 240, "tier": "normal"})
    L.data["monitors"].append({"id": "a3m-fire", "x": h2x + 230, "y": s, "type": "fire"})
    L.data["platforms"].append({"id": "a3p-1", "x": h2x + 70, "y": s - 78, "w": 84, "h": 16, "kind": "move", "axis": "x", "amp": 42, "period": 2.6})
    L.arc(h2x + 82, s - 78, 3, "a3r-hi", 34)
    x, s = L.slopes(DOWN, x, s, 5)
    # Booster + loop, then a spike bridge with a turret on the far side.
    x, s = L.flat(x, x + 260, s)
    L.line(x - 240, s - 22, 7, "a3r-boost", 24)
    x = L.loop(x, s, "a3-loop")
    x, s = L.flat(x, x + 160, s)
    L.data["checkpoints"].append({"id": "a3c0", "x": x - 100, "y": s, "tier": "all"})
    x = L.bridge(x, s, 280, "a3b1")
    L.enemy("a3e5", "buzz", x - 150, s - 72, x - 280, x - 20)
    L.line(x - 260, s - 30, 10, "a3r-br", 24)
    x, s = L.flat(x, x + 300, s)
    L.enemy("a3e6", "turret", x - 120, s, x - 200, x - 40)
    L.enemy("a3e7", "motobug", x - 240, s, x - 290, x - 160)
    # Higher hill with an optional sky route.
    x, s = L.slopes(UP, x, s, 5)
    h3 = x
    x, s = L.flat(x, x + 480, s)
    L.sky_steps(h3 + 40, s, "a3sky", heights=(80, 120, 160))
    L.data["monitors"].append({"id": "a3m-shield", "x": h3 + 330, "y": s - 160, "type": "shield"})
    L.enemy("a3e8", "crab", h3 + 200, s, h3 + 80, h3 + 440)
    L.arc(h3 + 80, s, 5, "a3r2", 50)
    x, s = L.slopes(DOWN, x, s, 5)
    # Run-up with Buzz Bomber, Turret, Checkpoint & final ring supply before Dr. Eggman!
    x, s = L.flat(x, x + 360, S)
    L.data["enemies"].append({"id": "a3e3", "type": "buzz", "x": x - 240, "y": S - 72, "left": x - 320, "right": x - 120, "tier": "normal"})
    L.data["enemies"].append({"id": "a3e4", "type": "turret", "x": x - 160, "y": S, "left": x - 240, "right": x - 80, "tier": "normal"})
    L.data["checkpoints"].append({"id": "a3c1", "x": x + 40, "y": S, "tier": "all"})
    L.data["monitors"].append({"id": "a3m-rings2", "x": x - 30, "y": S, "type": "rings10"})
    # Dr. Eggman Boss Arena at the end! (Open entrance on the left; locked dynamically once inside.)
    arena0 = int(x + 100)
    arena1 = arena0 + 760
    x, s = L.flat(x, arena1 + 80, S)
    wy = S
    for _ in range(8):
        L.blit(METAL, arena1, wy)
        wy -= 22
    L.arc(arena0 + 120, S, 6, "a3r-boss", 48)
    L.data["boss"] = {
        "id": "egg-mobile",
        "x": arena0 + 360,
        "y": S - 90,
        "left": arena0 + 50,
        "right": arena1 - 50,
        "floor": S,
        "hp": 5,
    }
    L.data["goal"] = {"x": arena1 - 30, "y": S, "afterBoss": True}
    L.data["width"] = arena1 + 160
    L.data["cameraLock"] = {"x": arena0 - 20, "y": 110, "w": arena1 - arena0 + 80, "h": 380, "trigger": arena0 + 30}
    return L.data


def build_act4():
    """Act 4 — Difficile : plus long, fosses à pics, piscine (attention à l'air), plateformes qui tombent."""
    L = Level("Green Hill", 4, 7000, 600, 380)
    S = 380
    x, s = L.flat(0, 220, S)
    L.decor(PALM, 90, S)
    L.arc(110, S, 4, "a4r0", 48)
    top, ts, x, s = L.hill(x, s, 4, 260, 4)
    L.enemy("a4e-moto1", "motobug", top + 150, ts, top + 60, top + 240)
    L.data["monitors"].append({"id": "a4m-rings", "x": top + 40, "y": ts, "type": "rings10"})
    x, s = L.flat(x, x + 200, s)
    L.spike_row(x - 120, s, 2, "a4spk0")
    x = L.platform_pit(x, s, 300, "a4pit1", ["still", "move"])
    x, s = L.gauntlet(x, s, 360, "a4g1", ["crab", "buzz", "motobug"])
    L.data["checkpoints"].append({"id": "a4c1", "x": x - 40, "y": s, "tier": "all"})
    x, s = L.flat(x, x + 120, s)
    # Swimming pool with Choppers jumping out.
    x = L.water_pit(x, s, 480, "a4pool")
    x, s = L.flat(x, x + 220, s)
    L.enemy("a4e-tur1", "turret", x - 80, s, x - 120, x - 40)
    L.spike_row(x - 180, s, 2, "a4spk1")
    top, ts, x, s = L.hill(x, s, 5, 420, 5)
    L.sky_steps(top + 30, ts, "a4sky", heights=(80, 120, 160))
    L.data["monitors"].append({"id": "a4m-shield", "x": top + 330, "y": ts - 160, "type": "shield"})
    L.enemy("a4e-crab2", "crab", top + 220, ts, top + 100, top + 400)
    x, s = L.flat(x, x + 240, s)
    L.line(x - 220, s - 20, 6, "a4r-boost", 24)
    x = L.loop(x, s, "a4-loop")
    x, s = L.flat(x, x + 260, s)
    L.data["checkpoints"].append({"id": "a4c2", "x": x - 200, "y": s, "tier": "all"})
    L.enemy("a4e-buzz2", "buzz", x - 60, s - 70, x - 160, x + 40)
    x = L.bridge(x, s, 300, "a4b1")
    L.enemy("a4e-buzz3", "buzz", x - 150, s - 72, x - 290, x - 20)
    x, s = L.gauntlet(x, s, 420, "a4g2", ["motobug", "turret", "crab", "buzz"])
    L.climb_wall(x - 80, s, "a4wall")
    x, s = L.flat(x, x + 160, s)
    x = L.platform_pit(x, s, 420, "a4pit2", ["move", "fragile", "move"])
    x, s = L.flat(x, x + 200, s)
    L.data["checkpoints"].append({"id": "a4c3", "x": x - 120, "y": s, "tier": "normal"})
    L.data["bumpers"].append({"id": "a4bump1", "x": x - 60, "y": s - 60})
    top, ts, x, s = L.hill(x, s, 4, 300, 4)
    L.enemy("a4e-crab3", "crab", top + 150, ts, top + 40, top + 280, "hard")
    L.arc(top + 40, ts, 5, "a4r3", 50)
    x, s = L.flat(x, x + 160, s)
    L.spike_row(x - 100, s, 3, "a4spk2")
    x = L.water_pit(x, s, 360, "a4pool2")
    x, s = L.gauntlet(x, s, 400, "a4g3", ["buzz", "motobug", "turret"])
    x, s = L.flat(x, x + 300, s)
    L.data["monitors"].append({"id": "a4m-rings2", "x": x - 220, "y": s, "type": "rings10"})
    L.data["goal"] = {"x": x - 60, "y": s}
    L.decor(ROCK, x - 20, s)
    L.data["width"] = int(x + 80)
    return L.data


def build_act5():
    """Act 5 — Très difficile : encore plus long, moins d'anneaux, plateformes fragiles en chaîne, robots en rang."""
    L = Level("Green Hill", 5, 8600, 620, 380)
    S = 380
    x, s = L.flat(0, 200, S)
    L.decor(PALM, 80, S)
    L.line(100, S - 30, 4, "a5r0", 22)
    x, s = L.gauntlet(x, s, 300, "a5g0", ["motobug", "crab"])
    x = L.platform_pit(x, s, 360, "a5pit1", ["fragile", "move", "fragile"], chopper=True)
    top, ts, x, s = L.hill(x, s, 5, 300, 5)
    L.enemy("a5e-tur1", "turret", top + 150, ts, top + 100, top + 200)
    L.spike_row(top + 40, ts, 2, "a5spk0")
    x, s = L.flat(x, x + 140, s)
    L.data["checkpoints"].append({"id": "a5c1", "x": x - 80, "y": s, "tier": "all"})
    x = L.bridge(x, s, 340, "a5b1")
    L.enemy("a5e-chop1", "chopper", x - 240, s + 50, x - 250, x - 230)
    L.enemy("a5e-chop2", "chopper", x - 100, s + 50, x - 110, x - 90)
    L.enemy("a5e-buzz1", "buzz", x - 170, s - 72, x - 320, x - 20)
    x, s = L.gauntlet(x, s, 480, "a5g1", ["crab", "buzz", "turret", "motobug"])
    x, s = L.flat(x, x + 140, s)
    L.spike_row(x - 110, s, 3, "a5spk1")
    x = L.water_pit(x, s, 600, "a5pool", depth=160)
    x, s = L.flat(x, x + 200, s)
    L.data["checkpoints"].append({"id": "a5c2", "x": x - 120, "y": s, "tier": "normal"})
    top, ts, x, s = L.hill(x, s, 5, 460, 5)
    L.sky_steps(top + 30, ts, "a5sky", heights=(90, 130, 170))
    L.data["monitors"].append({"id": "a5m-shield", "x": top + 330, "y": ts - 170, "type": "shield"})
    L.enemy("a5e-crab2", "crab", top + 160, ts, top + 60, top + 260)
    L.enemy("a5e-crab3", "crab", top + 360, ts, top + 280, top + 440, "hard")
    x, s = L.flat(x, x + 240, s)
    L.line(x - 220, s - 20, 5, "a5r-boost", 26)
    x = L.loop(x, s, "a5-loop")
    x, s = L.gauntlet(x, s, 360, "a5g2", ["buzz", "buzz", "motobug"])
    x = L.platform_pit(x, s, 480, "a5pit2", ["fragile", "fragile", "move", "fragile"], rings=False, chopper=True)
    x, s = L.flat(x, x + 200, s)
    L.data["checkpoints"].append({"id": "a5c3", "x": x - 120, "y": s, "tier": "all"})
    L.data["bumpers"].append({"id": "a5bump1", "x": x - 40, "y": s - 56})
    L.data["bumpers"].append({"id": "a5bump2", "x": x + 40, "y": s - 86})
    x, s = L.flat(x, x + 120, s)
    L.climb_wall(x - 40, s, "a5wall", rows=6)
    x, s = L.gauntlet(x, s, 520, "a5g3", ["turret", "crab", "motobug", "turret", "buzz"], "hard")
    x = L.bridge(x, s, 380, "a5b2")
    L.enemy("a5e-buzz4", "buzz", x - 200, s - 70, x - 360, x - 20)
    x, s = L.flat(x, x + 120, s)
    L.spike_row(x - 90, s, 2, "a5spk2")
    top, ts, x, s = L.hill(x, s, 4, 280, 4)
    L.enemy("a5e-moto5", "motobug", top + 140, ts, top + 40, top + 260)
    L.data["monitors"].append({"id": "a5m-rings", "x": top + 40, "y": ts, "type": "rings10"})
    x = L.platform_pit(x, s, 400, "a5pit3", ["move", "fragile", "move"], chopper=True)
    x, s = L.gauntlet(x, s, 420, "a5g4", ["crab", "buzz", "turret"])
    x, s = L.flat(x, x + 280, s)
    L.data["goal"] = {"x": x - 60, "y": s}
    L.decor(ROCK, x - 20, s)
    L.data["width"] = int(x + 80)
    return L.data


def build_act6():
    """Act 6 — Extrême : le plus long, tous les pièges à la suite, puis Dr. Eggman, plus rapide et plus résistant."""
    L = Level("Green Hill", 6, 10400, 620, 380)
    S = 380
    x, s = L.flat(0, 200, S)
    L.decor(PALM, 80, S)
    L.line(100, S - 30, 3, "a6r0", 22)
    x, s = L.gauntlet(x, s, 340, "a6g0", ["crab", "buzz", "motobug"])
    x = L.platform_pit(x, s, 420, "a6pit1", ["fragile", "fragile", "fragile"], chopper=True)
    x, s = L.flat(x, x + 140, s)
    L.spike_row(x - 110, s, 3, "a6spk0")
    top, ts, x, s = L.hill(x, s, 5, 340, 5)
    L.enemy("a6e-tur1", "turret", top + 100, ts, top + 60, top + 140)
    L.enemy("a6e-tur2", "turret", top + 260, ts, top + 220, top + 300, "hard")
    x, s = L.flat(x, x + 160, s)
    L.data["checkpoints"].append({"id": "a6c1", "x": x - 100, "y": s, "tier": "all"})
    x = L.water_pit(x, s, 660, "a6pool", depth=170)
    x, s = L.gauntlet(x, s, 520, "a6g1", ["buzz", "crab", "turret", "buzz", "motobug"])
    x = L.bridge(x, s, 400, "a6b1")
    for k, dx in enumerate((300, 200, 100)):
        L.enemy(f"a6e-chop{k}", "chopper", x - dx, s + 50, x - dx - 10, x - dx + 10)
    L.enemy("a6e-buzz1", "buzz", x - 200, s - 70, x - 380, x - 20)
    x, s = L.flat(x, x + 160, s)
    L.spike_row(x - 120, s, 2, "a6spk1")
    top, ts, x, s = L.hill(x, s, 5, 480, 5)
    L.sky_steps(top + 30, ts, "a6sky", heights=(90, 130, 170))
    L.data["monitors"].append({"id": "a6m-shield", "x": top + 330, "y": ts - 170, "type": "shield"})
    L.enemy("a6e-crab2", "crab", top + 120, ts, top + 40, top + 220)
    L.enemy("a6e-crab3", "crab", top + 360, ts, top + 260, top + 460)
    x, s = L.flat(x, x + 200, s)
    L.data["checkpoints"].append({"id": "a6c2", "x": x - 120, "y": s, "tier": "normal"})
    x = L.platform_pit(x, s, 560, "a6pit2", ["move", "fragile", "move", "fragile"], rings=False, chopper=True)
    x, s = L.gauntlet(x, s, 560, "a6g2", ["turret", "buzz", "crab", "buzz", "turret"], "hard")
    x, s = L.flat(x, x + 240, s)
    L.line(x - 220, s - 20, 4, "a6r-boost", 30)
    x = L.loop(x, s, "a6-loop")
    x, s = L.flat(x, x + 200, s)
    L.data["checkpoints"].append({"id": "a6c3", "x": x - 120, "y": s, "tier": "all"})
    L.data["bumpers"].append({"id": "a6bump1", "x": x - 40, "y": s - 60})
    x = L.water_pit(x, s, 520, "a6pool2", depth=160)
    x, s = L.flat(x, x + 120, s)
    L.spike_row(x - 90, s, 3, "a6spk2")
    x, s = L.gauntlet(x, s, 480, "a6g3", ["motobug", "crab", "buzz", "turret"])
    x = L.platform_pit(x, s, 480, "a6pit3", ["fragile", "move", "fragile", "move"], chopper=True)
    top, ts, x, s = L.hill(x, s, 4, 320, 4)
    L.climb_wall(top + 200, ts, "a6wall", rows=6)
    L.enemy("a6e-moto5", "motobug", top + 80, ts, top + 20, top + 160, "hard")
    x = L.bridge(x, s, 360, "a6b2")
    L.enemy("a6e-buzz5", "buzz", x - 180, s - 70, x - 340, x - 20)
    x, s = L.gauntlet(x, s, 460, "a6g4", ["crab", "turret", "buzz", "motobug"])
    # Last checkpoint and ring supply before the boss.
    x, s = L.flat(x, x + 300, s)
    L.data["checkpoints"].append({"id": "a6c4", "x": x - 40, "y": s, "tier": "all"})
    L.data["monitors"].append({"id": "a6m-rings", "x": x - 120, "y": s, "type": "rings10"})
    L.data["monitors"].append({"id": "a6m-shield2", "x": x - 200, "y": s, "type": "shield"})
    # Dr. Eggman again: faster swings, more hits to take.
    arena0 = int(x + 100)
    arena1 = arena0 + 760
    x, s = L.flat(x, arena1 + 80, s)
    wy = s
    for _ in range(8):
        L.blit(METAL, arena1, wy)
        wy -= 22
    L.arc(arena0 + 120, s, 4, "a6r-boss", 48)
    L.data["boss"] = {
        "id": "egg-mobile-2",
        "x": arena0 + 360,
        "y": s - 90,
        "left": arena0 + 50,
        "right": arena1 - 50,
        "floor": s,
        "hp": 8,
        "speed": 1.6,
    }
    L.data["goal"] = {"x": arena1 - 30, "y": s, "afterBoss": True}
    L.data["width"] = arena1 + 160
    L.data["cameraLock"] = {"x": arena0 - 20, "y": s - 250, "w": arena1 - arena0 + 80, "h": 380, "trigger": arena0 + 30}
    return L.data

def build_special():
    L = Level("Special Stage", 0, 2400, 420, 300)
    S = 300
    x, s = L.flat(0, 180, S)
    # floating pads
    pads = [(220, 300), (380, 250), (540, 280), (700, 220), (860, 260), (1040, 240), (1220, 300), (1400, 230), (1580, 270), (1760, 300)]
    for i, (px, py) in enumerate(pads):
        L.data["platforms"].append({"id": f"sp{i}", "x": px, "y": py, "w": 64, "h": 16, "kind": "still"})
        for k in range(3):
            L.ring(px + 12 + k * 16, py - 28, f"sr{i}-{k}")
    L.data["goal"] = {"x": 1960, "y": 300}
    L.flat(1880, 2100, S)
    L.data["width"] = 2200
    L.data["spawn"] = {"x": 40, "y": S}
    L.data["timeLimit"] = 45
    L.data["ringsNeeded"] = 20
    return L.data


def preview(level, path):
    if not Image or not TILE_IMG:
        return
    scale = 0.28
    w = int(level["width"] * scale) + 2
    h = int(level["height"] * scale) + 2
    im = Image.new("RGBA", (w, h), (90, 170, 255, 255))
    for t in level["tiles"]:
        f = FRAMES[t["i"]]
        crop = TILE_IMG.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
        sc = t.get("scale", 1)
        if sc != 1:
            crop = crop.resize((max(1, int(f["w"] * sc)), max(1, int(f["h"] * sc))), Image.NEAREST)
        tw, th = crop.size
        crop = crop.resize((max(1, int(tw * scale)), max(1, int(th * scale))), Image.NEAREST)
        im.alpha_composite(crop, (int(t["x"] * scale), int(t["y"] * scale)))
    d = ImageDraw.Draw(im)
    def mark(x, y, col, r=2):
        d.ellipse((x * scale - r, y * scale - r, x * scale + r, y * scale + r), fill=col)
    for r in level["rings"]:
        mark(r["x"], r["y"], (255, 220, 40))
    for m in level["monitors"]:
        mark(m["x"], m["y"], (80, 220, 255), 3)
    for e in level["enemies"]:
        mark(e["x"], e["y"], (220, 40, 40), 3)
    if level["goal"]:
        mark(level["goal"]["x"], level["goal"]["y"], (255, 255, 255), 4)
    im.save(path)
    print("preview", path, im.size)


def main():
    out = os.path.join(ROOT, "src", "data")
    levels = {
        "greenHillAct1.json": build_act1(),
        "greenHillAct2.json": build_act2(),
        "greenHillAct3.json": build_act3(),
        "greenHillAct4.json": build_act4(),
        "greenHillAct5.json": build_act5(),
        "greenHillAct6.json": build_act6(),
        "specialStage.json": build_special(),
    }
    os.makedirs("/tmp/levelprev", exist_ok=True)
    for name, level in levels.items():
        with open(os.path.join(out, name), "w") as f:
            json.dump(level, f, separators=(",", ":"))
        tops = [t["y"] for t in level["tiles"] if not t.get("scale")]
        print(name, "tiles", len(level["tiles"]), "w", level["width"], "rings", len(level["rings"]),
              "enemies", len(level["enemies"]), "spikes", len(level["spikes"]), "tile y", min(tops), max(tops))
        preview(level, f"/tmp/levelprev/{name}.png")


if __name__ == "__main__":
    main()
