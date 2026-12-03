import type { Vec3 } from '../types';
import { ball, block, cyl, post, prism, rbox, transform, tube, turned, type Solid } from './kit';
import { ring, rng, roundedRect, shade, type ModelDef } from './common';

/** Moins de facettes autour de l'axe pour une petite forme (boule, cylindre) repetee. */
const facets = (sol: Solid, n: number): Solid => (sol.form.kind === 'mesh' ? sol : ({ ...sol, form: { ...sol.form, segments: n } } as Solid));

/**
 * Refrigerateur-congelateur ancien a deux portes (salon-4, salon-6, salon-8) : caisson creme, congelateur en haut
 * (porte courte), bandeaux-poignees beiges en haut de chaque porte avec leur rainure, joint, charnieres a droite,
 * grille noire en bas, logo, cartes postales et plaque aimantees sur la porte du haut.
 */
export const fridgeFreezer: ModelDef = {
  label: 'Refrigerateur-congelateur (2 portes)',
  build(W, H, D, c) {
    const s: Solid[] = [], door = 30, front = D - 6, body = front - door - 4, grille = H * 0.05, split = H * 0.69, top = H - 10;
    s.push(rbox('caisson', [0, 0, 0], [W, H, body + 2], 10, c.main, { finish: 'satin' }));
    s.push(rbox('dessus', [0, H - 12, 0], [W, 12, body + 2], 5, shade(c.main, 0.96), { finish: 'satin' }));
    // Grille de ventilation noire sous la porte du bas, a lames.
    s.push(block('grille', [W * 0.05, 8, body - 2], [W * 0.9, grille - 10, door], '#1c1c1c'));
    for (let k = 0; k < 4; k++) {
      s.push(block(`grille-lame-${k}`, [W * 0.07, 12 + k * ((grille - 20) / 4), body + door - 4], [W * 0.86, (grille - 20) / 8, 6], '#2f2f2f'));
    }
    const doors: [string, number, number][] = [['refrigerateur', grille + 4, split - 4], ['congelateur', split + 4, top]];
    for (const [name, y0, y1] of doors) {
      // Joint (gris, a peine plus grand que la porte) puis porte, bandeau-poignee et rainure de prise.
      s.push(rbox(`joint-${name}`, [4, y0 - 2, body], [W - 8, y1 - y0 + 4, 6], 6, '#b9b4a6'));
      s.push(rbox(`porte-${name}`, [2, y0, body + 4], [W - 4, y1 - y0, door], 9, c.main, { finish: 'satin' }));
      s.push(rbox(`poignee-${name}`, [6, y1 - 38, front - 14], [W - 12, 34, 20], 6, c.accent, { finish: 'satin' }));
      s.push(block(`rainure-${name}`, [12, y1 - 46, front - 9], [W - 24, 7, 5], '#4a463c'));
    }
    // Charnieres a droite : haut, entre les portes, bas.
    for (const [k, y] of [top - 4, split, grille + 2].entries()) {
      s.push(rbox(`charniere-${k}`, [W - 34, y - 8, body - 2], [32, 16, door + 2], 3, '#cfcab9', { finish: 'satin' }));
    }
    s.push(block('logo', [W * 0.5, split + (top - split) * 0.62, front - 1], [W * 0.17, 10, 2], '#9a978e'));
    // Aimants : deux cartes postales, une plaque "BATHS" encadree de noir, un aimant rond rouge.
    const dh = top - split, z = front;
    s.push(block('carte-1', [W * 0.06, split + dh * 0.56, z], [W * 0.2, dh * 0.23, 2], '#2f7fc1', { rot: [0, 0, -4] }));
    s.push(block('carte-1-motif', [W * 0.09, split + dh * 0.6, z + 1.5], [W * 0.12, dh * 0.08, 1], '#d94f4f', { rot: [0, 0, -4] }));
    s.push(block('carte-2', [W * 0.08, split + dh * 0.2, z], [W * 0.14, dh * 0.3, 2], '#f2f2f2'));
    s.push(block('carte-2-photo', [W * 0.095, split + dh * 0.24, z + 1.5], [W * 0.11, dh * 0.22, 1], '#3d6f99'));
    s.push(block('plaque', [W * 0.27, split + dh * 0.2, z], [W * 0.17, dh * 0.24, 3], '#151515', { rot: [0, 0, 3] }));
    s.push(block('plaque-fond', [W * 0.28, split + dh * 0.225, z + 2.5], [W * 0.15, dh * 0.19, 1], '#e8e2d0', { rot: [0, 0, 3] }));
    s.push(block('plaque-texte', [W * 0.29, split + dh * 0.31, z + 3.2], [W * 0.12, dh * 0.05, 0.6], '#1e1e1e', { rot: [0, 0, 3] }));
    s.push(cyl('aimant', [W * 0.5, split + dh * 0.42, z + 4], [24, 8, 24], '#c8342e', { rot: [90, 0, 0] }));
    return s;
  },
};

