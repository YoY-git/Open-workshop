import { ball, block, cyl, post, rbox, tube, turned, type Solid } from './kit';
import type { ModelDef } from './common';

/** Micro-ondes : caisson sombre, porte en verre noir a hublot, poignee verticale, panneau de commande inox. */
export const microwave: ModelDef = {
  label: 'Micro-ondes (porte noire, panneau inox)',
  build(W, H, D, c) {
    const foot = 8, door = W * 0.73, s: Solid[] = [];
    s.push(rbox('caisson', [0, foot, 0], [W, H - foot, D - 12], 8, c.main, { finish: 'satin' }));
    s.push(rbox('porte', [4, foot + 4, D - 14], [door - 6, H - foot - 8, 8], 4, '#0a0a0a', { finish: 'gloss' }));
    s.push(block('hublot', [door * 0.1, foot + (H - foot) * 0.18, D - 6], [door * 0.62, (H - foot) * 0.64, 1], '#2a2e33', { finish: 'gloss' }));
    s.push(rbox('poignee', [door - 34, foot + (H - foot) * 0.15, D - 7], [14, (H - foot) * 0.7, 7], 4, c.accent, { finish: 'metal' }));
    s.push(rbox('panneau', [door + 2, foot + 4, D - 14], [W - door - 6, H - foot - 8, 8], 3, c.accent, { finish: 'metal' }));
    s.push(block('afficheur', [door + 14, foot + (H - foot) * 0.7, D - 6], [W - door - 30, (H - foot) * 0.12, 1], '#111111', { finish: 'gloss' }));
    s.push(cyl('bouton', [door + (W - door) / 2, foot + (H - foot) * 0.36, D - 4], [42, 8, 42], '#2b2b2b', { rot: [90, 0, 0], finish: 'satin' }));
    for (let k = 0; k < 3; k++) s.push(rbox(`touche-${k}`, [door + 16 + k * ((W - door - 32) / 3), foot + (H - foot) * 0.56, D - 6], [(W - door - 40) / 3, 12, 2], 2, '#3a3a3a'));
    for (const [k, [x, z]] of [[40, 40], [W - 40, 40], [40, D - 50], [W - 40, D - 50]].entries()) s.push(cyl(`pied-${k}`, [x, foot / 2, z], [30, foot, 30], '#0a0a0a'));
    return s;
  },
};

/** Bouilloire electrique : socle noir, corps galbe brillant, couvercle, bec a gauche, anse noire a droite. */
export const kettle: ModelDef = {
  label: 'Bouilloire (bec, anse, socle)',
  build(W, H, D, c) {
    const R = Math.min(D / 2, W * 0.36), cx = W * 0.5, cz = D / 2, base = H * 0.07, body = H * 0.74, s: Solid[] = [];
    s.push(turned('socle', [cx, 0, cz], [[0, 0], [R * 1.02, 0], [R * 1.02, base * 0.7], [R * 0.95, base], [0, base]], c.accent, { finish: 'satin' }));
    s.push(turned('corps', [cx, base, cz], [[0, 0], [R * 0.95, 0], [R, body * 0.12], [R * 0.93, body * 0.7], [R * 0.78, body], [0, body]], c.main,
      { finish: 'gloss', segments: 40 }));
    s.push(ball('couvercle', [cx, base + body + H * 0.04, cz], [R * 1.5, H * 0.09, R * 1.5], c.main, { cap: 0.5, finish: 'gloss' }));
    s.push(ball('bouton', [cx, base + body + H * 0.09, cz], [R * 0.35, H * 0.06, R * 0.35], c.accent, { finish: 'satin' }));
    s.push(post('bec', [cx - R * 0.8, base + body * 0.72, cz], [cx - W * 0.48, base + body * 0.98, cz], R * 0.36, c.main, { top: 0.55, finish: 'gloss' }));
    s.push(tube('anse', [[cx + R * 0.7, base + body * 0.95, cz], [cx + W * 0.42, base + body * 0.88, cz], [cx + W * 0.47, base + body * 0.5, cz],
      [cx + R * 0.95, base + body * 0.18, cz]], R * 0.13, c.accent, { finish: 'satin' }));
    s.push(rbox('niveau', [cx - R * 0.15, base + body * 0.2, cz + R * 0.88], [R * 0.3, body * 0.5, 6], 3, '#3a1418', { finish: 'glass' }));
    s.push(rbox('interrupteur', [cx + R * 0.95, base + body * 0.1, cz - 10], [W * 0.05, 14, 20], 4, c.accent));
    return s;
  },
};

