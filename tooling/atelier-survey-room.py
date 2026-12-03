"""Atelier Appart, releve photo : salon de synthese photographie comme avec un telephone (repetition de l'etape 5).

Usage : uv run --with numpy --with pillow python -I tooling/atelier-survey-room.py --out releves/salon-synth --truth <fichier.json>
Controle apres placement : ... atelier-survey-room.py --truth <fichier.json> --check plans/<id>.json (ecarts en cm,
signale tout ecart de plus de 2 cm ; la piece doit etre dessinee faces interieures x 0..520, y 0..410).

Piece 520 x 410 cm (faces interieures), plafond 252 cm ; facades nord et ouest de 20 cm, cloisons est et sud de 10 cm.
Elements tires au hasard (graine fixe) : fenetres, radiateurs, porte, prises, interrupteur, applique, television
murale, couleur du mur sud ; un fauteuil cache le coin bas sud-est sur la photo du mur est.
Rendu par lancer de rayons (camera trou d'epingle 26 mm equivalent, 2000 x 1500), distorsion radiale residuelle,
eclairage doux, assombrissement des angles, flou, bruit, vignettage, JPEG 85.

Ecrit dans --out : les photos (nord, nord-gauche, est, sud, ouest) et `mesures.txt` (ce que l'utilisateur mesurerait au
metre). Ecrit les cotes vraies dans --truth, a garder hors du dossier lu par Claude pour le brouillon.
Repere de face d'un mur : u (cm) depuis le coin interieur gauche vu de la piece, v (cm) depuis le sol.
"""
import argparse
import json
import random
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, D, H = 520.0, 410.0, 252.0          # faces interieures : x 0..W (est), y 0..D (sud, plan y vers le bas), z 0..H
THICK = {"nord": 20, "est": 10, "sud": 10, "ouest": 20}
LEN = {"nord": W, "est": D, "sud": W, "ouest": D}
PX_CM = 5                               # resolution des textures de mur
IMG_W, IMG_H = 2000, 1500
F_PX = (IMG_W / 2) / (18 / 26)          # 26 mm equivalent 35 mm sur la largeur
K1 = -0.012                             # distorsion radiale residuelle (telephone, apres correction interne)
ARMCHAIR = ((440, 515), (330, 405), (0, 85))
COLORS = {"nord": (232, 226, 212), "est": (232, 226, 212), "ouest": (232, 226, 212), "sud": (197, 208, 214)}


def draw_truth(rng: random.Random) -> dict:
    r = lambda a, b: round(rng.uniform(a, b))
    els = {"nord": [], "est": [], "sud": [], "ouest": []}
    for wall, (lo, hi) in (("nord", (50, 90)), ("nord", (320, 350)), ("ouest", (130, 170))):
        left, width, sill = r(lo, hi), r(110, 130), r(90, 100)
        top = sill + r(130, 140)
        k = len([e for e in els[wall] if e["type"] == "window"]) + 1
        els[wall].append({"id": f"fenetre-{k}", "type": "window", "left": left, "right": left + width, "bottom": sill, "top": top})
        rw = width - r(20, 40)
        rl = left + (width - rw) / 2
        rb = r(10, 15)
        els[wall].append({"id": f"radiateur-{k}", "type": "radiator", "left": rl, "right": rl + rw, "bottom": rb, "top": rb + r(55, 65), "depth": 11})
    els["nord"].append({"id": "prise-1", "type": "outlet", "u": r(230, 280), "v": r(25, 35)})
    dl = r(50, 80)
    els["est"].append({"id": "porte-1", "type": "door", "left": dl, "right": dl + 83, "bottom": 0, "top": 204})
    els["est"].append({"id": "inter-1", "type": "switch", "u": dl + 83 + r(12, 20), "v": r(105, 115)})
    els["est"].append({"id": "prise-1", "type": "outlet", "u": r(250, 300), "v": r(25, 35)})
    tl = r(180, 240)
    tb = r(105, 115)
    els["sud"].append({"id": "tele-1", "type": "object", "left": tl, "right": tl + 120, "bottom": tb, "top": tb + 68, "depth": 6})
    els["sud"].append({"id": "applique-1", "type": "wall-light", "u": r(380, 440), "v": r(175, 190)})
    els["sud"].append({"id": "prise-1", "type": "outlet", "u": r(140, 160), "v": r(25, 35)})
    els["sud"].append({"id": "prise-2", "type": "outlet", "u": r(330, 350), "v": r(25, 35)})
    return {"room": {"W": W, "D": D, "H": H, "thickness": THICK}, "colors": {k: "#%02x%02x%02x" % v for k, v in COLORS.items()}, "walls": els}