/** Plaque induction posee : verre noir sur un chassis, deux zones cerclees, commandes tactiles devant. */
export const cooktop: ModelDef = {
  label: 'Plaque induction (2 feux)',
  build(W, H, D, c) {
    const s: Solid[] = [], t = H * 0.4, y = H - 0.6;
    s.push(rbox('chassis', [W * 0.015, 0, D * 0.02], [W * 0.97, H - t, D * 0.96], 2, '#2a2a2a'));
    s.push(rbox('verre', [0, H - t, 0], [W, t, D], Math.min(3, t / 2), c.main, { finish: 'satin' }));
    const r = Math.min(W * 0.17, D * 0.3), zc = D * 0.42;
    for (const [n, x] of [['g', W * 0.28], ['d', W * 0.72]] as const) {
      s.push(tube(`zone-${n}`, ring([x, y, zc], r, r, 24), 1.2, c.accent, { closed: true, smooth: false, sides: 4 }));
      s.push(tube(`zone-${n}-centre`, ring([x, y, zc], r * 0.3, r * 0.3, 12), 0.8, c.accent, { closed: true, smooth: false, sides: 4 }));
      // Bandeau tactile de la zone : moins, barre de niveaux, plus.
      const zf = D * 0.86;
      s.push(block(`moins-${n}`, [x - r * 0.75, y, zf - 1], [r * 0.16, 0.8, 2.5], c.accent));
      for (let k = 0; k < 6; k++) s.push(block(`niveau-${n}-${k}`, [x - r * 0.45 + k * r * 0.15, y, zf - 2], [r * 0.08, 0.8, 4], shade(c.accent, 0.8)));
      s.push(block(`plus-${n}-h`, [x + r * 0.55, y, zf - 1], [r * 0.16, 0.8, 2.5], c.accent));
      s.push(block(`plus-${n}-v`, [x + r * 0.62, y, zf - r * 0.08], [2.5, 0.8, r * 0.16], c.accent));
    }
    s.push(tube('marche', ring([W / 2, y, D * 0.84], 7, 7, 10), 0.8, c.accent, { closed: true, smooth: false, sides: 4 }));
    s.push(cyl('voyant', [W / 2, y, D * 0.92], [4, 1.2, 4], '#d23c2c'));
    s.push(block('verrou', [W / 2 - 4, y, D * 0.75], [8, 0.8, 2.5], c.accent));
    return s;
  },
};

