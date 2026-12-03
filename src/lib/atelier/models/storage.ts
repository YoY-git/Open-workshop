import { ball, block, cyl, prism, type Solid } from './kit';
import { rng, type ModelDef, type P2 } from './common';

/** Bibliotheque etroite blanche (type Billy) : montants, socle en retrait, six cases, fond. */
export const bookshelf: ModelDef = {
  label: 'Bibliotheque etroite (six cases)',
  build(W, H, D, c) {
    const t = 18, plinth = 60, levels = Math.max(3, Math.round(H / 330)), s: Solid[] = [];
    s.push(block('montant-g', [0, 0, 0], [t, H, D], c.main), block('montant-d', [W - t, 0, 0], [t, H, D], c.main));
    s.push(block('dessus', [t, H - t, 0], [W - 2 * t, t, D], c.main));
    s.push(block('socle', [t, 0, 20], [W - 2 * t, plinth, D - 40], c.main));
    s.push(block('fond', [t, 0, 0], [W - 2 * t, H - t, 4], c.accent));
    const step = (H - t - plinth) / levels;
    for (let k = 0; k < levels; k++) s.push(block(`tablette-${k}`, [t, plinth + k * step, 4], [W - 2 * t, t, D - 6], c.main));
    return s;
  },
};

/** Etagere a epices en bois fonce : quatre montants a boules, trois niveaux, galeries a arcades, pots d'epices. */
export const spiceRack: ModelDef = {
  label: 'Etagere a epices (arcades, pots)',
  build(W, H, D, c) {
    const post = Math.min(22, W * 0.05), shelfT = 12, finial = Math.min(30, H * 0.04), body = H - finial, s: Solid[] = [];
    for (const [id, x, z] of [['montant-ag', 0, 0], ['montant-ad', W - post, 0], ['montant-vg', 0, D - post], ['montant-vd', W - post, D - post]] as const) {
      s.push(block(id, [x, 0, z], [post, body, post], c.main));
      s.push(ball(`boule-${id.slice(8)}`, [x + post / 2, body + finial / 2, z + post / 2], [post * 1.2, finial, post * 1.2], c.main, { finish: 'satin' }));
    }
    const levels = 3, gap = (body - shelfT) / levels, random = rng(7);
    const jarColors = ['#8a3b1e', '#c9a13b', '#5b3a24', '#a8562a', '#6e6a3a', '#d8c9a8'];
    const lidColors = ['#c0392b', '#d4a017', '#2b2b2b', '#b8bcc4'];
    for (let k = 0; k <= levels; k++) {
      const y = k === 0 ? 40 : k * gap;
      s.push(block(`tablette-${k}`, [post / 2, y, post / 2], [W - post, shelfT, D - post], c.main));
      if (k === 0) continue;
      // Galerie a arcades au fond, sous chaque tablette (arches decoupees dans une planche).
      const archH = Math.min(gap * 0.38, 120), span = W - 2 * post, n = Math.max(2, Math.round(span / 140));
      const holes: P2[][] = [];
      for (let a = 0; a < n; a++) {
        const cx = -span / 2 + (span * (a + 0.5)) / n, half = span / n / 2 - 12, pts: P2[] = [];
        pts.push([cx - half, -archH / 2 + 10]);
        for (let q = 0; q <= 8; q++) {
          const ang = Math.PI - (Math.PI * q) / 8;
          pts.push([cx + half * Math.cos(ang), archH / 2 - 14 - half * 0.6 + half * 0.6 * Math.sin(ang)]);
        }
        pts.push([cx + half, -archH / 2 + 10]);
        holes.push(pts);
      }
      s.push(prism(`arcade-${k}`, [[-span / 2, -archH / 2], [span / 2, -archH / 2], [span / 2, archH / 2], [-span / 2, archH / 2]], 10,
        [W / 2, y - archH / 2, post / 2 + 5], c.main, { holes }));
    }
    // Pots d'epices sur les trois niveaux bas.
    for (let k = 0; k < levels; k++) {
      const y = k === 0 ? 40 + shelfT : k * gap + shelfT;
      s.push(block(`galerie-${k}`, [post, y, D - post / 2 - 8], [W - 2 * post, 26, 8], c.main));
      let x = post + 12;
      for (let j = 0; x < W - post - 50; j++) {
        const dia = 38 + random() * 22, h = Math.min(gap - 40, 55 + random() * 45);
        if (x + dia > W - post - 8) break;
        const z = D / 2 + (random() - 0.5) * (D - 2 * post - dia) * 0.4;
        s.push(cyl(`pot-${k}-${j}`, [x + dia / 2, y + h * 0.42, z], [dia, h * 0.84, dia], jarColors[Math.floor(random() * jarColors.length)], { finish: 'gloss' }));
        s.push(cyl(`couvercle-${k}-${j}`, [x + dia / 2, y + h * 0.92, z], [dia * 0.96, h * 0.16, dia * 0.96], lidColors[Math.floor(random() * lidColors.length)], { finish: 'satin' }));
        x += dia + 6 + random() * 10;
      }
    }
    return s;
  },
};
