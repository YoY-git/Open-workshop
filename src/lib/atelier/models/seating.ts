import type { Vec3 } from '../types';
import { ball, block, post, prism, rbox, transform, tube, turned, type Solid } from './kit';
import { ring, roundedRect, type ModelDef } from './common';

const LEG = '#141414';

/** Canape deux places en cuir : accoudoirs pleins et carres, deux coussins d'assise, deux coussins de dos, plaid. */
export const sofa: ModelDef = {
  label: 'Canape (cuir, accoudoirs carres)',
  build(W, H, D, c) {
    const leg = Math.round(H * 0.08), arm = Math.min(170, W * 0.09), seatTop = H * 0.6, armTop = H * 0.8;
    const inner = W - 2 * arm, back = D * 0.22, half = (inner - 12) / 2;
    const s: Solid[] = [];
    for (const [x, z] of [[60, 60], [W - 60, 60], [60, D - 60], [W - 60, D - 60]] as const) {
      s.push(turned(`pied-${x > W / 2 ? 'd' : 'g'}${z > D / 2 ? 'av' : 'ar'}`, [x, 0, z], [[0, 0], [16, 0], [20, leg], [0, leg]], LEG));
    }
    s.push(rbox('socle', [0, leg, 0], [W, H * 0.3 - leg, D], 25, c.main, { finish: 'satin' }));
    s.push(rbox('accoudoir-g', [0, leg, 0], [arm, armTop - leg, D], 45, c.main, { finish: 'satin' }));
    s.push(rbox('accoudoir-d', [W - arm, leg, 0], [arm, armTop - leg, D], 45, c.main, { finish: 'satin' }));
    s.push(rbox('dossier', [arm - 5, H * 0.3, 0], [inner + 10, H * 0.82 - H * 0.3, back], 30, c.main, { finish: 'satin' }));
    for (const [k, x] of [[0, arm], [1, arm + half + 12]] as const) {
      s.push(rbox(`assise-${k}`, [x, H * 0.3, back * 0.7], [half, seatTop - H * 0.3, D - back * 0.7 - 15], 55, c.main, { finish: 'satin' }));
      s.push(rbox(`coussin-dos-${k}`, [x, seatTop - 30, back * 0.55], [half, H - seatTop + 30, D * 0.24], 70, c.main,
        { finish: 'satin', rot: [-9, 0, 0] }));
    }
    // Plaid gris jete sur l'assise, qui retombe devant.
    const throwW = inner * 0.9, x0 = arm + inner * 0.05;
    s.push(rbox('plaid', [x0, seatTop - 2, back + 40], [throwW, 14, D - back - 40], 6, c.accent));
    s.push(rbox('plaid-devant', [x0, H * 0.33, D - 12], [throwW, seatTop - H * 0.33 + 12, 14], 6, c.accent, { rot: [4, 0, 0] }));
    return s;
  },
};