/** Friteuse a air : gros cube noir tres arrondi, tiroir avant a poignee, panneau de commande incline sur le dessus. */
export const airFryer: ModelDef = {
  label: 'Friteuse a air (tiroir, ecran)',
  build(W, H, D, c) {
    const s: Solid[] = [], foot = 8, back = 6, Db = D - 30, R = Math.min(W, H, Db) * 0.2;
    for (const [k, [x, z]] of [[W * 0.18, back + Db * 0.18], [W * 0.82, back + Db * 0.18], [W * 0.18, back + Db * 0.82], [W * 0.82, back + Db * 0.82]].entries()) {
      s.push(cyl(`pied-${k}`, [x, foot / 2, z], [26, foot, 26], '#111111'));
    }
    s.push(rbox('corps', [0, foot, back], [W, H - foot - 6, Db], R, c.main, { finish: 'satin' }));
    // Fentes d'aeration a l'arriere.
    for (let k = 0; k < 7; k++) s.push(rbox(`aeration-${k}`, [W * 0.22, H * 0.45 + k * H * 0.055, 0], [W * 0.56, H * 0.022, back + 4], 2, '#0b0b0b'));
    // Tiroir avant (moitie basse) et sa poignee.
    const dy0 = foot + H * 0.06, dh = H * 0.5, zt = back + Db - 16;
    s.push(rbox('tiroir', [W * 0.05, dy0, zt], [W * 0.9, dh, 22], R * 0.7, shade(c.main, 1.15), { finish: 'satin' }));
    s.push(block('tiroir-joint', [W * 0.08, dy0 + dh + 1, zt + 6], [W * 0.84, 5, 14], '#050505'));
    s.push(rbox('poignee', [W / 2 - W * 0.13, dy0 + dh * 0.2, zt + 14], [W * 0.26, dh * 0.6, D - zt - 14], 12, c.main, { finish: 'satin' }));
    s.push(rbox('poignee-bouton', [W / 2 - W * 0.05, dy0 + dh * 0.8 - 4, D - 20], [W * 0.1, 10, 14], 3, c.accent));
    // Panneau de commande incline (vers l'avant et le haut) sur le dessus avant.
    const pz = back + Db * 0.66, py = H - 20;
    const panel: Solid[] = [
      rbox('panneau', [W * 0.16, py, pz - Db * 0.2], [W * 0.68, 8, Db * 0.4], 10, c.accent, { finish: 'satin' }),
      rbox('ecran', [W * 0.36, py + 7, pz - Db * 0.1], [W * 0.28, 2, Db * 0.13], 3, '#0a0a0a', { finish: 'gloss' }),
      block('afficheur', [W * 0.42, py + 8.5, pz - Db * 0.075], [W * 0.16, 1, Db * 0.06], '#e86a2c'),
      ...[0, 1, 2, 3].map(k => cyl(`touche-${k}`, [W * (0.24 + k * 0.17), py + 8.5, pz + Db * 0.11], [16, 1.5, 16], '#c9c9c9')),
    ];
    s.push(...transform(panel, { rot: [12, 0, 0], pivot: [W / 2, py, pz] }));
    return s;
  },
};

