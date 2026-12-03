"""Atelier Appart, releve photo : banc de l'affinage des coins de mur sur la piece de synthese.

Usage : uv run --with numpy --with pillow python -I tooling/atelier-survey-corners.py --out <dossier hors releves>
        [--seed 2611] [--scale 2]
puis    node tooling/atelier-survey-corners.ts <dossier>

Rend les 5 photos de `atelier-survey-room.py` (meme graine, memes cameras ; --scale 2 : 4000 x 3000 au lieu de
2000 x 1500), projette les vrais coins de chaque mur photographie de face (CAMERAS, F_PX, K1 du meme script) et
ecrit dans --out : les pixels RGBA bruts de chaque photo (apres JPEG 85) et `corners.json` (coins visibles, ni hors
champ ni caches par le fauteuil). Le dossier sert seulement au banc : ne pas le mettre dans releves/.
"""
import sys

sys.dont_write_bytecode = True                  # le module de la piece est charge par chemin : pas de __pycache__
import argparse
import importlib.util
import json
import random
from pathlib import Path

import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location("room", Path(__file__).with_name("atelier-survey-room.py"))
room = importlib.util.module_from_spec(spec)
spec.loader.exec_module(room)
WALL_OF = {"nord": "nord", "nord-gauche": "nord", "est": "est", "sud": "sud", "ouest": "ouest"}


def basis(cam):
    C, T = np.array(cam["pos"], float), np.array(cam["target"], float)
    f = (T - C) / np.linalg.norm(T - C)
    right = np.cross([0.0, 0.0, 1.0], f)
    right /= np.linalg.norm(right)
    up = np.cross(f, right)
    a = np.radians(cam.get("roll", 0.0))
    return C, f, right * np.cos(a) + up * np.sin(a), up * np.cos(a) - right * np.sin(a)


def project(cam, P):
    """Pixel (indice, centre du pixel i en i) d'un point de la piece, distorsion radiale comprise ; None derriere."""
    C, f, right, up = basis(cam)
    d = np.array(P, float) - C
    z = d @ f
    if z <= 0:
        return None
    xn, yn = (d @ right) / z, -(d @ up) / z
    s = 1 + room.K1 * (xn * xn + yn * yn)
    return xn * s * room.F_PX + room.IMG_W / 2 - 0.5, yn * s * room.F_PX + room.IMG_H / 2 - 0.5


def hidden(cam, P):
    C, d = np.array(cam["pos"], float), np.array(P, float) - np.array(cam["pos"], float)
    lo = np.array([b[0] for b in room.ARMCHAIR], float)
    hi = np.array([b[1] for b in room.ARMCHAIR], float)
    with np.errstate(divide="ignore", invalid="ignore"):
        t1, t2 = (lo - C) / d, (hi - C) / d
    tmin, tmax = np.nanmax(np.minimum(t1, t2)), np.nanmin(np.maximum(t1, t2))
    return tmax >= max(tmin, 0) and tmin < 0.999


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--seed", type=int, default=2611)
    ap.add_argument("--scale", type=int, default=1)
    args = ap.parse_args()
    if args.scale != 1:
        room.IMG_W, room.IMG_H = room.IMG_W * args.scale, room.IMG_H * args.scale
        room.F_PX *= args.scale
    W, D, H = room.W, room.D, room.H
    world = lambda wall, u, v: {"nord": (u, 0, v), "est": (W, u, v), "sud": (W - u, D, v), "ouest": (0, D - u, v)}[wall]
    rng = random.Random(args.seed)
    truth = room.draw_truth(rng)
    textures = {k: room.wall_texture(k, truth["walls"][k], rng) for k in room.LEN}
    args.out.mkdir(parents=True, exist_ok=True)
    corners = []
    for i, (name, cam) in enumerate(room.CAMERAS.items()):
        room.render(cam, textures, args.seed + i).save(args.out / f"{name}.jpg", quality=85)
        rgba = np.asarray(Image.open(args.out / f"{name}.jpg").convert("RGBA"))
        (args.out / f"{name}.rgba").write_bytes(rgba.tobytes())
        wall = WALL_OF[name]
        L = room.LEN[wall]
        for label, (u, v) in {"BG": (0, 0), "BD": (L, 0), "HD": (L, H), "HG": (0, H)}.items():
            P = world(wall, u, v)
            q = project(cam, P)
            inside = q is not None and 3 <= q[0] <= room.IMG_W - 4 and 3 <= q[1] <= room.IMG_H - 4
            if inside and not hidden(cam, P):
                corners.append({"photo": name, "corner": label, "x": q[0], "y": q[1], "w": room.IMG_W, "h": room.IMG_H})
    (args.out / "corners.json").write_text(json.dumps({"scale": args.scale, "corners": corners}, indent=1), encoding="utf-8")
    print(f"{len(corners)} coins visibles ; photos et corners.json dans {args.out}")


if __name__ == "__main__":
    main()
