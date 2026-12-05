"""Generate the pixel-art auction hall for PROVENANCE.

Everything is drawn at the scene's native 220x300 and exported at 2x with
NEAREST so the browser scales it in whole pixels. Palette is fixed by the
brief: felt green, walnut, paper, brass, oxblood, verdigris.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "scene"
OUT.mkdir(parents=True, exist_ok=True)

W, H = 220, 300
SCALE = 2

FELT = (24, 58, 46)
FELT_D = (17, 44, 35)
FELT_L = (31, 71, 57)
DEEP = (16, 38, 30)
WALNUT = (74, 46, 31)
WALNUT_D = (52, 32, 21)
WALNUT_L = (107, 70, 48)
PAPER = (239, 226, 192)
INK = (26, 18, 13)
BRASS = (201, 154, 62)
BRASS_D = (138, 101, 38)
NIGHT = (9, 22, 19)
STAR = (232, 224, 190)

random.seed(7)

img = Image.new("RGB", (W, H), FELT)
d = ImageDraw.Draw(img)

# --- wall: felt with vertical panelling and a soft top-down falloff ---------
for x in range(0, W, 24):
    d.line([(x + 11, 9), (x + 11, 176)], fill=FELT_D)
    d.line([(x + 12, 9), (x + 12, 176)], fill=FELT_L)

for y in range(9, 176, 3):
    if random.random() < 0.5:
        for _ in range(random.randint(2, 5)):
            x = random.randint(0, W - 1)
            d.point((x, y), fill=FELT_D if random.random() < 0.7 else FELT_L)

# the wall runs to the top edge so the scene can letterbox without a seam
for y in range(0, 9, 3):
    if random.random() < 0.6:
        x0 = random.randint(0, W - 20)
        d.line([(x0, y), (x0 + random.randint(6, 20), y)], fill=FELT_D)

# --- windows ---------------------------------------------------------------
def window(cx: int) -> None:
    hw, top, bot = 17, 44, 132
    # frame
    d.rectangle([cx - hw - 3, top - 3, cx + hw + 3, bot + 3], fill=WALNUT_D)
    d.rectangle([cx - hw - 2, top - 2, cx + hw + 2, bot + 2], fill=WALNUT)
    # arch
    d.pieslice([cx - hw, top - hw, cx + hw, top + hw], 180, 360, fill=NIGHT)
    d.rectangle([cx - hw, top, cx + hw, bot], fill=NIGHT)
    d.pieslice([cx - hw + 2, top - hw + 2, cx + hw - 2, top + hw - 2], 180, 360, fill=NIGHT)
    # sky wash
    for i in range(2, hw - 1):
        a = int(10 * (1 - i / hw))
        d.line([(cx - i, top + 4), (cx - i, bot - 4)], fill=(9 + a, 22 + a, 19 + a))
    # stars
    for _ in range(26):
        sx = cx + random.randint(-hw + 3, hw - 3)
        sy = random.randint(top - hw + 6, bot - 6)
        if (sx - (cx - hw)) ** 2 + (sy - top) ** 2 < (hw - 3) ** 2 or sy >= top + 2:
            d.point((sx, sy), fill=STAR if random.random() < 0.75 else (150, 160, 140))
    # moon sliver in the middle window
    if cx == 110:
        d.ellipse([cx - 6, top + 18, cx + 4, top + 28], fill=(226, 216, 178))
        d.ellipse([cx - 9, top + 16, cx + 1, top + 26], fill=NIGHT)
    # mullions
    d.line([(cx, top - hw + 4), (cx, bot)], fill=WALNUT_D)
    d.line([(cx - hw, top + 28), (cx + hw, top + 28)], fill=WALNUT_D)
    d.line([(cx - hw, top + 70), (cx + hw, top + 70)], fill=WALNUT_D)
    # sill
    d.rectangle([cx - hw - 5, bot + 3, cx + hw + 5, bot + 6], fill=WALNUT_L)
    d.line([(cx - hw - 5, bot + 6), (cx + hw + 5, bot + 6)], fill=WALNUT_D)


for cx in (45, 110, 175):
    window(cx)

# --- chandelier ------------------------------------------------------------
cx = 110
d.rectangle([cx - 7, 5, cx + 7, 8], fill=WALNUT_D)
d.rectangle([cx - 4, 8, cx + 4, 9], fill=BRASS_D)
d.line([(cx, 9), (cx, 20)], fill=BRASS_D)
d.line([(cx + 1, 9), (cx + 1, 20)], fill=BRASS)
d.ellipse([cx - 4, 19, cx + 4, 25], fill=BRASS_D)
d.ellipse([cx - 3, 20, cx + 3, 24], fill=BRASS)
# curved arms (stepped)
halo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
hd = ImageDraw.Draw(halo)
for rr, aa in ((34, 22), (22, 30), (12, 44)):
    hd.ellipse([cx - rr, 28 - rr // 2, cx + rr, 28 + rr // 2], fill=(255, 214, 140, aa))
img = Image.alpha_composite(img.convert("RGBA"), halo).convert("RGB")
d = ImageDraw.Draw(img)

for dx in (-26, -13, 0, 13, 26):
    x0, y0 = cx, 27
    x1 = cx + dx
    y1 = 32 if dx else 30
    steps = max(abs(x1 - x0), abs(y1 - y0))
    for s in range(steps + 1):
        t = s / max(steps, 1)
        x = round(x0 + (x1 - x0) * t)
        y = round(y0 + (y1 - y0) * t + 2 * (1 - abs(t - 0.5) * 2))
        d.point((x, y), fill=BRASS_D)
        d.point((x, y + 1), fill=BRASS)
    # candle cup + candle
    d.rectangle([x1 - 2, y1, x1 + 2, y1 + 2], fill=BRASS_D)
    d.rectangle([x1 - 1, y1 - 7, x1 + 1, y1 + 1], fill=PAPER)
    d.point((x1, y1 - 8), fill=(120, 90, 40))
    # flame: warm core with a pale tip
    d.point((x1, y1 - 14), fill=(255, 244, 205))
    d.line([(x1 - 1, y1 - 13), (x1 + 1, y1 - 13)], fill=(255, 208, 120))
    d.line([(x1 - 1, y1 - 12), (x1 + 1, y1 - 12)], fill=(245, 176, 78))
    d.line([(x1 - 1, y1 - 11), (x1 + 1, y1 - 11)], fill=(214, 138, 52))
    d.point((x1, y1 - 10), fill=(196, 118, 44))

# --- wall clock ------------------------------------------------------------
clock_cx, clock_cy = 78, 78
d.ellipse([clock_cx - 10, clock_cy - 10, clock_cx + 10, clock_cy + 10], fill=WALNUT_D)
d.ellipse([clock_cx - 9, clock_cy - 9, clock_cx + 9, clock_cy + 9], fill=BRASS_D)
d.ellipse([clock_cx - 8, clock_cy - 8, clock_cx + 8, clock_cy + 8], fill=PAPER)
for hx in range(12):
    ang = hx * 30
    import math
    rad = math.radians(ang)
    tx = round(clock_cx + math.sin(rad) * 6)
    ty = round(clock_cy - math.cos(rad) * 6)
    d.point((tx, ty), fill=(120, 104, 74))
d.point((clock_cx, clock_cy), fill=INK)

# --- light cone (stepped, flat) --------------------------------------------
cone = Image.new("RGBA", (W, H), (0, 0, 0, 0))
cd = ImageDraw.Draw(cone)
for spread, alpha in ((18, 30), (30, 22), (44, 15), (60, 10), (76, 6)):
    cd.polygon([(cx - 3, 40), (cx + 3, 40), (cx + spread, 284), (cx - spread, 284)],
               fill=(255, 209, 128, alpha))
# dither the cone edge so it reads as stepped pixel light
cdit = ImageDraw.Draw(cone)
for y in range(44, 284, 2):
    half = 3 + (y - 40) / 244 * 76
    for side in (-1, 1):
        x = round(cx + side * half)
        if y % 4 == 0:
            cdit.point((x + side, y), fill=(255, 209, 128, 14))
img = Image.alpha_composite(img.convert("RGBA"), cone).convert("RGB")
d = ImageDraw.Draw(img)

# --- wainscot --------------------------------------------------------------
d.rectangle([0, 176, W, 212], fill=WALNUT)
d.rectangle([0, 176, W, 179], fill=WALNUT_L)
d.line([(0, 180), (W, 180)], fill=BRASS_D)
for x in range(0, W, 24):
    d.rectangle([x + 4, 186, x + 19, 206], outline=WALNUT_D)
    d.line([(x + 5, 187), (x + 18, 187)], fill=(92, 60, 40))
for y in range(182, 206, 2):
    if random.random() < 0.4:
        x0 = random.randint(0, W - 30)
        d.line([(x0, y), (x0 + random.randint(8, 28), y + random.choice((0, 0, 1)))], fill=(66, 41, 27))
for x in range(0, W, 24):
    d.line([(x + 4, 186), (x + 4, 206)], fill=(95, 62, 41))
d.rectangle([0, 206, W, 212], fill=WALNUT_D)
d.line([(0, 208), (W, 208)], fill=(40, 24, 16))
# brass lot plaque on the centre panel
d.rectangle([96, 188, 124, 203], fill=(24, 16, 11))
d.rectangle([97, 189, 123, 202], fill=PAPER)
for ly in range(192, 200, 3):
    d.line([(101, ly), (119, ly)], fill=(92, 82, 66))
d.rectangle([97, 189, 123, 202], outline=BRASS_D)

# --- floor: dark green marble ---------------------------------------------
d.rectangle([0, 212, W, H], fill=(18, 42, 34))
# big slabs in two staggered rows
slab_h = 26
for row, y0 in enumerate(range(212, H, slab_h)):
    off = 0 if row % 2 == 0 else 28
    for x0 in range(-off, W, 56):
        d.rectangle([x0, y0, x0 + 55, y0 + slab_h - 1], fill=(20, 47, 38))
        d.line([(x0, y0), (x0 + 55, y0)], fill=(27, 61, 49))
        d.line([(x0, y0), (x0, y0 + slab_h - 1)], fill=(26, 58, 47))
        d.line([(x0, y0 + slab_h - 1), (x0 + 55, y0 + slab_h - 1)], fill=(11, 27, 21))
# veins: deliberate short polylines, lighter calcite
for _ in range(26):
    x = random.randint(0, W)
    y = random.randint(214, H - 6)
    pts = [(x, y)]
    for _ in range(random.randint(3, 6)):
        x += random.randint(-7, 7)
        y += random.randint(1, 4)
        pts.append((x, y))
    d.line(pts, fill=(31, 68, 55))
    d.line([(px + 1, py) for px, py in pts], fill=(15, 36, 28))
# reflections: cool window smears + warm pool under the chandelier
refl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
rd = ImageDraw.Draw(refl)
for wx in (45, 110, 175):
    rd.polygon([(wx - 12, 258), (wx + 12, 258), (wx + 18, 292), (wx - 18, 292)], fill=(160, 190, 170, 10))
rd.ellipse([cx - 58, 214, cx + 58, 300], fill=(226, 182, 96, 26))
rd.ellipse([cx - 34, 224, cx + 34, 292], fill=(240, 198, 110, 20))
img = Image.alpha_composite(img.convert("RGBA"), refl).convert("RGB")
d = ImageDraw.Draw(img)

# --- pedestals -------------------------------------------------------------
def pedestal(cx: int, base: int, half: int, height: int) -> None:
    top = base - height
    # shadow
    d.ellipse([cx - half - 3, base - 2, cx + half + 3, base + 4], fill=(10, 26, 20))
    # column
    d.rectangle([cx - half + 3, top + 4, cx + half - 3, base - 3], fill=WALNUT)
    for x in range(cx - half + 5, cx + half - 4, 4):
        d.line([(x, top + 6), (x, base - 4)], fill=WALNUT_D)
    # base + cap
    d.rectangle([cx - half + 1, base - 4, cx + half - 1, base], fill=WALNUT_L)
    d.rectangle([cx - half, top, cx + half, top + 4], fill=WALNUT_L)
    d.line([(cx - half, top + 4), (cx + half, top + 4)], fill=WALNUT_D)
    d.line([(cx - half, top), (cx + half, top)], fill=(128, 88, 60))
    # brass inlay
    d.line([(cx - half + 4, top + 6), (cx + half - 4, top + 6)], fill=BRASS_D)


BACK = [35, 110, 185]
FRONT = [78, 142]
for x in BACK:
    pedestal(x, 212, 17, 17)
for x in FRONT:
    pedestal(x, 276, 23, 20)

# vignette + chandelier pool
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
for r, a in ((96, 10), (64, 14), (36, 18)):
    gd.ellipse([cx - r, 196 - r // 3, cx + r, 268], fill=(214, 170, 80, a))
img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")

vig = Image.new("L", (W, H), 0)
vd = ImageDraw.Draw(vig)
vd.rectangle([0, 0, W, H], fill=0)
vd.ellipse([-70, -50, W + 70, H + 90], fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(22))
img = Image.composite(img, Image.new("RGB", (W, H), (13, 31, 25)), vig)

# --- flame strip: 5 frames, 5x9 each --------------------------------------
FW, FH, FRAMES = 5, 9, 5
flames = Image.new("RGBA", (FW * FRAMES, FH), (0, 0, 0, 0))
fd = ImageDraw.Draw(flames)
for f in range(FRAMES):
    ox = f * FW
    wob = (0, 1, 0, -1, 1)[f]
    fd.polygon([(ox + 2, 0), (ox + 4, 4), (ox + 2, 8), (ox + 1, 3)], fill=(255, 236, 186, 255))
    fd.polygon([(ox + 2, 2), (ox + 3, 5), (ox + 2, 7), (ox + 1, 4)], fill=(255, 190, 96, 255))
    fd.point((ox + 2 + wob, 3), fill=(255, 255, 236, 255))

# --- concierge portrait (32x32) -------------------------------------------
av = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
ad = ImageDraw.Draw(av)
ad.rectangle([0, 0, 31, 31], fill=(31, 71, 57, 255))
ad.ellipse([8, 5, 23, 20], fill=(214, 168, 128, 255))   # head
ad.rectangle([9, 17, 22, 21], fill=(214, 168, 128, 255))
ad.ellipse([6, 2, 25, 9], fill=(26, 18, 13, 255))        # cap
ad.rectangle([13, 0, 19, 4], fill=(26, 18, 13, 255))
ad.rectangle([11, 12, 13, 14], fill=INK)                  # eyes
ad.rectangle([18, 12, 20, 14], fill=INK)
ad.rectangle([12, 16, 20, 17], fill=(120, 84, 58))        # moustache
ad.rectangle([7, 22, 25, 31], fill=(163, 48, 42, 255))    # coat
ad.rectangle([12, 22, 20, 31], fill=PAPER + (255,))       # shirt
ad.point((10, 25), fill=BRASS)
ad.point((21, 25), fill=BRASS)

def save(im: Image.Image, name: str) -> None:
    out = im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)
    out.save(OUT / name)
    print(name, out.size)

save(img, "hall.png")
save(flames, "flame.png")
save(av, "concierge.png")

fixture = {
    "scene": [W, H],
    "crates": [
        {"x": x / W, "base": 195 / H, "w": 46 / W} for x in BACK
    ] + [
        {"x": x / W, "base": 256 / H, "w": 64 / W} for x in FRONT
    ],
    "flames": [92, 102, 110, 118, 128],
}
(OUT / "fixture.json").write_text(json.dumps(fixture, indent=2))
print("fixture", fixture)

# --- gavel strip: 3 frames keyed out of the slicer sheet -------------------
def keyed_frames(path: str, cols: int, rows: int) -> Image.Image:
    src = Image.open(ROOT / path).convert("RGB")
    fw, fh = src.width // cols, src.height // rows
    frames = []
    for col in range(cols):
        cell = src.crop((col * fw, 0, (col + 1) * fw, fh)).convert("RGBA")
        px = cell.load()
        for y in range(cell.height):
            for x in range(cell.width):
                r, g, b, _ = px[x, y]
                spill = min(r, b) - g
                if spill > 60 and r > 150 and b > 150 and g < 125:
                    px[x, y] = (0, 0, 0, 0)
                elif spill > 40:
                    cap = min(255, g + 24)
                    px[x, y] = (min(r, cap), g, min(b, cap), 255)
        box = cell.getbbox()
        frames.append(cell.crop(box) if box else cell)
    w = max(f.width for f in frames)
    h = max(f.height for f in frames)
    strip = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, frame in enumerate(frames):
        strip.alpha_composite(frame, (i * w + (w - frame.width) // 2, h - frame.height))
    return strip

save(keyed_frames('public/assets/effects/gavel_slam.png', 3, 1), 'gavel.png')
print('gavel', Image.open(OUT / 'gavel.png').size)

# --- member avatar (48x48): the player, in a teal coat and a brass pin ------
me = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
md = ImageDraw.Draw(me)
md.rectangle([0, 0, 47, 47], fill=(23, 55, 45, 255))
md.ellipse([13, 7, 35, 29], fill=(214, 168, 128, 255))
md.rectangle([16, 27, 32, 33], fill=(214, 168, 128, 255))
# hair
md.ellipse([11, 3, 37, 15], fill=(52, 36, 24, 255))
md.rectangle([11, 9, 16, 20], fill=(52, 36, 24, 255))
md.rectangle([32, 9, 37, 20], fill=(52, 36, 24, 255))
# eyes and brow
md.rectangle([18, 17, 21, 20], fill=(26, 18, 13, 255))
md.rectangle([27, 17, 30, 20], fill=(26, 18, 13, 255))
md.rectangle([17, 15, 22, 16], fill=(52, 36, 24, 255))
md.rectangle([26, 15, 31, 16], fill=(52, 36, 24, 255))
md.line([(23, 22), (26, 22)], fill=(150, 108, 80))
md.line([(22, 25), (28, 25)], fill=(120, 84, 58))
# coat with a paper collar and a pin
md.rectangle([9, 32, 39, 47], fill=(31, 92, 78, 255))
md.polygon([(20, 32), (28, 32), (24, 42)], fill=(239, 226, 192, 255))
md.rectangle([10, 36, 13, 47], fill=(24, 72, 61, 255))
md.rectangle([35, 36, 38, 47], fill=(24, 72, 61, 255))
md.point((33, 38), fill=(201, 154, 62, 255))
md.point((34, 39), fill=(201, 154, 62, 255))

save(me, 'member.png')