/** Theiere ronde gris mat : corps galbe, bec a gauche, anse a droite, couvercle bombe a bouton. */
export const teapot: ModelDef = {
  label: 'Theiere ronde',
  build(W, H, D, c) {
    const R = Math.min(D / 2, W * 0.36), cx = W * 0.5, cz = D / 2, h = H * 0.66, s: Solid[] = [];
    s.push(turned('corps', [cx, 0, cz], [[0, 0], [R * 0.55, 0], [R * 0.6, h * 0.04], [R * 0.82, h * 0.12], [R * 0.96, h * 0.28], [R, h * 0.46],
      [R * 0.95, h * 0.66], [R * 0.8, h * 0.85], [R * 0.6, h * 0.97], [R * 0.52, h], [0, h]], c.main, { finish: 'matte', segments: 40 }));
    s.push(turned('couvercle', [cx, h - 2, cz], [[0, 0], [R * 0.56, 0], [R * 0.56, H * 0.02], [R * 0.45, H * 0.07], [R * 0.2, H * 0.1], [0, H * 0.105]],
      c.main, { finish: 'matte', segments: 32 }));
    s.push(cyl('bouton-tige', [cx, h + H * 0.11, cz], [R * 0.14, H * 0.05, R * 0.14], c.main, { finish: 'matte' }));
    s.push(ball('bouton', [cx, h + H * 0.16, cz], [R * 0.3, H * 0.1, R * 0.3], c.accent, { finish: 'satin' }));
    s.push(post('bec-base', [cx - R * 0.75, h * 0.28, cz], [cx - R * 1.1, h * 0.5, cz], R * 0.36, c.main, { top: 0.6, finish: 'matte' }));
    s.push(tube('bec', [[cx - R * 0.85, h * 0.32, cz], [cx - R * 1.12, h * 0.52, cz], [cx - W * 0.47, h * 0.95, cz]], R * 0.11, c.main,
      { finish: 'matte', sides: 10 }));
    s.push(tube('anse', [[cx + R * 0.75, h * 0.82, cz], [cx + W * 0.41, h * 0.86, cz], [cx + W * 0.48, h * 0.55, cz], [cx + W * 0.42, h * 0.25, cz],
      [cx + R * 0.9, h * 0.22, cz]], R * 0.12, c.main, { finish: 'matte' }));
    return s;
  },
};

/** Ustensile de cuisine dessine debout le long de +y depuis l'origine (bas du manche). */
function utensil(kind: 'spatule' | 'cuillere' | 'fouet' | 'louche', id: string, L: number, wood: string): Solid[] {
  const steel = '#b8bcc0';
  if (kind === 'spatule') {
    return [post(`${id}-manche`, [0, 0, 0], [0, L * 0.64, 0], 11, wood),
      rbox(`${id}-lame`, [-17, L * 0.6, -3], [34, L * 0.4, 6], 9, wood)];
  }
  if (kind === 'cuillere') {
    return [post(`${id}-manche`, [0, 0, 0], [0, L * 0.76, 0], 9, wood, { top: 0.8 }),
      ball(`${id}-cuilleron`, [0, L * 0.87, 0], [30, L * 0.26, 11], wood)];
  }
  if (kind === 'louche') {
    return [post(`${id}-manche`, [0, 0, 0], [0, L * 0.82, 0], 8, steel, { finish: 'metal' }),
      tube(`${id}-crochet`, [[0, -2, 0], [0, -8, 6], [0, -2, 12]], 3, steel, { finish: 'metal' }),
      ball(`${id}-cuilleron`, [0, L * 0.88, 8], [40, 40, 18], steel, { cap: 0.5, rot: [-90, 0, 0], finish: 'metal' })];
  }
  const out: Solid[] = [post(`${id}-manche`, [0, 0, 0], [0, L * 0.42, 0], 15, '#1d1d1d', { top: 0.85 })];
  const a = 22;
  for (let k = 0; k < 4; k++) {
    const t = (k * Math.PI) / 4, cs = Math.cos(t), sn = Math.sin(t);
    const p = (r: number, y: number): Vec3 => [r * cs, L * y, r * sn];
    out.push(tube(`${id}-fil-${k}`, [p(0, 0.41), p(a * 0.7, 0.6), p(a, 0.82), p(a * 0.6, 0.96), p(0, 1), p(-a * 0.6, 0.96), p(-a, 0.82),
      p(-a * 0.7, 0.6), p(0, 0.41)], 1.3, steel, { sides: 4, perSegment: 3, finish: 'metal' }));
  }
  return out;
}

