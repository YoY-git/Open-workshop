"""Atelier Appart, releve photo : photo de synthese d'un mur vu en perspective (repetition de l'approche A).

Usage : uv run --with pillow python -I tooling/atelier-survey-fixture.py --face 390 --height 250 --out releves/essai

Dessine la face interieure d'un mur F x H cm avec une fenetre, une porte, une prise, un interrupteur et un radiateur,
la deforme par la camera de test (coins du mur -> pixels (112,903), (1490,860), (1385,95), (160,150)) dans une image
1600 x 1000 `<out>/essai.jpg`, et imprime les cotes attendues (u depuis le coin gauche, v depuis le sol, cm).
"""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageDraw

PX_PER_CM = 5
CORNERS_PX = [(112, 903), (1490, 860), (1385, 95), (160, 150)]  # BG, BD, HD, HG
ELEMENTS = [
    ("fenetre", "window", 150, 270, 90, 215),
    ("porte", "door", 300, 383, 0, 204),
    ("radiateur", "radiator", 40, 120, 15, 75),
    ("prise", "outlet", 60, 60, 30, 30),
    ("interrupteur", "switch", 290, 290, 110, 110),
]


def solve(a: list, b: list) -> list:
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(m[r][col]))
        m[col], m[piv] = m[piv], m[col]
        for r in range(n):
            if r != col:
                f = m[r][col] / m[col][col]
                m[r] = [x - f * y for x, y in zip(m[r], m[col])]
    return [m[i][n] / m[i][i] for i in range(n)]


def perspective(src: list, dst: list) -> list:
    """Coefficients PIL (sortie -> entree) qui envoient src[i] (sortie) sur dst[i] (entree)."""
    a, b = [], []
    for (x, y), (X, Y) in zip(src, dst):
        a.append([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.append(X)
        a.append([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.append(Y)
    return solve(a, b)


def wall_texture(face: float, height: float) -> Image.Image:
    w, h = round(face * PX_PER_CM), round(height * PX_PER_CM)
    img = Image.new("RGB", (w, h), (226, 214, 190))
    d = ImageDraw.Draw(img)
    box = lambda l, r, b, t: [l * PX_PER_CM, (height - t) * PX_PER_CM, r * PX_PER_CM, (height - b) * PX_PER_CM]
    d.rectangle(box(0, face, 0, 8), fill=(250, 250, 245))  # plinthe
    for name, kind, l, r, b, t in ELEMENTS:
        if kind == "window":
            d.rectangle(box(l, r, b, t), fill=(245, 245, 245))
            d.rectangle(box(l + 6, r - 6, b + 6, t - 6), fill=(140, 170, 195))
            d.line(box((l + r) / 2, (l + r) / 2, b + 6, t - 6), fill=(245, 245, 245), width=4 * PX_PER_CM)
        elif kind == "door":
            d.rectangle(box(l, r, b, t), fill=(120, 80, 45))
            d.rectangle(box(l + 4, r - 4, b, t - 4), fill=(150, 105, 65))
            d.ellipse(box(r - 14, r - 9, 100, 105), fill=(200, 200, 200))
        elif kind == "radiator":
            d.rectangle(box(l, r, b, t), fill=(248, 248, 248))
            for k in range(int(l) + 5, int(r), 6):
                d.line(box(k, k, b + 2, t - 2), fill=(200, 200, 200), width=PX_PER_CM)
        elif kind == "outlet":
            d.rectangle(box(l - 4, l + 4, b - 4, b + 4), fill=(252, 252, 252), outline=(160, 160, 160))
            for dx in (-1.5, 1.5):
                d.ellipse(box(l + dx - 0.6, l + dx + 0.6, b - 0.6, b + 0.6), fill=(40, 40, 40))
        elif kind == "switch":
            d.rectangle(box(l - 4, l + 4, b - 4, b + 4), fill=(252, 252, 252), outline=(160, 160, 160))
            d.rectangle(box(l - 1.5, l + 1.5, b - 2.5, b + 2.5), fill=(225, 225, 225), outline=(150, 150, 150))
    return img


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--face", type=float, required=True)
    ap.add_argument("--height", type=float, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    if args.face < 390 or args.height < 230:
        sys.exit("Face d'au moins 390 cm et hauteur d'au moins 230 cm (porte de 204 cm, fenetre jusqu'a 215 cm).")
    tex = wall_texture(args.face, args.height)
    tw, th = tex.size
    tex_corners = [(0, th), (tw, th), (tw, 0), (0, 0)]
    coeffs = perspective(CORNERS_PX, tex_corners)
    photo = Image.new("RGB", (1600, 1000), (238, 238, 236))
    ImageDraw.Draw(photo).rectangle([0, 520, 1600, 1000], fill=(150, 120, 90))  # sol
    warped = tex.transform((1600, 1000), Image.Transform.PERSPECTIVE, coeffs, Image.Resampling.BICUBIC)
    mask = Image.new("L", (1600, 1000), 0)
    ImageDraw.Draw(mask).polygon(CORNERS_PX, fill=255)
    photo.paste(warped, (0, 0), mask)
    args.out.mkdir(parents=True, exist_ok=True)
    photo.save(args.out / "essai.jpg", quality=92)
    print(f"Photo : {args.out / 'essai.jpg'} (face {args.face} x {args.height} cm)")
    for name, kind, l, r, b, t in ELEMENTS:
        if l == r:
            print(f"{name} ({kind}) : centre u {l}, v {b}")
        else:
            print(f"{name} ({kind}) : u {l} -> {r}, v {b} -> {t}")


if __name__ == "__main__":
    main()
