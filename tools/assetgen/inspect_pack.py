"""Inspect an external asset pack: sprite count, transparency, grid regularity."""
import collections, glob, json, os, sys
from PIL import Image

root = sys.argv[1]
rows = []
for p in sorted(glob.glob(os.path.join(root, "**", "*.png"), recursive=True)):
    im = Image.open(p).convert("RGBA")
    w, h = im.size
    a = im.getchannel("A").load()
    opaque = sum(1 for y in range(h) for x in range(w) if a[x, y] > 0)
    partial = sum(1 for y in range(h) for x in range(w) if 0 < a[x, y] < 255)
    seen = [[False] * w for _ in range(h)]
    boxes = []
    for y in range(h):
        for x in range(w):
            if a[x, y] > 0 and not seen[y][x]:
                q = collections.deque([(x, y)]); seen[y][x] = True
                x0 = x1 = x; y0 = y1 = y; n = 0
                while q:
                    cx, cy = q.popleft(); n += 1
                    x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and a[nx, ny] > 0:
                            seen[ny][nx] = True; q.append((nx, ny))
                if n >= 20:
                    boxes.append((x0, y0, x1 - x0 + 1, y1 - y0 + 1))
    sizes = sorted(b[2] * b[3] for b in boxes)
    med = sizes[len(sizes) // 2] if sizes else 0
    big = [b for b in boxes if b[2] * b[3] >= med * 0.3]
    xs = sorted(set(b[0] for b in big))
    rows.append(dict(file=os.path.relpath(p, root), size=f"{w}x{h}", sprites=len(big),
                     coverage=round(100 * opaque / (w * h)), semi_alpha=round(100 * partial / max(1, opaque)),
                     grid16=(w % 16 == 0 and h % 16 == 0), grid64=(w % 64 == 0 and h % 64 == 0)))
for r in rows:
    print(f"{r['file']:55s} {r['size']:>8s} sprites~{r['sprites']:3d} couverture {r['coverage']:3d}% alpha-partiel {r['semi_alpha']:3d}%  grille64={'oui' if r['grid64'] else 'non'}")
json.dump(rows, open(os.path.join(root, "_inspection.json"), "w"), indent=1)