/** Pot a ustensiles : pot en gres avec spatules et cuilleres en bois, fouet, louche inox. */
export const utensilCrock: ModelDef = {
  label: 'Pot a ustensiles',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, R = Math.min(W, D) * 0.42, hc = H * 0.4, s: Solid[] = [];
    s.push(turned('pot', [cx, 0, cz], [[0, 0], [R * 0.9, 0], [R * 0.95, 4], [R * 0.95, hc * 0.9], [R, hc], [R * 0.86, hc], [R * 0.84, hc * 0.12], [0, hc * 0.12]],
      c.main, { finish: 'satin', segments: 32 }));
    s.push(tube('pot-levre', ring([cx, hc, cz], R * 0.93, R * 0.93, 20), 3, shade(c.main, 1.2), { closed: true }));
    const items: [Parameters<typeof utensil>[0], number, number, number, Vec3][] = [
      ['spatule', 0.98, -0.4, -0.3, [-4, 0, 6]],
      ['cuillere', 0.92, 0.4, -0.3, [-5, 0, -6]],
      ['louche', 0.9, 0, -0.5, [-6, 0, 1]],
      ['fouet', 0.8, -0.4, 0.3, [5, 0, 5]],
      ['spatule', 0.86, 0.4, 0.3, [5, 30, -6]],
      ['cuillere', 0.78, 0, 0.45, [6, 0, -2]],
    ];
    items.forEach(([kind, len, dx, dz, rot], k) => {
      const parts = utensil(kind, `${kind}-${k}`, H * len - hc * 0.15, k % 2 ? shade(c.accent, 0.85) : c.accent);
      s.push(...transform(parts, { rot, translate: [cx + dx * R, hc * 0.15, cz + dz * R] }));
    });
    return s;
  },
};

/** Corbeille en fil de metal ajouree garnie d'oranges, citrons, bananes et d'une tete d'ail. */
export const fruitBowl: ModelDef = {
  label: 'Corbeille de fruits',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2 - 5, hb = H * 0.5, s: Solid[] = [], rnd = rng(11);
    const rad = (t: number) => R * (0.42 + 0.58 * Math.sin((t * Math.PI) / 2));
    for (const [k, t] of [0, 0.35, 0.7, 1].entries()) {
      s.push(tube(`cercle-${k}`, ring([cx, 4 + t * (hb - 4), cz], rad(t), rad(t), 28), t === 1 ? 4 : 2.2, c.main,
        { closed: true, smooth: false, sides: 5, finish: 'metal' }));
    }
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      s.push(tube(`montant-${k}`, [0, 0.25, 0.5, 0.75, 1].map(t => [cx + rad(t) * Math.cos(a), 4 + t * (hb - 4), cz + rad(t) * Math.sin(a)] as Vec3),
        1.8, c.main, { sides: 4, perSegment: 2, finish: 'metal' }));
    }
    s.push(tube('pied', ring([cx, 2, cz], R * 0.38, R * 0.38, 20), 2.5, c.main, { closed: true, smooth: false, sides: 5, finish: 'metal' }));
    // Fruits : couche du fond puis couche du dessus.
    const o = R * 0.52;
    const orange = (id: string, x: number, y: number, z: number) => {
      s.push(facets(ball(id, [x, y, z], [o, o * 0.94, o], shade(c.accent, 0.92 + rnd() * 0.16)), 18));
      s.push(facets(ball(`${id}-queue`, [x, y + o * 0.46, z], [o * 0.12, o * 0.06, o * 0.12], '#4f5a2a'), 8));
    };
    orange('orange-1', cx - R * 0.3, hb * 0.2 + o / 2, cz - R * 0.25);
    orange('orange-2', cx + R * 0.32, hb * 0.2 + o / 2, cz - R * 0.2);
    orange('orange-3', cx + R * 0.05, hb * 0.2 + o / 2, cz + R * 0.33);
    orange('orange-4', cx + R * 0.02, hb * 0.2 + o * 1.35, cz - R * 0.05);
    const lemon = (id: string, x: number, y: number, z: number, ry: number) => {
      const L = o * 1.15;
      s.push(ball(id, [x, y, z], [L, o * 0.78, o * 0.78], '#e6cf3c', { rot: [0, ry, 0] }));
      for (const sd of [-1, 1]) {
        const a = (ry * Math.PI) / 180;
        s.push(facets(ball(`${id}-pointe-${sd > 0 ? 'd' : 'g'}`, [x + sd * L * 0.5 * Math.cos(a), y, z - sd * L * 0.5 * Math.sin(a)], [o * 0.16, o * 0.14, o * 0.14], '#d9bf2c'), 8));
      }
    };
    lemon('citron-1', cx - R * 0.42, hb * 0.22 + o * 0.85, cz + R * 0.3, 35);
    lemon('citron-2', cx + R * 0.5, hb * 0.2 + o * 0.9, cz + R * 0.25, -50);
    s.push(turned('ail', [cx - R * 0.48, hb * 0.55 + o * 0.25, cz - R * 0.05], [[0, 0], [o * 0.25, o * 0.04], [o * 0.4, o * 0.3], [o * 0.3, o * 0.6],
      [o * 0.08, o * 0.78], [o * 0.04, o * 0.9], [0, o * 0.9]], '#ece4d2', { ribs: [9, 0.1], segments: 36 }));
    // Regime de bananes pose en travers, au-dessus des fruits.
    const yb = H - o * 0.28;
    for (let k = 0; k < 3; k++) {
      const dz = (k - 1) * o * 0.3, dy = -Math.abs(k - 1) * o * 0.12;
      const pts: Vec3[] = [[cx - R * 0.72, yb - o * 0.55 + dy, cz + dz * 0.4], [cx - R * 0.35, yb - o * 0.05 + dy, cz + dz],
        [cx + R * 0.15, yb + dy, cz + dz * 1.2], [cx + R * 0.62, yb - o * 0.3 + dy, cz + dz * 1.4]];
      s.push(tube(`banane-${k}`, pts, o * 0.13, '#e7c64a', { sides: 8 }));
      s.push(facets(ball(`banane-${k}-bout`, pts[3], [o * 0.14, o * 0.14, o * 0.14], '#4a3a22'), 8));
    }
    s.push(tube('banane-tige', [[cx - R * 0.72, yb - o * 0.55, cz], [cx - R * 0.85, yb - o * 0.62, cz]], o * 0.12, '#6b5a32', { smooth: false }));
    return s;
  },
};

