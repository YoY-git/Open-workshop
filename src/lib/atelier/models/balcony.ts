import type { Vec3 } from '../types';
import { ball, block, cyl, post, prism, rbox, tube, turned, type Solid } from './kit';
import { rng, roundedRect, shade, type ModelDef, type P2 } from './common';

// Objets du balcon (photos balcon-2 et balcon-3) : ensemble pliant a lattes (table et chaises), etendoir, menage,
// rangement et hublot du plafond.

const BLACK = '#1f1f1f';

/** Latte de bois (le long de x), teinte legerement variee. */
function slat(id: string, x0: number, x1: number, y: number, z0: number, z1: number, thick: number, color: string, rot?: Vec3): Solid {
  return rbox(id, [x0, y, z0], [x1 - x0, thick, z1 - z0], 3, color, rot ? { rot } : {});
}

/** Embout plastique d'un pied (axe x), centre au point de contact au sol. */
const footCap = (id: string, x: number, z: number, len = 22): Solid =>
  cyl(id, [x, 11, z], [22, len, 22], '#2a2a2a', { rot: [0, 0, 90], segments: 12 });

// ---------------------------------------------------------------------------------------------------------------
// Table pliante (type Tarno) : 7 lattes le long de la largeur, longerons, deux cadres en U croises en X sur les cotes.