def wall_texture(name: str, els: list, rng: random.Random) -> np.ndarray:
    w, h = round(LEN[name] * PX_CM), round(H * PX_CM)
    base = np.array(COLORS[name], dtype=np.float32)
    tex = np.tile(base, (h, w, 1)) + np.random.default_rng(rng.randint(0, 9999)).normal(0, 2.0, (h, w, 1)).astype(np.float32)
    img = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    box = lambda l, rr, b, t: [l * PX_CM, (H - t) * PX_CM, rr * PX_CM, (H - b) * PX_CM]
    d.rectangle(box(0, LEN[name], 0, 8), fill=(246, 245, 240))                          # plinthe
    for e in els:
        t = e["type"]
        if t == "window":
            l, rr, b, tp = e["left"], e["right"], e["bottom"], e["top"]
            d.rectangle(box(l, rr, b, tp), fill=(244, 244, 242))
            d.rectangle(box(l + 6, rr - 6, b + 6, tp - 6), fill=(214, 228, 240))
            m = (l + rr) / 2
            d.rectangle(box(m - 3, m + 3, b + 6, tp - 6), fill=(244, 244, 242))
            d.rectangle(box(l - 2, rr + 2, b - 3, b), fill=(235, 235, 232))             # appui
        elif t == "door":
            l, rr, b, tp = e["left"], e["right"], e["bottom"], e["top"]
            d.rectangle(box(l - 6, rr + 6, 0, tp + 6), fill=(240, 238, 232))             # chambranle
            d.rectangle(box(l, rr, b, tp), fill=(205, 192, 170))
            for y0 in (25, 115):
                d.rectangle(box(l + 10, rr - 10, y0, y0 + 75), outline=(185, 172, 150), width=4)
            d.ellipse(box(rr - 12, rr - 6, 100, 106), fill=(150, 150, 150))
        elif t == "radiator":
            l, rr, b, tp = e["left"], e["right"], e["bottom"], e["top"]
            d.rectangle(box(l, rr, b, tp), fill=(247, 247, 245))
            x = l + 3
            while x < rr - 2:
                d.rectangle(box(x, x + 1.2, b + 3, tp - 3), fill=(222, 222, 220))
                x += 5
        elif t == "object":
            l, rr, b, tp = e["left"], e["right"], e["bottom"], e["top"]
            d.rectangle(box(l, rr, b, tp), fill=(28, 28, 30))
            d.rectangle(box(l + 2, rr - 2, b + 4, tp - 2), fill=(42, 46, 52))
        elif t in ("outlet", "switch"):
            u, v = e["u"], e["v"]
            d.rectangle(box(u - 4, u + 4, v - 4, v + 4), fill=(250, 250, 250), outline=(175, 175, 175))
            if t == "outlet":
                for dx in (-1.6, 1.6):
                    d.ellipse(box(u + dx - 0.6, u + dx + 0.6, v - 0.6, v + 0.6), fill=(60, 60, 60))
            else:
                d.rectangle(box(u - 1.8, u + 1.8, v - 2.6, v + 2.6), fill=(232, 232, 232), outline=(160, 160, 160))
        elif t == "wall-light":
            u, v = e["u"], e["v"]
            d.ellipse(box(u - 9, u + 9, v - 9, v + 9), fill=(252, 250, 240), outline=(200, 195, 180))
    return np.asarray(img, dtype=np.float32)


def face_uv(name: str, P: np.ndarray):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    u = {"nord": x, "est": y, "sud": W - x, "ouest": D - y}[name]
    return u, z


