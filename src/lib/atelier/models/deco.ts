import { ball, block, leaf, prism, rbox, tube, turned, type Solid } from './kit';
import { lerp, rng, roundedRect, shade, symmetric, smoothLoop, type Colors, type ModelDef } from './common';

/** Pichet poisson (gargouillant) : corps galbe, bouche ouverte en haut, queue en anse dans le dos, nageoires, yeux. */
export const fishPitcher: ModelDef = {
  label: 'Pichet poisson',
  build(W, H, D, c) {
    const cx = W / 2, cz = D * 0.55, R = Math.min(W * 0.36, D * 0.36), s: Solid[] = [];
    s.push(turned('corps', [cx, 0, cz], [[0, 0], [R * 0.72, 0], [R * 0.95, H * 0.14], [R, H * 0.34], [R * 0.86, H * 0.6], [R * 0.6, H * 0.76],
      [R * 0.68, H * 0.86], [R * 0.82, H * 0.95], [R * 0.78, H], [0, H * 0.9]], c.main, { finish: 'gloss', squash: 0.88 }));
    s.push(tube('levre', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => {
      const a = (k / 10) * Math.PI * 2;
      return [cx + R * 0.8 * Math.cos(a), H * (0.965 - 0.03 * Math.cos(2 * a)), cz + R * 0.8 * 0.88 * Math.sin(a)];
    }), R * 0.07, c.main, { closed: true, finish: 'gloss' }));
    s.push(ball('gosier', [cx, H * 0.96, cz], [R * 1.3, H * 0.03, R * 1.15], shade(c.main, 0.4), { cap: 0.5 }));
    // Queue relevee qui fait l'anse : boucle dans le dos.
    s.push(tube('anse', [[cx, H * 0.78, cz - R * 0.55], [cx, H * 0.8, cz - R * 1.05], [cx, H * 0.6, cz - R * 1.38], [cx, H * 0.35, cz - R * 1.15],
      [cx, H * 0.26, cz - R * 0.8]], R * 0.17, c.main, { finish: 'gloss' }));
    for (const side of [-1, 1]) {
      const n = side < 0 ? 'g' : 'd';
      s.push(prism(`nageoire-${n}`, smoothLoop([[0, 0], [R * 0.42, -R * 0.1], [R * 0.5, R * 0.12], [R * 0.3, R * 0.3]], 3), 5,
        [cx + side * R * 0.98, H * 0.3, cz + R * 0.1], c.main, { rot: [0, side * 80, side * 25], finish: 'gloss' }));
      s.push(ball(`oeil-${n}`, [cx + side * R * 0.62, H * 0.74, cz + R * 0.42], [R * 0.24, R * 0.24, R * 0.2], '#f3efe6', { finish: 'gloss' }));
      s.push(ball(`pupille-${n}`, [cx + side * R * 0.66, H * 0.74, cz + R * 0.5], [R * 0.11, R * 0.11, R * 0.08], '#111111', { finish: 'gloss' }));
    }
    return s;
  },
};

/** Petit vase en ceramique a cotes, col etroit. */
export const ribbedVase: ModelDef = {
  label: 'Vase a cotes',
  build(W, H, D, c) {
    const R = Math.min(W, D) / 2, s: Solid[] = [];
    s.push(turned('vase', [W / 2, 0, D / 2], [[0, 0], [R * 0.64, 0], [R * 0.88, H * 0.17], [R, H * 0.38], [R * 0.82, H * 0.63], [R * 0.42, H * 0.83],
      [R * 0.3, H * 0.93], [R * 0.38, H], [R * 0.26, H], [0, H * 0.9]], c.main, { ribs: [18, 0.07], finish: 'gloss', segments: 72 }));
    return s;
  },
};