/** Cafetiere filtre : socle, colonne noire, tete debordante, verseuse isotherme inox a anse et couvercle noirs. */
export const coffeeMaker: ModelDef = {
  label: 'Cafetiere filtre (verseuse isotherme)',
  build(W, H, D, c) {
    const s: Solid[] = [], base = H * 0.07, head = H * 0.27, colD = D * 0.42;
    s.push(rbox('socle', [0, 0, 0], [W, base, D], 8, c.main, { finish: 'satin' }));
    s.push(rbox('colonne', [W * 0.06, 0, 0], [W * 0.88, H - 4, colD], 14, c.main, { finish: 'satin' }));
    s.push(rbox('tete', [W * 0.04, H - head, 0], [W * 0.92, head, D * 0.96], 14, c.main, { finish: 'satin' }));
    s.push(rbox('reservoir', [W * 0.1, H - 14, D * 0.05], [W * 0.8, 14, colD * 0.9], 6, c.accent, { finish: 'metal' }));
    s.push(rbox('bandeau', [W * 0.04, H - head * 0.62, D * 0.96 - 2], [W * 0.92, head * 0.3, 2], 1, c.accent, { finish: 'metal' }));
    s.push(rbox('interrupteur', [W * 0.78, base * 0.5, D - 6], [W * 0.12, base * 0.4, 6], 3, '#d33b2c'));
    const R = Math.min(W * 0.32, (D - colD) * 0.48), cz = colD + (D - colD) / 2 - 4, carafe = H - head - base - 14;
    s.push(turned('verseuse', [W / 2, base, cz], [[0, 0], [R * 0.95, 0], [R, carafe * 0.1], [R * 0.98, carafe * 0.72], [R * 0.78, carafe * 0.9],
      [R * 0.8, carafe], [0, carafe]], c.accent, { finish: 'metal', segments: 36 }));
    s.push(cyl('couvercle', [W / 2, base + carafe + 5, cz], [R * 1.45, 12, R * 1.45], '#151515'));
    s.push(tube('anse', [[W / 2 + R * 0.95, base + carafe * 0.8, cz], [W / 2 + R * 1.45, base + carafe * 0.7, cz], [W / 2 + R * 1.45, base + carafe * 0.3, cz],
      [W / 2 + R * 0.98, base + carafe * 0.2, cz]], 7, '#151515'));
    return s;
  },
};

/** Poubelle a pedale inox : cuve cylindrique, cerclages noirs, couvercle bombe, charniere, pedale devant. */
export const pedalBin: ModelDef = {
  label: 'Poubelle a pedale (inox)',
  build(W, H, D, c) {
    const R = Math.min(W / 2, D * 0.43), cx = W / 2, cz = R + 6, foot = 22, lid = H * 0.12, top = H - lid, s: Solid[] = [];
    s.push(cyl('pied', [cx, foot / 2, cz], [R * 2, foot, R * 2], c.accent));
    s.push(turned('cuve', [cx, foot, cz], [[0, 0], [R * 0.98, 0], [R, 8], [R, top - foot - 8], [R * 0.98, top - foot], [0, top - foot]], c.main,
      { finish: 'metal', segments: 40 }));
    s.push(tube('cerclage', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(k => {
      const a = (k / 16) * Math.PI * 2;
      return [cx + R * Math.cos(a), top - 4, cz + R * Math.sin(a)];
    }), 7, c.accent, { closed: true }));
    s.push(ball('couvercle', [cx, top + lid / 2, cz], [R * 2.02, lid, R * 2.02], c.main, { cap: 0.42, finish: 'metal' }));
    s.push(rbox('charniere', [cx - R * 0.35, top - 30, cz - R - 14], [R * 0.7, 40, 20], 6, c.accent));
    s.push(rbox('pedale', [cx - R * 0.45, foot * 0.3, D - 50], [R * 0.9, 18, 50], 6, c.main, { finish: 'metal' }));
    s.push(block('pedale-bras', [cx - R * 0.3, foot * 0.4, cz + R * 0.8], [R * 0.6, 12, D - 50 - cz - R * 0.8 + 4], c.accent));
    return s;
  },
};
