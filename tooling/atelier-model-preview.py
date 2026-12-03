"""Dessine l'apercu d'un modele detaille (voir tests/atelier/modelPreview.test.ts).

uv run --with pillow --with numpy python -I tooling/atelier-model-preview.py <dossier> [shape ...]
Pour chaque <shape>.json du dossier : <shape>.png, quatre vues (trois quarts avant, face, cote droit, dessus),
ombrage plat et tampon de profondeur. Les verres (opacite < 1) sont melanges a ce qui est derriere.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

PANEL = 560
LIGHT = np.array([0.35, 0.8, 0.5]) / np.linalg.norm([0.35, 0.8, 0.5])
BG = np.array([245, 245, 242], dtype=float) / 255


def view_matrix(yaw, pitch):
    cy, sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    return rx @ ry


# Camera regardant -z (z grand = proche) ; trois quarts avant gauche, face, cote droit, dessus.
VIEWS = [("3/4 avant", view_matrix(35, 25)), ("face", view_matrix(0, 0)), ("cote droit", view_matrix(-90, 0)),
         ("dessus", view_matrix(0, 90))]


def render_view(tri, rgb, op, m):
    p = tri.reshape(-1, 3, 3) @ m.T
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    wn = np.cross(tri.reshape(-1, 3, 3)[:, 1] - tri.reshape(-1, 3, 3)[:, 0], tri.reshape(-1, 3, 3)[:, 2] - tri.reshape(-1, 3, 3)[:, 0])
    wn /= np.linalg.norm(wn, axis=1, keepdims=True) + 1e-12
    shade = 0.5 + 0.7 * np.abs(wn @ LIGHT)
    col = np.clip(rgb * shade[:, None] + 0.06, 0, 1)
    xs, ys = p[:, :, 0], p[:, :, 1]
    span = max(xs.max() - xs.min(), ys.max() - ys.min()) or 1
    s = (PANEL - 40) / span
    cx, cy = (xs.max() + xs.min()) / 2, (ys.max() + ys.min()) / 2
    sx = (xs - cx) * s + PANEL / 2
    sy = PANEL / 2 + 10 - (ys - cy) * s
    z = p[:, :, 2]
    img = np.tile(BG, (PANEL, PANEL, 1))
    depth = np.full((PANEL, PANEL), -np.inf)
    order = np.argsort(op < 1, kind="stable")  # opaques d'abord
    glass = []
    for i in order:
        x0, x1 = int(max(0, np.floor(sx[i].min()))), int(min(PANEL - 1, np.ceil(sx[i].max())))
        y0, y1 = int(max(0, np.floor(sy[i].min()))), int(min(PANEL - 1, np.ceil(sy[i].max())))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, bx, cx_), (ay, by, cy_) = sx[i], sy[i]
        den = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_)
        if abs(den) < 1e-9:
            continue
        l1 = ((by - cy_) * (gx - cx_) + (cx_ - bx) * (gy - cy_)) / den
        l2 = ((cy_ - ay) * (gx - cx_) + (ax - cx_) * (gy - cy_)) / den
        l3 = 1 - l1 - l2
        inside = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
        if not inside.any():
            continue
        zz = l1 * z[i, 0] + l2 * z[i, 1] + l3 * z[i, 2]
        sub = depth[y0:y1 + 1, x0:x1 + 1]
        front = inside & (zz > sub)
        if op[i] < 1:
            a = max(0.25, op[i])
            region = img[y0:y1 + 1, x0:x1 + 1]
            region[front] = region[front] * (1 - a) + col[i] * a
        else:
            sub[front] = zz[front]
            img[y0:y1 + 1, x0:x1 + 1][front] = col[i]
    return (img * 255).astype(np.uint8)


def render(data):
    t = np.array(data["tris"], dtype=float)
    tri, rgb, op = t[:, :9], t[:, 9:12], t[:, 12]
    W, H, D = data["size"]
    out = Image.new("RGB", (PANEL * 4, PANEL + 20), (245, 245, 242))
    draw = ImageDraw.Draw(out)
    for k, (name, m) in enumerate(VIEWS):
        out.paste(Image.fromarray(render_view(tri, rgb, op, m)), (k * PANEL, 20))
        draw.text((k * PANEL + 8, 4), f"{data['shape']} - {name} - {W}x{H}x{D} mm", fill=(40, 40, 40), font=ImageFont.load_default())
    return out


def main():
    folder = Path(sys.argv[1])
    wanted = set(sys.argv[2:])
    for path in sorted(folder.glob("*.json")):
        if wanted and path.stem not in wanted:
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        render(data).save(folder / f"{path.stem}.png")
        print(folder / f"{path.stem}.png", len(data["tris"]), "triangles")


if __name__ == "__main__":
    main()
