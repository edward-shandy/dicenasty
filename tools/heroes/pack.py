"""Packs a hero's pictures into the game (needs Pillow).

    python3 tools/heroes/pack.py ART_DIR kai sari raka

ART_DIR holds, for each hero: NAME.png (the card's painting, 2:3), NAME-b-cut.png (the figure on a clear ground, 2:3)
and NAME-f-cut.png (eight busts on a clear ground, four across, in the order of FACES; the last is a spare).
"""
import os
import sys
from PIL import Image

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "client", "src", "assets")
FACES = ["calm", "happy", "laugh", "love", "shock", "sad", "angry"]


def solid(im):
    """Where the picture really is, leaving out the faint haze a cut-out can have."""
    return im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()


def save(im, path):
    im.save(os.path.join(ASSETS, path), "WEBP", quality=84, method=6)
    print(path, im.size, os.path.getsize(os.path.join(ASSETS, path)) // 1024, "KB")


art, names = sys.argv[1], sys.argv[2:]
for name in names:
    save(Image.open(f"{art}/{name}.png").convert("RGB").resize((720, 1080), Image.LANCZOS), f"cards/{name}.webp")

    im = Image.open(f"{art}/{name}-b-cut.png").convert("RGBA")
    x1, y1, x2, y2 = solid(im)
    # The head near the top; the legs may run out of the picture, the way Hana's do.
    w = max(x2 - x1, (y2 - y1) * 0.94 * 2 / 3) * 1.02
    h = w * 1.5
    left, top = (x1 + x2 - w) / 2, y1 - h * 0.025
    save(im.transform((640, 960), Image.EXTENT, (left, top, left + w, top + h), Image.BICUBIC), f"cards/{name}-cut.webp")

    sheet = Image.open(f"{art}/{name}-f-cut.png").convert("RGBA")
    cw, ch = sheet.width // 4, sheet.height // 2
    cells = [sheet.crop((i % 4 * cw, i // 4 * ch, (i % 4 + 1) * cw, (i // 4 + 1) * ch)) for i in range(len(FACES))]
    boxes = [solid(c) for c in cells]
    # One size for all seven, so a face doesn't jump when its mood changes.
    side = max(b[3] - b[1] for b in boxes) * 0.93
    for feeling, cell, (x1, y1, x2, y2) in zip(FACES, cells, boxes):
        left = cw / 2 - side / 2
        save(cell.transform((320, 320), Image.EXTENT, (left, y1 - side * 0.03, left + side, y1 + side * 0.97), Image.BICUBIC), f"crew/faces/{name}-{feeling}.webp")
