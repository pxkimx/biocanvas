"""Draws the BioCanvas icon (same family as the other tools: flat marks on a dark rounded square):
a white artboard with a blue-to-violet double helix, a pathway arrow and a small cell.
Writes AppIcon.png (1024) and AppIcon.icns into BioCanvas.app/Contents/Resources.  Run: python3 make_icon.py"""
import math
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 4
W = 1024 * S
HERE = Path(__file__).parent / "BioCanvas.app/Contents/Resources"
BG = (16, 24, 32, 255)
CARD = (250, 250, 252, 255)
BLUE = (0, 113, 227)
VIOLET = (175, 82, 222)
RUNG = (199, 199, 204, 255)
INK = (29, 29, 31, 255)


def s(v):
    return int(v * S)


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)


img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([s(100), s(100), s(924), s(924)], radius=s(185), fill=BG)

# the artboard card with a soft shadow
shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle([s(222), s(238), s(802), s(818)], radius=s(54), fill=(0, 0, 0, 150))
img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(s(18))))
d = ImageDraw.Draw(img)
d.rounded_rectangle([s(212), s(212), s(812), s(812)], radius=s(54), fill=CARD)

# double helix running diagonally across the card
x0, x1, yc, amp = 268, 756, 470, 92
pts_a, pts_b = [], []
n = 400
for i in range(n + 1):
    t = i / n
    x = x0 + (x1 - x0) * t
    ph = t * math.pi * 3.0
    pts_a.append((x, yc + amp * math.sin(ph), t, math.cos(ph)))
    pts_b.append((x, yc - amp * math.sin(ph), t, -math.cos(ph)))
for i in range(0, n + 1, 22):   # rungs
    xa, ya, _, _ = pts_a[i]
    xb, yb, _, _ = pts_b[i]
    d.line([s(xa), s(ya), s(xb), s(yb)], fill=RUNG, width=s(10))


def strand(pts, front):
    for i in range(len(pts) - 1):
        xa, ya, t, z = pts[i]
        xb, yb, _, _ = pts[i + 1]
        if (z >= 0) == front:
            d.line([s(xa), s(ya), s(xb), s(yb)], fill=mix(BLUE, VIOLET, t), width=s(30))
            d.ellipse([s(xa) - s(15), s(ya) - s(15), s(xa) + s(15), s(ya) + s(15)], fill=mix(BLUE, VIOLET, t))


strand(pts_a, False); strand(pts_b, False)
strand(pts_a, True); strand(pts_b, True)

# a cell (membrane + nucleus) and an activation arrow pointing to it
d.ellipse([s(548), s(612), s(742), s(756)], fill=(232, 240, 253, 255), outline=(0, 113, 227, 255), width=s(12))
d.ellipse([s(612), s(650), s(684), s(718)], fill=VIOLET + (255,))
d.line([s(286), s(684), s(480), s(684)], fill=INK, width=s(18))
d.polygon([(s(536), s(684)), (s(476), s(650)), (s(476), s(718))], fill=INK)

img = img.resize((1024, 1024), Image.LANCZOS)
HERE.mkdir(parents=True, exist_ok=True)
img.save(HERE / "AppIcon.png")
iconset = HERE / "AppIcon.iconset"
shutil.rmtree(iconset, ignore_errors=True)
iconset.mkdir()
for sz in (16, 32, 64, 128, 256, 512):
    img.resize((sz, sz), Image.LANCZOS).save(iconset / f"icon_{sz}x{sz}.png")
    img.resize((sz * 2, sz * 2), Image.LANCZOS).save(iconset / f"icon_{sz}x{sz}@2x.png")
subprocess.run(["iconutil", "-c", "icns", str(iconset), "-o", str(HERE / "AppIcon.icns")], check=True)
shutil.rmtree(iconset)
print("wrote", HERE / "AppIcon.icns")
