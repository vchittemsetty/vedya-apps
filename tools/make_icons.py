"""Generate PWA and Store icons: a rounded colored tile with a white glyph.

Usage: python3 make_icons.py OUT_DIR HEX_COLOR GLYPH [--grid]
  --grid draws a small 3x3 Sudoku grid behind the glyph.
Writes icon-192.png, icon-512.png, icon-512-maskable.png and store-300.png (Store logo).
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def tile(size, color, glyph, grid, maskable):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, size, size], fill=color)
        inner = int(size * 0.62)  # keep the glyph inside the maskable safe zone
    else:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=color)
        inner = int(size * 0.8)
    off = (size - inner) // 2
    if grid:
        step = inner / 3
        w = max(2, size // 64)
        for k in range(1, 3):
            p = off + step * k
            d.line([(p, off), (p, off + inner)], fill=(255, 255, 255, 110), width=w)
            d.line([(off, p), (off + inner, p)], fill=(255, 255, 255, 110), width=w)
    fsize = int(inner * (0.62 if grid else 0.78))
    font = ImageFont.truetype(FONT, fsize)
    box = d.textbbox((0, 0), glyph, font=font)
    while box[2] - box[0] > inner * 0.9 and fsize > 8:  # shrink wide glyphs like "1st" to fit
        fsize = int(fsize * 0.9)
        font = ImageFont.truetype(FONT, fsize)
        box = d.textbbox((0, 0), glyph, font=font)
    x = (size - (box[2] - box[0])) / 2 - box[0]
    y = (size - (box[3] - box[1])) / 2 - box[1]
    d.text((x, y), glyph, font=font, fill="white")
    return img


def main():
    out, color, glyph = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    grid = "--grid" in sys.argv
    out.mkdir(parents=True, exist_ok=True)
    tile(192, color, glyph, grid, False).save(out / "icon-192.png")
    tile(512, color, glyph, grid, False).save(out / "icon-512.png")
    tile(512, color, glyph, grid, True).save(out / "icon-512-maskable.png")
    tile(300, color, glyph, grid, False).save(out / "store-300.png")


if __name__ == "__main__":
    main()