/** Fauteuil en rotin cintre : dossier haut en tonneau a barreaux, accoudoirs en boucle, pieds courbes, coussin. */
export const rattanArmchair: ModelDef = {
  label: 'Fauteuil en rotin (dossier tonneau, accoudoirs)',
  build(W, H, D, c) {
    const R = 16, seatY = H * 0.44, cx = W / 2, zc = D * 0.45, rx = W / 2 - 25, rzBack = zc - 20, rzFront = D - 25 - zc;
    const s: Solid[] = [];
    // Cadre d'assise : boucle arrondie (arriere en demi-cercle, avant plus plat).
    const seatLoop: Vec3[] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, front = Math.sin(a) > 0;
      seatLoop.push([cx + rx * Math.cos(a) * (front ? 0.94 : 1), seatY, zc + Math.sin(a) * (front ? rzFront : rzBack)]);
    }
    s.push(tube('cadre-assise', seatLoop, R, c.main, { closed: true }));
    // Pieds : quatre arcs qui s'ecartent vers le sol, et une boucle d'entretoise basse.
    const feet: [string, Vec3, Vec3][] = [
      ['pied-avg', [cx - rx * 0.8, seatY, zc + rzFront * 0.75], [cx - rx * 0.98, 0, D - 15]],
      ['pied-avd', [cx + rx * 0.8, seatY, zc + rzFront * 0.75], [cx + rx * 0.98, 0, D - 15]],
      ['pied-arg', [cx - rx * 0.75, seatY, zc - rzBack * 0.7], [cx - rx * 0.95, 0, 15]],
      ['pied-ard', [cx + rx * 0.75, seatY, zc - rzBack * 0.7], [cx + rx * 0.95, 0, 15]],
    ];
    for (const [id, top, bottom] of feet) {
      const mid: Vec3 = [(top[0] + bottom[0]) / 2 + (bottom[0] - top[0]) * 0.3, seatY * 0.45, (top[2] + bottom[2]) / 2 + (bottom[2] - top[2]) * 0.4];
      s.push(tube(id, [top, mid, [bottom[0], R, bottom[2]]], R, c.main));
    }
    s.push(tube('entretoise', ring([cx, seatY * 0.32, zc + 10], rx * 0.92, (rzBack + rzFront) / 2 * 0.95, 14), R * 0.8, c.main, { closed: true }));
    // Dossier en tonneau : barreaux verticaux sur la moitie arriere, qui s'evasent vers le haut, et deux ceintures.
    const backPoint = (a: number, y: number, flare: number): Vec3 =>
      [cx + rx * flare * Math.cos(a), y, zc + rzBack * flare * Math.sin(a) - (y - seatY) * 0.12];
    const n = 19;
    for (let k = 0; k < n; k++) {
      const a = Math.PI + (Math.PI * (k + 0.5)) / n;
      s.push(tube(`barreau-${k}`, [backPoint(a, seatY, 0.98), backPoint(a, (seatY + H) / 2, 1.02), backPoint(a, H - R, 1.05)], R * 0.55, c.main, { sides: 6 }));
    }
    // Jupe sous l'assise : un bandeau de rotin enroule.
    s.push(tube('bandeau', ring([cx, seatY - 30, zc], rx * 0.99, (rzBack + rzFront) / 2, 16), R * 0.9, c.main, { closed: true }));
    const belt = (id: string, y: number, flare: number, from: number, to: number) => {
      const pts: Vec3[] = [];
      for (let k = 0; k <= 12; k++) pts.push(backPoint(Math.PI * (from + ((to - from) * k) / 12), y, flare));
      s.push(tube(id, pts, id === 'ceinture-haute' ? R * 1.3 : R, c.main));
    };
    belt('ceinture-haute', H - R * 1.3, 1.05, 0.96, 2.04);
    belt('ceinture-milieu', seatY + (H - seatY) * 0.45, 1.02, 0.98, 2.02);
    // Accoudoirs : du dossier, ils avancent puis plongent vers l'avant de l'assise.
    for (const side of [-1, 1]) {
      const back0 = backPoint(side < 0 ? Math.PI * 1.02 : Math.PI * 1.98, seatY + (H - seatY) * 0.45, 1.02);
      s.push(tube(`accoudoir-${side < 0 ? 'g' : 'd'}`, [
        back0, [cx + side * rx * 1.04, seatY + (H - seatY) * 0.42, zc + rzFront * 0.35],
        [cx + side * rx * 1.02, seatY + (H - seatY) * 0.3, zc + rzFront * 0.85], [cx + side * rx * 0.92, seatY + 20, zc + rzFront * 0.95],
      ], R, c.main));
    }
    // Coussins blancs : assise et dossier.
    s.push(rbox('coussin', [cx - rx * 0.85, seatY + R * 0.5, zc - rzBack * 0.8], [rx * 1.7, 50, rzBack * 0.8 + rzFront * 0.92], 22, c.accent));
    s.push(rbox('coussin-dos', [cx - rx * 0.62, seatY + 70, zc - rzBack * 0.95], [rx * 1.24, (H - seatY) * 0.72, 45], 20, c.accent, { rot: [-10, 0, 0] }));
    return s;
  },
};

