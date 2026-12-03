"""Atelier Appart, releve photo : prepare les photos d'une piece.

Usage : uv run --with pillow python -I tooling/atelier-survey-prep.py releves/<piece>

Pour chaque JPG/PNG a la racine du dossier :
- vues/<nom>.jpg   : orientation EXIF appliquee, taille d'origine (lue par l'outil) ;
- grille/<nom>.jpg : copie <= 1568 px quadrillee tous les 0,1 (libelles) et 0,05 (tirets), lue par Claude ;
- exif.json        : largeur, hauteur, focale equivalente 35 mm, appareil, date (null si absent).
Les coordonnees du brouillon sont normalisees 0..1 sur l'image orientee : les memes pour vues/ et grille/.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

GRID_MAX = 1568
EXIF_FOCAL35 = 0xA405
EXIF_DATE = 0x9003
EXIF_IFD = 0x8769


def exif_info(img: Image.Image) -> dict:
    exif = img.getexif()
    sub = exif.get_ifd(EXIF_IFD) if exif else {}
    focal = sub.get(EXIF_FOCAL35)
    return {
        "focal35": int(focal) if focal else None,
        "make": (exif.get(0x010F) or None) if exif else None,
        "model": (exif.get(0x0110) or None) if exif else None,
        "date": sub.get(EXIF_DATE) or None,
    }


def grid_copy(img: Image.Image) -> Image.Image:
    copy = img.convert("RGB")
    copy.thumbnail((GRID_MAX, GRID_MAX))
    w, h = copy.size
    draw = ImageDraw.Draw(copy)
    for k in range(1, 20):
        f = k / 20
        x, y = round(f * w), round(f * h)
        if k % 2 == 0:
            draw.line([(x, 0), (x, h)], fill=(255, 0, 255), width=1)
            draw.line([(0, y), (w, y)], fill=(255, 0, 255), width=1)
            label = f"{f:.1f}"
            for pos in [(x + 3, 3), (x + 3, h - 14), (3, y + 2), (w - 28, y + 2)]:
                draw.text(pos, label, fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0))
        else:
            for t in range(0, max(w, h), 12):
                draw.line([(x, t), (x, t + 4)], fill=(0, 255, 255), width=1)
                draw.line([(t, y), (t + 4, y)], fill=(0, 255, 255), width=1)
    return copy


def main(folder: Path) -> None:
    if not folder.is_dir():
        sys.exit(f"Dossier introuvable : {folder}")
    (folder / "vues").mkdir(exist_ok=True)
    (folder / "grille").mkdir(exist_ok=True)
    infos = {}
    photos = sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png"))
    for path in photos:
        with Image.open(path) as raw:
            info = exif_info(raw)
            img = ImageOps.exif_transpose(raw).convert("RGB")
        name = path.stem + ".jpg"
        img.save(folder / "vues" / name, quality=92)
        grid_copy(img).save(folder / "grille" / name, quality=90)
        infos[name] = {"width": img.width, "height": img.height, **info}
        print(f"{name} : {img.width} x {img.height}, focale 35 mm {info['focal35']}")
    (folder / "exif.json").write_text(json.dumps(infos, indent=1, ensure_ascii=True), encoding="utf-8")
    if not photos:
        print("Aucune photo JPG/PNG a la racine du dossier.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