def render(cam: dict, textures: dict, seed: int) -> Image.Image:
    C = np.array(cam["pos"], dtype=np.float64)
    T = np.array(cam["target"], dtype=np.float64)
    f = (T - C) / np.linalg.norm(T - C)
    up_w = np.array([0.0, 0.0, 1.0])
    right = np.cross(up_w, f); right /= np.linalg.norm(right)
    up = np.cross(f, right)
    a = np.radians(cam.get("roll", 0.0))
    right, up = right * np.cos(a) + up * np.sin(a), up * np.cos(a) - right * np.sin(a)

    ys, xs = np.mgrid[0:IMG_H, 0:IMG_W].astype(np.float64)
    xd, yd = (xs + 0.5 - IMG_W / 2) / F_PX, (ys + 0.5 - IMG_H / 2) / F_PX
    xn, yn = xd.copy(), yd.copy()
    for _ in range(6):                                      # inverse de la distorsion radiale
        s = 1 + K1 * (xn * xn + yn * yn)
        xn, yn = xd / s, yd / s
    dirs = f[None, None, :] + xn[..., None] * right + (-yn)[..., None] * up
    dirs /= np.linalg.norm(dirs, axis=-1, keepdims=True)

    with np.errstate(divide="ignore", invalid="ignore"):
        tx = np.where(dirs[..., 0] > 0, (W - C[0]) / dirs[..., 0], (0 - C[0]) / dirs[..., 0])
        ty = np.where(dirs[..., 1] > 0, (D - C[1]) / dirs[..., 1], (0 - C[1]) / dirs[..., 1])
        tz = np.where(dirs[..., 2] > 0, (H - C[2]) / dirs[..., 2], (0 - C[2]) / dirs[..., 2])
    ts = np.stack([tx, ty, tz], -1)
    ts[~np.isfinite(ts)] = np.inf
    axis = np.argmin(ts, -1)
    t = np.take_along_axis(ts, axis[..., None], -1)[..., 0]
    P = C + dirs * t[..., None]

    out = np.zeros((IMG_H, IMG_W, 3), dtype=np.float32)
    shade = np.ones((IMG_H, IMG_W), dtype=np.float32)
    planes = {
        "est": (axis == 0) & (dirs[..., 0] > 0), "ouest": (axis == 0) & (dirs[..., 0] <= 0),
        "sud": (axis == 1) & (dirs[..., 1] > 0), "nord": (axis == 1) & (dirs[..., 1] <= 0),
        "plafond": (axis == 2) & (dirs[..., 2] > 0), "sol": (axis == 2) & (dirs[..., 2] <= 0),
    }
    light = {"nord": 0.86, "est": 1.0, "sud": 0.95, "ouest": 0.9, "plafond": 0.97, "sol": 0.9}
    for name, m in planes.items():
        if not m.any():
            continue
        Pm = P[m]
        if name in LEN:
            u, v = face_uv(name, Pm)
            tex = textures[name]
            ix = np.clip((u * PX_CM).astype(int), 0, tex.shape[1] - 1)
            iy = np.clip(((H - v) * PX_CM).astype(int), 0, tex.shape[0] - 1)
            out[m] = tex[iy, ix]
            edge = np.minimum.reduce([u, LEN[name] - u, v, H - v])
        elif name == "plafond":
            out[m] = (246, 246, 244)
            edge = np.minimum.reduce([Pm[:, 0], W - Pm[:, 0], Pm[:, 1], D - Pm[:, 1]])
        else:
            plank = (np.floor(Pm[:, 1] / 18) % 5).astype(np.float32)
            grain = np.sin(Pm[:, 0] * 0.35 + plank * 7) * 4
            out[m] = np.stack([150 + plank * 4 + grain, 112 + plank * 3 + grain, 78 + plank * 2 + grain], -1)
            edge = np.minimum.reduce([Pm[:, 0], W - Pm[:, 0], Pm[:, 1], D - Pm[:, 1]])
        ao = 1 - 0.22 * np.exp(-np.maximum(edge, 0) / 14)
        shade[m] = light[name] * ao

    # Fauteuil : boite alignee sur les axes (methode des dalles).
    lo = np.array([b[0] for b in ARMCHAIR], dtype=np.float64)
    hi = np.array([b[1] for b in ARMCHAIR], dtype=np.float64)
    with np.errstate(divide="ignore", invalid="ignore"):
        t1, t2 = (lo - C) / dirs, (hi - C) / dirs
    tmin = np.nanmax(np.minimum(t1, t2), -1)
    tmax = np.nanmin(np.maximum(t1, t2), -1)
    hit = (tmax >= np.maximum(tmin, 0)) & (tmin < t)
    if hit.any():
        Ph = C + dirs[hit] * tmin[hit][:, None]
        top = np.abs(Ph[:, 2] - hi[2]) < 0.5
        out[hit] = (62, 84, 70)
        shade[hit] = np.where(top, 1.0, 0.75)

    # Eclairage doux depuis les fenetres (nord, ouest), vignettage, flou, bruit, JPEG.
    glow = 1 + 0.08 * np.exp(-((P[..., 1]) / 250) ** 2) + 0.05 * np.exp(-((P[..., 0]) / 250) ** 2)
    r2 = ((xs - IMG_W / 2) ** 2 + (ys - IMG_H / 2) ** 2) / ((IMG_W / 2) ** 2 + (IMG_H / 2) ** 2)
    img = out * (shade * glow * (1 - 0.18 * r2))[..., None]
    img += np.random.default_rng(seed).normal(0, 3.0, img.shape)
    pil = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))
    return pil