/** Cadre a feuillure et passe-partout : le cadre (couleur principale) entoure un passe-partout (couleur secondaire). */
function frameAndMat(W: number, H: number, D: number, f: number, c: Colors, finish: 'satin' | 'matte' = 'satin'): Solid[] {
  return [
    prism('cadre', roundedRect(W, H, 1, 1), D, [W / 2, H / 2, D / 2], c.main, { holes: [roundedRect(W - 2 * f, H - 2 * f, 1, 1)], finish }),
    block('passe-partout', [f, f, D * 0.25], [W - 2 * f, H - 2 * f, D * 0.3], c.accent),
  ];
}

/** Rectangle trace en filet fin (contour d'une estampe), dans le plan z. */
const outlineRect = (id: string, x0: number, y0: number, x1: number, y1: number, z: number, r: number, color: string) =>
  tube(id, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], r, color, { closed: true, smooth: false, sides: 6 });

/**
 * Gravure de la cuisine (salon-4, salon-6) : cadre en bois clair, large passe-partout blanc, estampe sepia marbree
 * cernee d'un filet sombre ; motif rouge sombre a ecailles (pomme de pin, flamme) pose sur un bol noir a anneau.
 */
export const framedArt: ModelDef = {
  label: 'Tableau encadre (passe-partout)',
  build(W, H, D, c) {
    const f = Math.min(28, W * 0.07), s: Solid[] = frameAndMat(W, H, D, f, c), R = rng(7);
    const pw = W * 0.5, ph = H * 0.56, px = W / 2, py = H * 0.54, z = D * 0.55, front = z + D * 0.1, paper = '#b9925f';
    s.push(block('gravure', [px - pw / 2, py - ph / 2, z], [pw, ph, D * 0.1], paper));
    for (let i = 0; i < 9; i++) {
      s.push(ball(`marbrure-${i}`, [px + (R() - 0.5) * pw * 0.8, py + (R() - 0.5) * ph * 0.8, front],
        [pw * (0.15 + 0.15 * R()), ph * (0.1 + 0.1 * R()), D * 0.02], shade(paper, 0.82 + 0.3 * R())));
    }
    const m = pw * 0.07;
    s.push(outlineRect('filet', px - pw / 2 + m, py - ph / 2 + m, px + pw / 2 - m, py + ph / 2 - m, front, Math.max(1, pw * 0.007), '#3b2416'));
    // Bol noir, anneau sur le devant.
    const bw = pw * 0.56, bh = ph * 0.2, by = py - ph * 0.27;
    s.push(prism('bol', smoothLoop(symmetric([[0, 0], [bw * 0.28, 0], [bw * 0.44, bh * 0.25], [bw * 0.5, bh * 0.7], [bw * 0.46, bh], [0, bh]]), 3),
      D * 0.06, [px, by, front + D * 0.03], '#1d1612'));
    s.push(tube('anneau', [0, 1, 2, 3, 4, 5, 6, 7].map(k => {
      const a = (k / 8) * Math.PI * 2;
      return [px + bw * 0.12 * Math.cos(a), by - bh * 0.05 + bh * 0.2 * Math.sin(a), front + D * 0.07];
    }), Math.max(1, bw * 0.02), '#4a4038', { closed: true }));
    // Motif en flamme (pomme de pin) au-dessus du bol, couvert d'ecailles plus sombres.
    const mw = pw * 0.42, mh = ph * 0.5, my = by + bh / 2 + mh / 2 - ph * 0.02, motif = '#6b1f16';
    s.push(prism('motif', smoothLoop(symmetric([[0, 0], [mw * 0.36, mh * 0.08], [mw * 0.5, mh * 0.34], [mw * 0.38, mh * 0.64], [mw * 0.16, mh * 0.88], [0, mh]]), 3),
      D * 0.06, [px, my, front + D * 0.03], motif));
    const rows = 7;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows, half = mw * 0.42 * Math.sin(Math.PI * Math.min(0.98, 0.2 + t * 0.85)), n = Math.max(1, Math.round((2 * half) / (mw * 0.16)));
      for (let k = 0; k < n; k++) {
        const x = px - half + (n === 1 ? half : (2 * half * k) / (n - 1)) + (r % 2 ? mw * 0.04 : 0);
        s.push(ball(`ecaille-${r}-${k}`, [x, my - mh / 2 + mh * t, front + D * 0.07], [mw * 0.13, mh * 0.07, D * 0.04], shade(motif, 0.62)));
      }
    }
    s.push(tube('tige', [[px, my + mh / 2 - mh * 0.02, front + D * 0.05], [px + mw * 0.06, my + mh / 2 + ph * 0.04, front + D * 0.05],
      [px + mw * 0.02, my + mh / 2 + ph * 0.07, front + D * 0.05]], Math.max(1, pw * 0.008), '#3b2416'));
    return s;
  },
};

