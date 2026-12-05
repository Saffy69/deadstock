"""Generate the pixel nine-slice UI kit.

Every element is drawn at 1:1 device pixels with hard steps and no
antialiasing. Use it from CSS as:

    border-image: url(/assets/ui/px_brass.png) 8 fill stretch;
    border-width: 8px;
    border-style: solid;

`border-width: 8px` matches the 8px slice, so the bevel renders crisp at any
element size.

Run: python3 tools/gen_px_ui.py
"""

from PIL import Image

OUTLINE = (26, 18, 13, 255)

# Bevel ramp from the outside in: outline, shadow, mid, face, light.
# Eight bevel rings, outside in: outline, shadow, mid, base, base, light,
# base, inner shadow. The light ring sits near the face so the rim catches as a
# crisp highlight instead of a smooth ramp.
RAMPS = {
    'brass': [(20, 13, 9, 255), (92, 64, 24, 255), (150, 110, 40, 255),
              (214, 168, 74, 255), (230, 190, 104, 255), (250, 228, 168, 255),
              (176, 128, 48, 255), (70, 46, 18, 255)],
    'copper': [(22, 12, 8, 255), (98, 52, 22, 255), (156, 88, 40, 255),
               (206, 128, 66, 255), (222, 150, 86, 255), (246, 198, 150, 255),
               (168, 100, 50, 255), (74, 40, 16, 255)],
    'red': [(22, 8, 6, 255), (92, 24, 20, 255), (146, 38, 32, 255),
            (192, 58, 50, 255), (210, 80, 70, 255), (240, 132, 112, 255),
            (150, 38, 32, 255), (66, 16, 13, 255)],
    'green': [(8, 18, 14, 255), (24, 62, 48, 255), (34, 92, 72, 255),
              (48, 122, 96, 255), (58, 140, 110, 255), (116, 186, 154, 255),
              (34, 92, 72, 255), (14, 40, 31, 255)],
    'slate': [(10, 15, 20, 255), (32, 46, 56, 255), (46, 64, 78, 255),
              (66, 88, 106, 255), (78, 102, 122, 255), (132, 160, 178, 255),
              (44, 60, 74, 255), (20, 28, 36, 255)],
}

# face, top-lit edge, bottom-shadow edge, dither tone
FACES = {
    'brass': ((96, 60, 34, 255), (120, 78, 44, 255), (62, 38, 22, 255), (108, 68, 38, 255)),
    'copper': ((92, 50, 28, 255), (114, 64, 36, 255), (58, 30, 17, 255), (104, 58, 32, 255)),
    'red': ((104, 30, 26, 255), (128, 40, 34, 255), (66, 18, 15, 255), (116, 34, 29, 255)),
    'green': ((26, 66, 52, 255), (36, 84, 65, 255), (16, 44, 34, 255), (30, 74, 58, 255)),
    'slate': ((36, 49, 60, 255), (46, 62, 75, 255), (22, 31, 39, 255), (41, 55, 67, 255)),
}


def ring_in(size: int, bevel: int, chamfer: int, x: int, y: int) -> int:
    """Ring index counted inward. 0 = just inside the shape, bevel = interior."""
    def inside(inset: int) -> bool:
        a = min(x, size - 1 - x)
        b = min(y, size - 1 - y)
        if a < inset or b < inset:
            return False
        # Chamfer: clip the 45-degree corner triangle so corners read stepped.
        return (a - inset) + (b - inset) >= chamfer - 1

    if not inside(0):
        return -1
    ring = 0
    for inset in range(bevel + 1):
        if inside(inset):
            ring = inset
        else:
            break
    return ring


def draw(key: str, fill: bool, size: int = 48, bevel: int = 8, chamfer: int = 6) -> Image.Image:
    ramp = RAMPS[key]
    face, face_light, face_dark, face_dither = FACES[key]
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    px = img.load()

    for y in range(size):
        for x in range(size):
            ring = ring_in(size, bevel, chamfer, x, y)
            if ring < 0:
                continue
            if ring >= bevel:
                if not fill:
                    continue
                # Sparse 2x2 dither so the face reads as texture, not a flat fill.
                px[x, y] = face_dither if ((x >> 1) + (y >> 1)) % 3 == 0 else face
                continue
            px[x, y] = ramp[min(len(ramp) - 1, ring)]

    if fill:
        lo, hi = bevel, size - bevel - 1
        for x in range(lo, hi + 1):
            if px[x, lo][3]:
                px[x, lo] = face_light
            if px[x, hi][3]:
                px[x, hi] = face_dark
        for y in range(lo + 1, hi):
            if px[lo, y][3]:
                px[lo, y] = face_light
            if px[hi, y][3]:
                px[hi, y] = face_dark

    return img


def contact(sheet: Image.Image, size: int, bevel: int, w: int = 200, h: int = 56) -> Image.Image:
    """Preview: the nine-slice stretched into a button-sized box."""
    box = Image.new('RGBA', (w, h), (12, 30, 24, 255))
    s = bevel
    mid = size // 2
    for y in range(h):
        for x in range(w):
            if x < s:
                sx = x
            elif x >= w - s:
                sx = size - (w - x)
            else:
                sx = mid
            if y < s:
                sy = y
            elif y >= h - s:
                sy = size - (h - y)
            else:
                sy = mid
            sx = max(0, min(size - 1, sx))
            sy = max(0, min(size - 1, sy))
            p = sheet.getpixel((sx, sy))
            if p[3] == 255:
                box.putpixel((x, y), p)
    return box


# (size, bevel, chamfer) per output family. `lg` is for panels and buttons,
# `sm` for chips and stat tiles where an 8px rim would eat the content.
VARIANTS = {'lg': (48, 8, 6), 'sm': (32, 6, 5)}


if __name__ == '__main__':
    base = 'public/assets/ui'
    keys = ['brass', 'copper', 'red', 'green', 'slate']
    files = 0
    for tag, (size, bevel, chamfer) in VARIANTS.items():
        for key in keys:
            draw(key, True, size, bevel, chamfer).save(f'{base}/px_{tag}_{key}.png')
            files += 1
        draw('brass', False, size, bevel, chamfer).save(f'{base}/px_{tag}_frame.png')
        draw('green', False, size, bevel, chamfer).save(f'{base}/px_{tag}_frame_green.png')
        files += 2

    preview = Image.new('RGBA', (200, 56 * len(keys)), (12, 30, 24, 255))
    for i, key in enumerate(keys):
        sheet = draw(key, True, 48, 8, 6)
        preview.paste(contact(sheet, 48, 8), (0, i * 56))
    preview.resize((preview.width * 2, preview.height * 2), Image.NEAREST).save(
        '/home/safal0715/.hermes/cache/scratch/pxkit.png'
    )
    print('wrote', files, 'sheets')