CAMERAS = {
    "nord": {"pos": (268, 396, 146), "target": (262, 0, 122), "roll": 1.2},
    "nord-gauche": {"pos": (152, 300, 140), "target": (128, 0, 128), "roll": -0.6},
    "est": {"pos": (24, 196, 151), "target": (520, 206, 118), "roll": 0.8},
    "sud": {"pos": (258, 18, 149), "target": (264, 410, 121), "roll": -1.0},
    "ouest": {"pos": (502, 214, 144), "target": (0, 202, 126), "roll": 0.5},
}


def check(plan_path: Path, truth: dict) -> None:
    """Ecarts (cm) entre les elements places par le releve et la verite : bords, bas et haut de chaque ouverture ou
    objet, position u et hauteur v des points. Appariement par mur et par type, au plus proche."""
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    plan.pop("atelierSurveys", None)                     # photos en base64 : jamais affichees
    f = plan["floors"][0]
    walls = {w["id"]: w for w in f["walls"]}

    def face_u(name, x, y):
        return {"nord": x, "est": y, "sud": W - x, "ouest": D - y}[name]

    def nearest_wall(x, y):
        dist = {"nord": abs(y), "est": abs(W - x), "sud": abs(D - y), "ouest": abs(x)}
        return min(dist, key=dist.get)

    def wall_name(w):
        return nearest_wall((w["start"]["x"] + w["end"]["x"]) / 2, (w["start"]["y"] + w["end"]["y"]) / 2)

    got = []
    for coll, typ in (("windows", "window"), ("doors", "door")):
        for o in f[coll]:
            w = walls[o["wallId"]]
            n = wall_name(w)
            x = w["start"]["x"] + o["position"] * (w["end"]["x"] - w["start"]["x"])
            y = w["start"]["y"] + o["position"] * (w["end"]["y"] - w["start"]["y"])
            u, b = face_u(n, x, y), (o.get("sillHeight", 0) if typ == "window" else 0)
            got.append(dict(id=o["id"], wall=n, type=typ, left=u - o["width"] / 2, right=u + o["width"] / 2, bottom=b, top=b + o["height"]))
    for o in f["furniture"]:
        if not str(o["id"]).startswith("survey-"):
            continue
        x, y = o["position"]["x"], o["position"]["y"]
        n = nearest_wall(x, y)
        u, cat = face_u(n, x, y), o["catalogId"]
        if cat == "custom-model":
            typ = "radiator" if "radiateur" in o["id"] else "object"
            got.append(dict(id=o["id"], wall=n, type=typ, left=u - o["width"] / 2, right=u + o["width"] / 2, bottom=o["elevation"], top=o["elevation"] + o["height"]))
        elif cat in ("sym_outlet", "sym_switch", "wall_sconce"):
            typ = {"sym_outlet": "outlet", "sym_switch": "switch", "wall_sconce": "wall-light"}[cat]
            mh = re.search(r"hauteur (\d+(?:\.\d+)?) cm", json.dumps(o.get("details", {})))
            v = float(mh.group(1)) if mh else o["elevation"] + 10      # applique : elevation = bas, centre = +10
            got.append(dict(id=o["id"], wall=n, type=typ, u=u, v=v))
    worst, n_ok, n_all = 0.0, 0, 0
    for n, els in truth["walls"].items():
        for e in els:
            cands = [g for g in got if g["wall"] == n and g["type"] == e["type"]]
            n_all += 1
            if not cands:
                print(f"{n:6} {e['id']:12} MANQUANT")
                continue
            if "left" in e:
                g = min(cands, key=lambda g: abs((g["left"] + g["right"]) / 2 - (e["left"] + e["right"]) / 2))
                fields = ["left", "right", "bottom", "top"]
            else:
                g = min(cands, key=lambda g: abs(g["u"] - e["u"]))
                fields = ["u", "v"]
            got.remove(g)
            deltas = {k: round(g[k] - e[k], 1) for k in fields}
            worst = max([worst] + [abs(v) for v in deltas.values()])
            ok = all(abs(v) <= 2 for v in deltas.values())
            n_ok += ok
            print(f"{n:6} {e['id']:12} -> {g['id']:32} {deltas}{'' if ok else '  <-- plus de 2 cm'}")
    for g in got:
        print(f"EN TROP : {g['id']} ({g['wall']})")
    print(f"{n_ok}/{n_all} elements a 2 cm pres ; ecart max {worst} cm")
    for w in walls.values():
        c, tc = w.get("interiorColor"), truth["colors"][wall_name(w)]
        if c:
            print(f"couleur {wall_name(w):6} {c} (vraie {tc}) ecart RGB", [int(c[i:i + 2], 16) - int(tc[i:i + 2], 16) for i in (1, 3, 5)])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path)
    ap.add_argument("--truth", type=Path, required=True)
    ap.add_argument("--seed", type=int, default=2611)
    ap.add_argument("--check", type=Path, help="plan place (plans/<id>.json) a comparer a la verite")
    args = ap.parse_args()
    if args.check:
        check(args.check, json.loads(args.truth.read_text(encoding="utf-8")))
        return
    if not args.out:
        ap.error("--out requis pour generer les photos")
    rng = random.Random(args.seed)
    truth = draw_truth(rng)
    textures = {k: wall_texture(k, truth["walls"][k], rng) for k in LEN}
    args.out.mkdir(parents=True, exist_ok=True)
    for i, (name, cam) in enumerate(CAMERAS.items()):
        render(cam, textures, args.seed + i).save(args.out / f"{name}.jpg", quality=85)
    truth["cameras"] = CAMERAS
    args.truth.parent.mkdir(parents=True, exist_ok=True)
    args.truth.write_text(json.dumps(truth, indent=1), encoding="utf-8")
    n = truth["walls"]["nord"][0]
    door = next(e for e in truth["walls"]["est"] if e["type"] == "door")
    (args.out / "mesures.txt").write_text("\n".join([
        "Mesures au metre",
        f"Hauteur sous plafond : {H:.0f} cm",
        f"Longueurs interieures : nord {W:.0f}, sud {W:.0f}, est {D:.0f}, ouest {D:.0f} cm",
        "Epaisseurs : nord 20 et ouest 20 (embrasure de fenetre), est 10 et sud 10 (embrasure de porte)",
        "Sens : nord en haut du plan ; photos prises depuis l'interieur de la piece",
        f"Mur est, porte : {door['left']} cm du coin nord au montant gauche, largeur {door['right'] - door['left']}, hauteur {door['top']}",
        f"Mur nord, fenetre de gauche : {n['left']} cm du coin ouest, largeur {n['right'] - n['left']}, allege {n['bottom']}, haut {n['top']}",
        "Un fauteuil cache le coin bas sud-est sur la photo du mur est.",
    ]) + "\n", encoding="utf-8")
    print(f"{len(CAMERAS)} photos dans {args.out} ; cotes vraies dans {args.truth}")


if __name__ == "__main__":
    main()