/**
 * Dessin botanique (salon-7, salon-8) : cadre sombre, passe-partout creme, papier blanc casse, fleur dessinee a l'encre
 * (trois tiges feuillues, grappes de petites fleurs mauves) et signature au crayon.
 */
export const botanicalPrint: ModelDef = {
  label: 'Dessin botanique encadre',
  build(W, H, D, c) {
    const f = Math.min(22, W * 0.055), s: Solid[] = frameAndMat(W, H, D, f, c, 'matte'), R = rng(11);
    const m = Math.min(W, H) * 0.13, z = D * 0.58, ink = '#5b4b5e', leafInk = '#7d7280', bloom = '#8a7397';
    s.push(block('papier', [m, m, z - D * 0.04], [W - 2 * m, H - 2 * m, D * 0.04], '#f4efe3'));
    s.push(outlineRect('cuvette', m, m, W - m, H - m, z + 0.3, Math.max(0.6, W * 0.0015), '#d8cfbd'));
    const iw = W - 2 * m, ih = H - 2 * m, x0 = W / 2 - iw * 0.08, y0 = m + ih * 0.1, dz = z + 1, r = Math.max(0.8, W * 0.0028);
    const tips: [number, number][] = [[x0 + iw * 0.28, m + ih * 0.86], [x0 - iw * 0.05, m + ih * 0.8], [x0 - iw * 0.3, m + ih * 0.62]];
    tips.forEach(([tx, ty], k) => {
      const mid: [number, number] = [(x0 + tx) / 2 + (R() - 0.5) * iw * 0.08, (y0 + ty) / 2];
      s.push(tube(`tige-${k}`, [[x0 + (k - 1) * iw * 0.015, y0, dz], [mid[0], mid[1], dz], [tx, ty, dz]], r, ink, { sides: 6 }));
      for (let j = 0; j < 3; j++) {
        // Point de la tige (base -> milieu -> bout) ou nait la feuille.
        const t = 0.3 + j * 0.22, bx = t < 0.5 ? lerp(x0, mid[0], 2 * t) : lerp(mid[0], tx, 2 * t - 1);
        const byy = lerp(y0, ty, t), side = j % 2 ? 1 : -1, l = iw * (0.1 + 0.05 * R());
        s.push(leaf(`feuille-${k}-${j}`, [[bx, byy, dz], [bx + side * l * 0.6, byy + l * 0.25, dz + 0.5], [bx + side * l, byy + l * 0.1, dz]],
          l * 0.32, leafInk, { up: [0, 0, 1], fold: 0.04 }));
      }
      for (let j = 0; j < 7; j++) {
        const a = R() * Math.PI * 2, d = iw * 0.05 * Math.sqrt(R());
        s.push(ball(`fleur-${k}-${j}`, [tx + d * Math.cos(a), ty + d * Math.sin(a) * 0.8, dz + 1], [iw * 0.03, iw * 0.03, 2], j % 3 ? bloom : ink));
      }
    });
    s.push(block('signature', [W - m - iw * 0.3, m + ih * 0.04, z], [iw * 0.22, Math.max(1, ih * 0.008), 0.6], '#9a9286'));
    return s;
  },
};