/** Potimarron : courge orange a cotes, sommet creuse, pedoncule vert-brun recourbe. */
export const pumpkin: ModelDef = {
  label: 'Potimarron',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2, hp = H * 0.82, s: Solid[] = [];
    // Profil : ellipse un peu en toupie (plus large sous le milieu), sommet creuse autour du pedoncule.
    const prof: [number, number][] = [[0, hp * 0.05]];
    for (let k = 0; k <= 14; k++) {
      const a = -Math.PI / 2 + (k / 14) * Math.PI, y = hp * (0.47 + 0.47 * Math.sin(a));
      prof.push([Math.max(R * 0.14, R * Math.pow(Math.cos(a), 0.75) * (1 - 0.06 * Math.sin(a))), y]);
    }
    prof.push([R * 0.06, hp * 0.9], [0, hp * 0.88]);
    s.push(turned('courge', [cx, 0, cz], prof, c.main, { ribs: [10, 0.04], segments: 60, finish: 'satin' }));
    s.push(turned('collerette', [cx, hp * 0.88, cz], [[0, 0], [R * 0.16, 0], [R * 0.1, hp * 0.06], [0, hp * 0.06]], shade(c.accent, 0.9), { ribs: [6, 0.15] }));
    s.push(tube('pedoncule', [[cx, hp * 0.95, cz], [cx + R * 0.02, H * 0.92, cz], [cx + R * 0.14, H - R * 0.05, cz + R * 0.03]], R * 0.07, c.accent,
      { sides: 7 }));
    return s;
  },
};