/** Chaise en bois noir : dossier haut perce de deux jours carres, pieds droits, entretoises basses. */
export const chair: ModelDef = {
  label: 'Chaise (dossier a deux jours)',
  build(W, H, D, c) {
    const L = 32, seat = H * 0.52, s: Solid[] = [];
    s.push(block('pied-arg', [0, 0, 0], [L, H, L], c.main));
    s.push(block('pied-ard', [W - L, 0, 0], [L, H, L], c.main));
    s.push(block('pied-avg', [0, 0, D - L], [L, seat - 30, L], c.main));
    s.push(block('pied-avd', [W - L, 0, D - L], [L, seat - 30, L], c.main));
    s.push(rbox('assise', [-6, seat - 30, 10], [W + 12, 30, D - 4], 6, c.main, { finish: 'satin' }));
    s.push(block('ceinture-av', [L, seat - 100, D - L + 6], [W - 2 * L, 70, 20], c.main));
    s.push(block('ceinture-g', [4, seat - 100, L], [20, 70, D - 2 * L], c.main));
    s.push(block('ceinture-d', [W - 24, seat - 100, L], [20, 70, D - 2 * L], c.main));
    for (const [id, x] of [['entretoise-g', 6], ['entretoise-d', W - 26]] as const) s.push(block(id, [x, 140, L], [20, 24, D - 2 * L], c.main));
    s.push(block('entretoise-av', [L, 180, D - L + 6], [W - 2 * L, 22, 20], c.main));
    // Dossier : panneau a deux jours carres.
    const pw = W - 2 * L + 10, ph = H * 0.26, hole = Math.min(pw / 2 - 30, ph - 50);
    const holes = [-1, 1].map(k => roundedRect(hole * 1.1, hole, 3, 1).map(([x, y]) => [x + k * pw / 4, y] as [number, number]));
    s.push(prism('dossier', roundedRect(pw, ph, 4, 2), 22, [W / 2, H - ph / 2 - 15, 14], c.main, { holes }));
    s.push(block('traverse-dossier', [L, seat + 60, 6], [W - 2 * L, 40, 18], c.main));
    return s;
  },
};

/** Tabouret haut : galette ronde rembourree, quatre pieds metal fins evases, repose-pieds en anneau. */
export const stool: ModelDef = {
  label: 'Tabouret haut (assise ronde, repose-pieds)',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, seatH = Math.min(70, H * 0.12), rTop = W * 0.3, rFoot = W / 2 - 10, s: Solid[] = [];
    s.push(turned('assise', [cx, H - seatH, cz], [[0, 0], [W * 0.44, 0], [W * 0.49, seatH * 0.35], [W * 0.47, seatH * 0.85], [W * 0.38, seatH], [0, seatH]],
      c.main, { finish: 'satin', squash: D / W }));
    s.push(turned('platine', [cx, H - seatH - 12, cz], [[0, 0], [rTop + 15, 0], [rTop + 15, 12], [0, 12]], c.accent));
    for (const [k, a] of [45, 135, 225, 315].entries()) {
      const r = (a * Math.PI) / 180;
      s.push(post(`pied-${k}`, [cx + rTop * Math.cos(r), H - seatH - 12, cz + rTop * Math.sin(r) * (D / W)],
        [cx + rFoot * Math.cos(r), 0, cz + rFoot * Math.sin(r) * (D / W)], 20, c.accent, { finish: 'satin' }));
    }
    const ry = H * 0.33, rr = (rTop + (rFoot - rTop) * (1 - ry / (H - seatH - 12)));
    s.push(tube('repose-pieds', ring([cx, ry, cz], rr, rr * (D / W), 16), 8, c.accent, { closed: true, finish: 'satin' }));
    for (const [k, a] of [45, 135, 225, 315].entries()) {
      const r = (a * Math.PI) / 180;
      s.push(ball(`patin-${k}`, [cx + rFoot * Math.cos(r), 8, cz + rFoot * Math.sin(r) * (D / W)], [24, 16, 24], '#0a0a0a'));
    }
    return transform(s, {});
  },
};