/**
 * Petit portrait peint (salon-1, salon-5) : toile sans cadre, fond rouge orange marbre, visage d'homme barbu aux
 * cheveux bruns ; pose debout contre un mur ou une enceinte. `color` = fond, `accent` = cheveux et barbe.
 */
export const paintedPortrait: ModelDef = {
  label: 'Portrait peint (toile posee)',
  build(W, H, D, c) {
    const t = 20, z = t, skin = '#d39a62', s: Solid[] = [block('toile', [0, 0, 0], [W, H, t], c.main)], R = rng(23);
    for (let i = 0; i < 14; i++) {
      s.push(ball(`tache-${i}`, [W * (0.08 + 0.84 * R()), H * (0.08 + 0.84 * R()), z], [W * (0.1 + 0.15 * R()), H * (0.08 + 0.12 * R()), 2],
        shade(c.main, 0.75 + 0.5 * R())));
    }
    const fx = W / 2, rel = (id: string, x: number, y: number, w: number, h: number, depth: number, color: string) =>
      s.push(ball(id, [x, y, z], [w, h, depth], color));
    rel('cheveux', fx, H * 0.7, W * 0.44, H * 0.36, 4, c.accent);
    rel('visage', fx, H * 0.47, W * 0.34, H * 0.52, 7, skin);
    rel('barbe', fx, H * 0.27, W * 0.36, H * 0.3, 9, c.accent);
    rel('joue-g', fx - W * 0.1, H * 0.4, W * 0.08, H * 0.1, 10, shade(skin, 0.85));
    rel('joue-d', fx + W * 0.1, H * 0.4, W * 0.08, H * 0.1, 10, shade(skin, 0.85));
    rel('moustache', fx, H * 0.355, W * 0.2, H * 0.05, 11, c.accent);
    rel('bouche', fx, H * 0.31, W * 0.08, H * 0.025, 12, '#7a2a1e');
    rel('nez', fx, H * 0.43, W * 0.045, H * 0.11, 10, shade(skin, 0.8));
    for (const [n, side] of [['g', -1], ['d', 1]] as const) {
      rel(`oeil-${n}`, fx + side * W * 0.075, H * 0.51, W * 0.07, H * 0.035, 9, '#efe6d8');
      rel(`pupille-${n}`, fx + side * W * 0.075, H * 0.51, W * 0.026, H * 0.026, 11, '#1c120c');
      rel(`sourcil-${n}`, fx + side * W * 0.08, H * 0.555, W * 0.1, H * 0.02, 10, c.accent);
    }
    return s;
  },
};

/**
 * Credence (salon-1, salon-4, salon-6) : carreaux verticaux emailles d'environ 7,5 x 30 cm, vert jade aux reflets
 * irreguliers, poses sur un fond de joint clair. `color` = carreaux, `accent` = joint. Finition mate : en brillant ou satine, la
 * vue 3D (sans carte d'environnement) renvoie la lumiere en blanc sur toutes les faces paralleles et le vert disparait.
 */
export const tilePanel: ModelDef = {
  label: 'Credence en carreaux verticaux',
  build(W, H, D, c) {
    const cols = Math.max(1, Math.round(W / 75)), rows = Math.max(1, Math.round(H / 300)), gap = 2, R = rng(31);
    const tw = W / cols, th = H / rows, s: Solid[] = [block('joint', [0, 0, 0], [W, H, D * 0.4], c.accent)];
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        s.push(rbox(`carreau-${r}-${k}`, [k * tw + gap / 2, r * th + gap / 2, D * 0.4], [tw - gap, th - gap, D * 0.6], Math.min(2, (tw - gap) / 4),
          shade(c.main, 0.82 + 0.36 * R()), { finish: 'matte' }));
      }
    }
    return s;
  },
};