/** Grand bocal en verre a couvercle, rempli de pates (contenu = couleur principale, couvercle = secondaire). */
export const glassJar: ModelDef = {
  label: 'Bocal en verre',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2, hl = H * 0.12, hg = H - hl + 4, fill = hg * 0.74, s: Solid[] = [], rnd = rng(5);
    s.push(turned('verre', [cx, 0, cz], [[0, 0], [R * 0.94, 0], [R, 8], [R, hg * 0.86], [R * 0.94, hg * 0.93], [R * 0.86, hg * 0.95], [R * 0.86, hg],
      [0, hg]], '#d8e6e4', { finish: 'glass', segments: 40 }));
    s.push(turned('contenu', [cx, 3, cz], [[0, 0], [R * 0.9, 0], [R * 0.9, fill * 0.97], [R * 0.6, fill], [0, fill * 1.02]], c.main,
      { ribs: [22, 0.05], segments: 44 }));
    // Pates collees a la paroi (penne) pour le grain du remplissage.
    for (let k = 0; k < 34; k++) {
      const a = rnd() * Math.PI * 2, y = 12 + rnd() * (fill - 22), r = R * 0.84;
      s.push(cyl(`penne-${k}`, [cx + r * Math.cos(a), y, cz + r * Math.sin(a)], [8, 18, 8], shade(c.main, 0.85 + rnd() * 0.3),
        { rot: [(rnd() - 0.5) * 70, 90 - (a * 180) / Math.PI, 90], segments: 6 }));
    }
    s.push(turned('couvercle', [cx, H - hl, cz], [[0, 0], [R * 0.96, 0], [R, hl * 0.2], [R * 0.98, hl * 0.6], [R * 0.85, hl * 0.72], [R * 0.3, hl * 0.8],
      [R * 0.22, hl], [0, hl]], c.accent, { finish: 'satin', segments: 40 }));
    s.push(tube('joint', ring([cx, H - hl - 1, cz], R * 0.92, R * 0.92, 24), 2.5, '#d8d2c2', { closed: true }));
    return s;
  },
};

/** Planche a decouper debout contre la credence : coins arrondis, poignee ajouree en haut, rigole sur la face. */
export const cuttingBoard: ModelDef = {
  label: 'Planche a decouper',
  build(W, H, D, c) {
    const s: Solid[] = [], t = D * 0.9, hw = Math.min(W * 0.32, 110), hh = Math.min(H * 0.07, 32), hy = H / 2 - Math.max(hh, H * 0.1);
    const hole: [number, number][] = roundedRect(hw, hh, hh / 2, 4).map(([x, y]) => [x, y + hy]);
    s.push(prism('planche', roundedRect(W, H, Math.min(W, H) * 0.08, 5), t, [W / 2, H / 2, D / 2], c.main,
      { holes: [hole], bevel: Math.min(2, t * 0.15), finish: 'satin' }));
    // Rigole a jus (filet en creux, dessine par un fin trait plus sombre) sur la face avant.
    const m = Math.min(W, H) * 0.08, top = H - Math.max(hh, H * 0.1) * 2 - m;
    s.push(tube('rigole', [[m, m, D - 0.6], [W - m, m, D - 0.6], [W - m, top, D - 0.6], [m, top, D - 0.6]].map(p => p as Vec3), 1.3, c.accent,
      { closed: true, smooth: false, sides: 4 }));
    return s;
  },
};

