# Zooms quadrilles d'une photo de releve, pour que Claude lise coins et elements a pleine resolution.
#
#   uv run --with pillow python -I tooling/atelier-survey-zoom.py releves/<piece>/vues/<photo>.jpg <sortie.jpg> \
#       --region x0 y0 x1 y1 [--scale 2]        zone agrandie, grille tous les 0,01 (libelles)
#   uv run --with pillow python -I tooling/atelier-survey-zoom.py releves/<piece>/vues/<photo>.jpg <sortie.jpg> \
#       --points x,y x,y ...                     planche : 60 x 60 px autour de chaque point, x6, grille tous les 0,002
#
# Coordonnees normalisees 0..1 sur l'image orientee (les memes que la grille de `grille/` et le brouillon).
import argparse
import math

from PIL import Image, ImageDraw

MAGENTA, CYAN, RED = (255, 0, 255), (0, 170, 170), (200, 0, 0)


def region(im: Image.Image, x0: float, y0: float, x1: float, y1: float, scale: float) -> Image.Image:
    W, H = im.size
    left, top = round(x0 * W), round(y0 * H)
    c = im.crop((left, top, round(x1 * W), round(y1 * H)))
    c = c.resize((round(c.width * scale), round(c.height * scale)), Image.LANCZOS)
    d = ImageDraw.Draw(c)
    for i in range(math.ceil(x0 * 100), math.floor(x1 * 100) + 1):
        px = (i / 100 * W - left) * scale
        d.line([(px, 0), (px, c.height)], fill=MAGENTA if i % 5 == 0 else CYAN)
        d.text((px + 2, 2), f"{i / 100:.2f}", fill=RED)
    for i in range(math.ceil(y0 * 100), math.floor(y1 * 100) + 1):
        py = (i / 100 * H - top) * scale
        d.line([(0, py), (c.width, py)], fill=MAGENTA if i % 5 == 0 else CYAN)
        d.text((2, py + 2), f"{i / 100:.2f}", fill=RED)
    return c


def points(im: Image.Image, pts: list[tuple[float, float]], size: int = 60, zoom: int = 6) -> Image.Image:
    W, H = im.size
    tiles = []
    for x, y in pts:
        x0, y0 = round(x * W) - size // 2, round(y * H) - size // 2
        t = im.crop((x0, y0, x0 + size, y0 + size)).resize((size * zoom, size * zoom), Image.NEAREST)
        d = ImageDraw.Draw(t)
        for k in range(-15, 16):
            gx = (round(x * 500) + k) / 500
            px = (gx * W - x0) * zoom
            if 0 <= px < size * zoom:
                d.line([(px, 0), (px, size * zoom)], fill=MAGENTA if k % 5 == 0 else CYAN)
                d.text((px + 2, 2 + 12 * (k % 2)), f"{gx:.3f}", fill=RED)
            gy = (round(y * 500) + k) / 500
            py = (gy * H - y0) * zoom
            if 0 <= py < size * zoom:
                d.line([(0, py), (size * zoom, py)], fill=MAGENTA if k % 5 == 0 else CYAN)
                d.text((2, py + 2), f"{gy:.3f}", fill=RED)
        tiles.append(t)
    out = Image.new("RGB", (size * zoom * len(tiles) + 10 * (len(tiles) - 1), size * zoom), "white")
    for i, t in enumerate(tiles):
        out.paste(t, (i * (size * zoom + 10), 0))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("photo")
    ap.add_argument("out")
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--region", nargs=4, type=float, metavar=("X0", "Y0", "X1", "Y1"))
    mode.add_argument("--points", nargs="+", metavar="X,Y")
    ap.add_argument("--scale", type=float, default=2)
    a = ap.parse_args()
    im = Image.open(a.photo).convert("RGB")
    if a.region:
        out = region(im, *a.region, a.scale)
    else:
        out = points(im, [tuple(map(float, p.split(","))) for p in a.points])
    out.save(a.out, quality=92)
    print(f"{a.out} : {out.size[0]} x {out.size[1]} px")


if __name__ == "__main__":
    main()