export const bistroTable: ModelDef = {
  label: 'Table pliante a lattes',
  build(W, H, D, c) {
    const s: Solid[] = [], r = rng(31), thick = 16, n = 7, gap = 12, sw = (D - (n - 1) * gap) / n;
    const top = H - thick, metal = c.accent;
    for (let k = 0; k < n; k++) {
      const z0 = k * (sw + gap);
      s.push(slat(`latte-${k}`, 0, W, top, z0, z0 + sw, thick, shade(c.main, 0.9 + r() * 0.16)));
    }
    // Longerons sous les lattes (cote gauche et droit), traverses haute avant et arriere.
    const railH = 22, railY = top - railH, xa = 52, xb = 76, zf = 55, zb = D - 55;
    for (const [side, x] of [['g', xa], ['d', W - xa]] as const) {
      s.push(block(`longeron-${side}`, [x - 12, railY, 20], [24, railH, D - 40], metal, { finish: 'satin' }));
    }
    s.push(block('traverse-ar', [xa, railY, 22], [W - 2 * xa, railH, 16], metal, { finish: 'satin' }));
    s.push(block('traverse-av', [xa, railY, D - 38], [W - 2 * xa, railH, 16], metal, { finish: 'satin' }));
    // Cadre A (exterieur) : pied avant au sol -> longeron a l'arriere ; cadre B (interieur) : l'inverse.
    for (const [side, sx] of [['g', 1], ['d', -1]] as const) {
      const ax = sx > 0 ? xa : W - xa, bx = sx > 0 ? xb : W - xb;
      s.push(post(`pied-a-${side}`, [ax, 8, zb], [ax, railY + 4, zf], 20, metal, { finish: 'satin', segments: 10 }));
      s.push(post(`pied-b-${side}`, [bx, 8, zf], [bx, railY + 4, zb], 20, metal, { finish: 'satin', segments: 10 }));
      s.push(cyl(`axe-${side}`, [(ax + bx) / 2, (railY + 12) / 2, D / 2], [14, bx > ax ? bx - ax + 12 : ax - bx + 12, 14], '#3a3a3a',
        { rot: [0, 0, 90], segments: 10, finish: 'metal' }));
      s.push(footCap(`embout-a-${side}`, ax, zb), footCap(`embout-b-${side}`, bx, zf));
    }
    // Entretoises basses (fond des U) et barre de verrouillage a mi-hauteur.
    s.push(post('entretoise-a', [xa, 30, zb - 10], [W - xa, 30, zb - 10], 16, metal, { finish: 'satin', segments: 10 }));
    s.push(post('entretoise-b', [xb, 30, zf + 10], [W - xb, 30, zf + 10], 16, metal, { finish: 'satin', segments: 10 }));
    const midY = railY * 0.72, midZ = zb - (zb - zf) * 0.72 - 6;
    s.push(post('entretoise-milieu', [xa, midY, midZ], [W - xa, midY, midZ], 12, metal, { finish: 'satin', segments: 8 }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Chaise pliante assortie.

interface ChairDims { W: number; H: number; D: number }

/** Lattes de l'assise et du dossier, et cadre en X (chaise ouverte). */
function openChair({ W, H, D }: ChairDims, wood: string, metal: string): Solid[] {
  const s: Solid[] = [], r = rng(57), thick = 16, seatTop = H * 0.57, seatY = seatTop - thick;
  const z0 = D * 0.17, z1 = D - 8, n = 4, gap = 12, sw = (z1 - z0 - (n - 1) * gap) / n;
  for (let k = 0; k < n; k++) {
    const a = z0 + k * (sw + gap);
    s.push(slat(`assise-${k}`, 8, W - 8, seatY, a, a + sw, thick, shade(wood, 0.9 + r() * 0.16)));
  }
  // Montants : tube long (pied avant -> arriere de l'assise -> haut du dossier), tube court (pied arriere -> avant d'assise).
  const xo = 22, xi = 42, zTop = 24, zSeatBack = z0 + 18, lean = (zSeatBack - zTop) / (H - seatY);
  const zAt = (y: number) => zSeatBack - (y - seatY) * lean;
  for (const [side, sx] of [['g', 1], ['d', -1]] as const) {
    const xO = sx > 0 ? xo : W - xo, xI = sx > 0 ? xi : W - xi;
    s.push(tube(`montant-${side}`, [[xO, 8, D - 34], [xO, seatY - 18, zSeatBack], [xO, H - 6, zTop]], 9, metal, { smooth: false, finish: 'satin' }));
    s.push(post(`pied-ar-${side}`, [xI, 8, z0 - 10], [xI, seatY - 14, D - 40], 18, metal, { finish: 'satin', segments: 10 }));
    s.push(block(`rail-${side}`, [Math.min(xO, xI) - 6, seatY - 20, z0 - 4], [Math.abs(xI - xO) + 12, 20, z1 - z0 - 6], metal, { finish: 'satin' }));
    s.push(footCap(`embout-av-${side}`, xO, D - 34, 20), footCap(`embout-ar-${side}`, xI, z0 - 10, 20));
    s.push(ball(`bouchon-${side}`, [xO, H - 6, zTop], [19, 12, 19], '#2a2a2a'));
  }
  s.push(post('barre-avant', [xo, 34, D - 37], [W - xo, 34, D - 37], 14, metal, { finish: 'satin', segments: 8 }));
  s.push(post('barre-arriere', [xi, 34, z0 - 6], [W - xi, 34, z0 - 6], 14, metal, { finish: 'satin', segments: 8 }));
  // Dossier : deux lattes devant les montants, inclinees comme eux.
  const tilt = -Math.atan(lean) * 180 / Math.PI, bh = H * 0.085;
  for (const [k, yc] of [H - bh / 2 - 4, H - bh * 1.75 - 18].entries()) {
    s.push(rbox(`dossier-${k}`, [0, yc - bh / 2, zAt(yc) + 6], [W, bh, thick], 3, shade(wood, 0.92 + r() * 0.12), { rot: [tilt, 0, 0] }));
  }
  return s;
}

export const bistroChair: ModelDef = {
  label: 'Chaise pliante a lattes',
  build(W, H, D, c) {
    return openChair({ W, H, D }, c.main, c.accent);
  },
};

/** La meme chaise repliee : assise relevee contre le dossier, pieds alignes, a plat contre le mur. */
export const foldedChair: ModelDef = {
  label: 'Chaise pliante repliee',
  build(W, H, D, c) {
    const s: Solid[] = [], r = rng(57), thick = 16, metal = c.accent, wood = c.main;
    const xo = 22, xi = 42, zT = 22, bh = H * 0.08;
    for (const [side, sx] of [['g', 1], ['d', -1]] as const) {
      const xO = sx > 0 ? xo : W - xo, xI = sx > 0 ? xi : W - xi;
      s.push(post(`montant-${side}`, [xO, 6, zT + 6], [xO, H - 6, zT - 2], 18, metal, { finish: 'satin', segments: 10 }));
      s.push(post(`pied-ar-${side}`, [xI, 6, zT + 4], [xI, H * 0.78, zT + 12], 18, metal, { finish: 'satin', segments: 10 }));
      s.push(block(`rail-${side}`, [Math.min(xO, xI) - 6, H * 0.36, zT + 12], [Math.abs(xI - xO) + 12, H * 0.4, 18], metal, { finish: 'satin' }));
      s.push(footCap(`embout-av-${side}`, xO, zT + 6, 20), footCap(`embout-ar-${side}`, xI, zT + 4, 20));
      s.push(ball(`bouchon-${side}`, [xO, H - 6, zT - 2], [19, 12, 19], '#2a2a2a'));
    }
    s.push(post('barre-avant', [xo, 34, zT + 6], [W - xo, 34, zT + 6], 14, metal, { finish: 'satin', segments: 8 }));
    // Dossier en haut (devant les montants), assise relevee dessous, lattes debout.
    for (const [k, yc] of [H - bh / 2 - 4, H - bh * 1.75 - 18].entries()) {
      s.push(rbox(`dossier-${k}`, [0, yc - bh / 2, zT + 10], [W, bh, thick], 3, shade(wood, 0.92 + r() * 0.12)));
    }
    const n = 4, gap = 12, y0 = H * 0.36, y1 = H * 0.76, sw = (y1 - y0 - (n - 1) * gap) / n;
    for (let k = 0; k < n; k++) {
      const a = y0 + k * (sw + gap);
      s.push(rbox(`assise-${k}`, [8, a, zT + 30], [W - 16, sw, thick], 3, shade(wood, 0.9 + r() * 0.16)));
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Etendoir a ailes relevees, linge pendu.

export const dryingRack: ModelDef = {
  label: 'Etendoir a linge (ailes, linge pendu)',
  build(W, H, D, c) {
    const s: Solid[] = [], r = rng(83), rod = 4.5, white = c.main;
    const yc = H * 0.8, zc0 = D * 0.3, zc1 = D * 0.7, x0 = 25, x1 = W - 25;
    // Cadre central et tringles.
    for (const [id, z] of [['cadre-ar', zc0], ['cadre-av', zc1]] as const) s.push(post(id, [x0, yc, z], [x1, yc, z], 16, white, { segments: 8 }));
    for (const [id, x] of [['cadre-g', x0], ['cadre-d', x1]] as const) s.push(post(id, [x, yc, zc0], [x, yc, zc1], 16, white, { segments: 8 }));
    const rodsZ: number[] = [];
    for (let k = 1; k < 5; k++) rodsZ.push(zc0 + ((zc1 - zc0) * k) / 5);
    rodsZ.forEach((z, k) => s.push(post(`tringle-c${k}`, [x0, yc, z], [x1, yc, z], rod * 2, white, { segments: 6 })));
    // Ailes relevees vers l'exterieur (arriere et avant).
    const wingRods: [number, number, string][] = [];
    for (const [side, zIn, zOut] of [['ar', zc0, 6], ['av', zc1, D - 6]] as const) {
      const yOut = H - 6;
      for (const [id, x] of [['g', x0], ['d', x1]] as const) s.push(post(`aile-${side}-${id}`, [x, yc, zIn], [x, yOut, zOut], 12, white, { segments: 8 }));
      s.push(post(`aile-${side}-bord`, [x0, yOut, zOut], [x1, yOut, zOut], 12, white, { segments: 8 }));
      for (let k = 1; k < 4; k++) {
        const t = k / 4, z = zIn + (zOut - zIn) * t, y = yc + (yOut - yc) * t;
        s.push(post(`tringle-${side}${k}`, [x0, y, z], [x1, y, z], rod * 2, white, { segments: 6 }));
        wingRods.push([z, y, side]);
      }
      wingRods.push([zOut, yOut, side]);
    }
    // Pieds en X aux deux bouts, barre basse et embouts.
    for (const [side, x] of [['g', x0 + 8], ['d', x1 - 8]] as const) {
      s.push(post(`pied-1-${side}`, [x, 8, D * 0.12], [x, yc - 6, zc1 - 10], 16, white, { segments: 8 }));
      s.push(post(`pied-2-${side}`, [x, 8, D * 0.88], [x, yc - 6, zc0 + 10], 16, white, { segments: 8 }));
      s.push(cyl(`axe-${side}`, [x, (yc + 8) * 0.5 + 10, D / 2], [10, 26, 10], '#9aa0a6', { rot: [0, 0, 90], segments: 8 }));
      for (const z of [D * 0.12, D * 0.88]) s.push(ball(`embout-${side}-${Math.round(z)}`, [x, 8, z], [22, 16, 22], '#8d949a'));
    }
    s.push(post('barre-basse-ar', [x0 + 8, 60, D * 0.16], [x1 - 8, 60, D * 0.16], 12, white, { segments: 8 }));
    s.push(post('barre-basse-av', [x0 + 8, 60, D * 0.84], [x1 - 8, 60, D * 0.84], 12, white, { segments: 8 }));
    // Linge : pieces souples pendues aux tringles (chaussettes, t-shirts), surtout sur les ailes.
    const palette = [c.accent, shade(c.accent, 1.25), shade(c.accent, 0.8), '#2f5d9e', '#4b5a3c'];
    const hang = (id: string, x: number, y: number, z: number, w: number, h: number, color: string) =>
      s.push(rbox(id, [x - w / 2, y - h, z - 8], [w, h + 8, 16], 6, color, { finish: 'matte' }));
    let k = 0;
    for (const [z, y, side] of wingRods) {
      let x = x0 + 30 + r() * 40;
      while (x < x1 - 60) {
        const sock = r() < 0.55, w = sock ? 55 + r() * 20 : 130 + r() * 80, h = sock ? 130 + r() * 60 : 200 + r() * 100;
        if (x + w / 2 > x1 - 20) break;
        if (r() < 0.45) hang(`linge-${side}-${k++}`, x + w / 2, y, z, w, Math.min(h, y - 180), palette[Math.floor(r() * palette.length)]);
        x += w + 15 + r() * 60;
      }
    }
    hang('linge-centre-0', W * 0.35, yc, rodsZ[1], 260, 260, palette[0]);
    hang('linge-centre-1', W * 0.68, yc, rodsZ[2], 200, 230, palette[3]);
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Menage : balai brosse, balai a franges, seau.

export const broom: ModelDef = {
  label: 'Balai brosse',
  build(W, H, D, c) {
    const s: Solid[] = [], cx = W / 2, cz = D / 2, bristle = Math.min(32, H * 0.03), head = Math.min(42, H * 0.035);
    s.push(block('poils', [W * 0.03, 0, D * 0.12], [W * 0.94, bristle, D * 0.76], '#1d1d1d', { finish: 'matte' }));
    s.push(rbox('brosse', [0, bristle, 0], [W, head, D], 6, c.accent, { finish: 'satin' }));
    s.push(turned('douille', [cx, bristle + head, cz], [[0, 0], [17, 0], [16, 22], [13, 50], [0, 50]], c.accent, { segments: 16 }));
    s.push(post('manche', [cx, bristle + head + 40, cz], [cx, H - 26, cz], 22, c.main, { segments: 14 }));
    s.push(turned('embout', [cx, H - 26, cz], [[0, 0], [12, 0], [12, 18], [6, 26], [0, 26]], c.accent, { segments: 14 }));
    return s;
  },
};

export const mop: ModelDef = {
  label: 'Balai a franges',
  build(W, H, D, c) {
    const s: Solid[] = [], r = rng(19), cx = W / 2, cz = D / 2, hub = 100, rx = W / 2 - 8, rz = D / 2 - 8;
    // Franges : brins de coton qui partent du moyeu, retombent en boucle et s'etalent au sol, en desordre.
    const count = 64;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + (r() - 0.5) * 0.3, f = 0.6 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a);
      const tw = (r() - 0.5) * 0.5, ct = Math.cos(a + tw), st = Math.sin(a + tw), ce = Math.cos(a - tw), se = Math.sin(a - tw);
      const p: Vec3[] = [[cx + ca * 12, hub + 4, cz + sa * 12], [cx + ca * rx * 0.3, hub * (0.9 + r() * 0.15), cz + sa * rz * 0.3],
        [cx + ct * rx * f * 0.72, hub * (0.35 + r() * 0.2), cz + st * rz * f * 0.72], [cx + ce * rx * f, 6, cz + se * rz * f]];
      s.push(tube(`frange-${k}`, p, 6, shade(c.main, 0.82 + r() * 0.24), { sides: 5, perSegment: 3, finish: 'matte' }));
    }
    s.push(ball('touffe', [cx, hub * 0.48, cz], [rx * 1.0, hub * 0.95, rz * 1.0], shade(c.main, 0.9), { finish: 'matte' }));
    s.push(turned('pince', [cx, hub - 6, cz], [[0, 0], [24, 0], [22, 30], [15, 52], [0, 52]], c.accent, { segments: 16 }));
    s.push(post('manche', [cx, hub + 40, cz], [cx, H - 24, cz], 22, c.accent, { segments: 14 }));
    s.push(turned('embout', [cx, H - 24, cz], [[0, 0], [12, 0], [12, 16], [6, 24], [0, 24]], '#f0f0f0', { segments: 14 }));
    return s;
  },
};

export const bucket: ModelDef = {
  label: 'Seau rond a anse',
  build(W, H, D, c) {
    const s: Solid[] = [], Rt = Math.min(W, D) / 2 - 8, Rb = Rt * 0.78, cx = W / 2, cz = D / 2, h = H, t = 4;
    s.push(turned('cuve', [cx, 0, cz], [[0, 0], [Rb - 6, 0], [Rb, 6], [Rt - 6, h - 14], [Rt, h - 8], [Rt + 2, h - 2], [Rt - 2, h], [Rt - t - 2, h - 4],
      [Rb - t, 10], [0, 10]], c.main, { segments: 40, finish: 'satin' }));
    s.push(tube('rebord', Array.from({ length: 24 }, (_, k) => {
      const a = (k / 24) * Math.PI * 2;
      return [cx + (Rt + 1) * Math.cos(a), h - 7, cz + (Rt + 1) * Math.sin(a)] as Vec3;
    }), 5, shade(c.main, 0.92), { closed: true, sides: 6 }));
    // Oreilles et anse rabattue devant, le long de la paroi.
    const earY = h - 26, rAt = (y: number) => Rb + (Rt - Rb) * (y / h) + 5;
    for (const [side, sx] of [['g', -1], ['d', 1]] as const) {
      s.push(rbox(`oreille-${side}`, [cx + sx * (Rt - 4) - 9, earY - 14, cz - 12], [18, 30, 24], 5, shade(c.main, 0.9)));
    }
    const pts: Vec3[] = [];
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * (k / 10), y = earY - Math.sin(a) * h * 0.42, rr = rAt(y) + 6;
      pts.push([cx - Math.cos(a) * rr, y, cz + Math.sin(a) * rr]);
    }
    s.push(tube('anse', pts, 3.5, '#9aa3ab', { sides: 6, finish: 'metal' }));
    s.push(cyl('poignee', [cx, earY - h * 0.42 + 1, cz + rAt(earY - h * 0.42) + 6], [16, 70, 16], '#2b2b2b', { rot: [0, 0, 90], segments: 10 }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Rangement : caisse ajouree, grand bac a couvercle.

/** Rangee de fentes verticales (trous d'une paroi), contour centre sur l'origine. */
function slots(width: number, height: number, n: number, slotW: number, slotH: number, y: number): P2[][] {
  const pitch = width / n, out: P2[][] = [];
  for (let k = 0; k < n; k++) {
    const x = -width / 2 + pitch * (k + 0.5);
    out.push(roundedRect(slotW, slotH, slotW / 2 - 0.5, 2).map(([a, b]) => [a + x, b + y] as P2));
  }
  return out;
}

export const crate: ModelDef = {
  label: 'Caisse plastique ajouree',
  build(W, H, D, c) {
    const s: Solid[] = [], t = 7, sh = H * 0.42, sy = -H * 0.02;
    // Parois longues (avant, arriere) et courtes (cotes, avec poignee), percees de fentes.
    for (const [id, z] of [['paroi-ar', t / 2], ['paroi-av', D - t / 2]] as const) {
      s.push(prism(id, roundedRect(W, H, 4, 2), t, [W / 2, H / 2, z], c.main,
        { holes: slots(W - 50, H, Math.max(4, Math.round(W / 34)), 14, sh, sy) }));
    }
    for (const [id, x] of [['paroi-g', t / 2], ['paroi-d', W - t / 2]] as const) {
      const holes = [...slots(D - 60, H, Math.max(3, Math.round(D / 40)), 14, sh * 0.8, sy - sh * 0.1),
        roundedRect(D * 0.34, 22, 10, 3).map(([a, b]) => [a, b + H / 2 - 24] as P2)];
      s.push(prism(id, roundedRect(D, H, 4, 2), t, [x, H / 2, D / 2], c.main, { rot: [0, 90, 0], holes }));
    }
    // Fond en grille.
    const holes: P2[][] = [], nx = Math.max(3, Math.round(W / 50)), nz = Math.max(2, Math.round(D / 50));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const px = -W / 2 + 18 + ((W - 36) * (i + 0.5)) / nx, pz = -D / 2 + 18 + ((D - 36) * (j + 0.5)) / nz;
      holes.push(roundedRect((W - 36) / nx - 10, (D - 36) / nz - 10, 3, 1).map(([a, b]) => [a + px, b + pz] as P2));
    }
    s.push(prism('fond', roundedRect(W, D, 4, 2), 6, [W / 2, 3, D / 2], c.main, { rot: [90, 0, 0], holes }));
    // Rebord haut et coins renforces.
    const lip = shade(c.main, 0.9);
    s.push(block('rebord-ar', [0, H - 10, 0], [W, 10, 12], lip), block('rebord-av', [0, H - 10, D - 12], [W, 10, 12], lip));
    s.push(block('rebord-g', [0, H - 10, 0], [12, 10, D], lip), block('rebord-d', [W - 12, H - 10, 0], [12, 10, D], lip));
    for (const [x, z] of [[0, 0], [W - 16, 0], [0, D - 16], [W - 16, D - 16]]) s.push(block(`coin-${x}-${z}`, [x, 0, z], [16, H, 16], lip));
    return s;
  },
};

export const storageBin: ModelDef = {
  label: 'Grand bac noir a couvercle',
  build(W, H, D, c) {
    const s: Solid[] = [], lidH = Math.min(70, H * 0.09), body = H - lidH, inset = Math.min(18, W * 0.04);
    s.push(rbox('socle', [inset + 6, 0, inset + 6], [W - 2 * inset - 12, 30, D - 2 * inset - 12], 10, shade(c.main, 0.8)));
    s.push(rbox('cuve', [inset, 20, inset], [W - 2 * inset, body - 16, D - 2 * inset], 16, c.main, { finish: 'satin' }));
    // Nervures verticales sur les faces visibles (avant et cotes).
    for (const fx of [0.3, 0.7]) {
      s.push(block(`nervure-av-${fx}`, [W * fx - 10, 60, D - inset - 2], [20, body - 120, 6], shade(c.main, 1.15)));
      s.push(block(`nervure-g-${fx}`, [inset - 4, 60, D * fx - 10], [6, body - 120, 20], shade(c.main, 1.15)));
      s.push(block(`nervure-d-${fx}`, [W - inset - 2, 60, D * fx - 10], [6, body - 120, 20], shade(c.main, 1.15)));
    }
    // Couvercle debordant, panneau central plus clair, prise avant, charniere arriere.
    s.push(rbox('couvercle', [0, body, 0], [W, lidH * 0.6, D], 18, c.main, { finish: 'satin' }));
    s.push(rbox('couvercle-bord', [W * 0.06, body + lidH * 0.5, D * 0.06], [W * 0.88, lidH * 0.3, D * 0.88], 16, c.main));
    s.push(rbox('panneau', [W * 0.14, body + lidH * 0.72, D * 0.14], [W * 0.72, lidH * 0.28, D * 0.72], 20, c.accent, { finish: 'satin' }));
    s.push(rbox('prise', [W / 2 - 40, body - 22, D - 14], [80, 30, 14], 5, shade(c.main, 0.75)));
    s.push(block('charniere', [W * 0.2, body - 10, 4], [W * 0.6, 20, inset], shade(c.main, 0.75)));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Hublot de plafond : embase plate collee au plafond, globe opale en dome dessous.

export const bulkheadLight: ModelDef = {
  label: 'Hublot de plafond (globe opale)',
  build(W, H, D, c) {
    const s: Solid[] = [], base = Math.max(12, H * 0.22), cx = W / 2, cz = D / 2;
    s.push(cyl('embase', [cx, H - base / 2, cz], [W, base, D], c.accent, { segments: 40, finish: 'satin' }));
    s.push(tube('joint', Array.from({ length: 32 }, (_, k) => {
      const a = (k / 32) * Math.PI * 2;
      return [cx + W * 0.445 * Math.cos(a), H - base - 2, cz + D * 0.445 * Math.sin(a)] as Vec3;
    }), 4, shade(c.accent, 0.85), { closed: true, sides: 6 }));
    s.push(ball('globe', [cx, (H - base) / 2, cz], [W * 0.9, H - base, D * 0.9], c.main, { cap: 0.5, rot: [180, 0, 0], finish: 'satin' }));
    return s;
  },
};