/** Corbeille tressee en osier (rangs alternes, montants, bordure torsadee) avec un torchon rose froisse dedans. */
export const storageBasket: ModelDef = {
  label: 'Corbeille en osier (torchon)',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, hb = H * 0.72, rows = 9, rr = hb / (rows * 2) + 0.6, s: Solid[] = [], rnd = rng(3);
    const loop = (y: number, k: number, off: number): Vec3[] =>
      roundedRect(W * k - 2 * rr + off, D * k - 2 * rr + off, Math.min(W, D) * 0.28 * k, 3).map(([x, z]) => [cx + x, y, cz + z]);
    s.push(prism('fond', roundedRect(W * 0.9 - 2 * rr, D * 0.9 - 2 * rr, Math.min(W, D) * 0.25, 3), 8, [cx, 4, cz], shade(c.main, 0.8), { rot: [90, 0, 0] }));
    s.push(prism('paroi', roundedRect(W * 0.92 - 2 * rr, D * 0.92 - 2 * rr, Math.min(W, D) * 0.25, 3), hb, [cx, hb / 2, cz], shade(c.main, 0.55),
      { rot: [90, 0, 0], holes: [roundedRect(W * 0.92 - 2 * rr - 10, D * 0.92 - 2 * rr - 10, Math.min(W, D) * 0.23, 3)] }));
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1), k = 0.9 + 0.1 * t, off = i % 2 ? 2 : -1;
      s.push(tube(`rang-${i}`, loop(rr + i * (hb - 2 * rr) / (rows - 1), k, off), rr, i % 2 ? shade(c.main, 0.85) : c.main,
        { closed: true, sides: 6, perSegment: 2 }));
    }
    for (const [j, p] of loop(0, 1, -4).entries()) {
      if (j % 2) continue;
      const q = loop(0, 0.9, -4)[j];
      s.push(post(`montant-${j}`, [q[0], 2, q[2]], [p[0], hb, p[2]], 5, shade(c.main, 0.65)));
    }
    s.push(tube('bordure', loop(hb + rr * 0.6, 1, 2), rr * 1.35, shade(c.main, 0.92), { closed: true, sides: 6, perSegment: 2 }));
    s.push(tube('bordure-torsade', loop(hb + rr * 1.3, 0.995, 2), rr * 0.6, shade(c.main, 0.7), { closed: true, sides: 5, perSegment: 2 }));
    // Torchon froisse : plis gonfles qui depassent du bord, un pan qui retombe devant.
    s.push(rbox('torchon-fond', [W * 0.14, hb * 0.55, D * 0.16], [W * 0.72, hb * 0.5, D * 0.66], 20, shade(c.accent, 0.9)));
    for (let k = 0; k < 16; k++) {
      const x = cx + (rnd() - 0.5) * W * 0.6, z = cz + (rnd() - 0.6) * D * 0.5, sz = Math.min(W, D) * (0.16 + rnd() * 0.12);
      const top = hb + (H - hb) * (0.2 + rnd() * 0.8);
      s.push(facets(ball(`torchon-pli-${k}`, [x, top - sz * 0.2, z], [sz * (1.2 + rnd() * 0.8), sz * 0.4, sz * (0.5 + rnd() * 0.4)],
        shade(c.accent, 0.82 + rnd() * 0.26), { rot: [(rnd() - 0.5) * 50, rnd() * 180, (rnd() - 0.5) * 50] }), 12));
    }
    // Pan replie sur le bord avant puis qui pend contre la face avant en plis verticaux.
    const px = cx + W * 0.06, pw = W * 0.28;
    s.push(tube('torchon-bord', [[px - pw / 2, hb + rr * 1.5, D - rr * 1.6], [px, hb + rr * 2.3, D - rr * 1.2], [px + pw / 2, hb + rr * 1.5, D - rr * 1.6]],
      rr * 1.6, shade(c.accent, 0.95), { sides: 8, perSegment: 3 }));
    for (let k = 0; k < 4; k++) {
      const len = hb * (0.62 + 0.1 * ((k * 7) % 3)), x0 = px - pw / 2 + (k * pw) / 4;
      s.push(rbox(`torchon-pan-${k}`, [x0, hb + rr - len, D - rr * 0.4 + (k % 2) * 4], [pw / 4 + 3, len, 5], 2.5,
        shade(c.accent, k % 2 ? 0.86 : 0.97), { rot: [0, k % 2 ? 12 : -12, 0] }));
    }
    return s;
  },
};
