"""Pack QA: verify no non-destroy frame touches its cell border (=> no cut sprite)."""
import json, glob, os, sys
from PIL import Image
from common import ASSETS
bad = 0
for js in sorted(glob.glob(os.path.join(ASSETS, "metadata", "*.json"))):
    d = json.load(open(js))
    if "animations" not in d:
        continue
    img = Image.open(os.path.normpath(os.path.join(os.path.dirname(js), d["image"])))
    fw, fh, cols = d["frameWidth"], d["frameHeight"], d["columns"]
    for a in d["animations"]:
        if any(k in a["name"] for k in ("destroy", "explode", "break", "collect", "spikes_side")):
            continue
        for f in range(a["start"], a["end"] + 1):
            x, y = (f % cols) * fw, (f // cols) * fh
            fr = img.crop((x, y, x + fw, y + fh)).getchannel("A")
            bb = fr.getbbox()
            if bb is None:
                print("EMPTY", os.path.basename(js), a["name"], f); bad += 1
            elif bb[0] == 0 or bb[1] == 0 or bb[2] == fw or bb[3] == fh:
                print("TOUCHES EDGE", os.path.basename(js), a["name"], f, bb); bad += 1
print("issues:", bad)
sys.exit(1 if bad else 0)
